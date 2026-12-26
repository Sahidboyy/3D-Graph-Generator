import {
  Output,
  Mp4OutputFormat,
  BufferTarget,
  CanvasSource,
  AudioBufferSource,
  Quality,
  getFirstEncodableVideoCodec,
  getFirstEncodableAudioCodec,
} from 'mediabunny';
import type {
  AspectMode,
  ExportFps,
  ExportResolution,
  ExportSegments,
  VideoTemplateConfig,
} from '../types/template';
import { computeTimeline } from '../utils/timeline';
import { renderOfflineAudioTrack, sliceAudioBuffer } from './audio';
import { buildSegmentedExportPlan, buildSegmentFileBaseName } from './performance';
import { detectSoftwareGl } from './scene';

export interface ExportCallbacks {
  onStatus: (msg: string) => void;
  onProgress: (pct: number) => void;
  onFallbackPlaybackStart: () => void;
  getCurrentPlaybackTime: () => number;
}

export interface ExportRange {
  startTime: number;
  endTime: number;
  label?: string;
  isQuickTest?: boolean;
}

export interface ExportOptions {
  resolution: ExportResolution;
  fps: ExportFps;
  segments?: ExportSegments;
  signal?: AbortSignal;
  musicVolume?: number;
  range?: ExportRange;
}

export interface FixedTimestepPlan {
  totalFrames: number;
  frameDuration: number;
  timestampForFrame: (frameIndex: number) => number;
}

export function buildFixedTimestepFramePlan(
  totalDuration: number,
  fps: ExportFps
): FixedTimestepPlan {
  const frameDuration = 1 / fps;
  const totalFrames = Math.max(1, Math.ceil(totalDuration * fps));
  return {
    totalFrames,
    frameDuration,
    timestampForFrame: (frameIndex: number) => frameIndex * frameDuration,
  };
}

export function getExportBitrate(resolution: ExportResolution, fps: ExportFps, isQuickTest = false): number {
  if (isQuickTest) return 2_500_000;
  if (resolution === '4k') return fps === 60 ? 42_000_000 : 28_000_000;
  if (resolution === '1080p') return fps === 60 ? 22_000_000 : 14_000_000;
  return fps === 60 ? 12_000_000 : 8_000_000;
}

export async function exportVideoToMP4(
  canvas: HTMLCanvasElement,
  renderAtTime: (t: number) => void | Promise<void>,
  config: VideoTemplateConfig,
  aspectMode: AspectMode,
  bgMusicBuffer: AudioBuffer | null,
  muted: boolean,
  callbacks: ExportCallbacks,
  options: ExportOptions = { resolution: '1080p', fps: 60 }
): Promise<void> {
  const { resolution, fps, segments = 1, signal, musicVolume = 1, range } = options;
  const tl = computeTimeline(config);
  const isQuickTest = Boolean(range?.isQuickTest);
  const startTime = range ? Math.max(0, Math.min(tl.totalDuration - 0.1, range.startTime)) : 0;
  const endTime = range ? Math.max(startTime + 0.1, Math.min(tl.totalDuration, range.endTime)) : tl.totalDuration;
  const exportDuration = Math.max(0.1, endTime - startTime);
  const width = canvas.width;
  const height = canvas.height;
  const bitrate = getExportBitrate(resolution, fps, isQuickTest);
  const resTag = isQuickTest ? `${width}×${height}` : resolution.toUpperCase();
  const baseName = buildSegmentFileBaseName(config.title, aspectMode, resolution, fps, 0, 1);
  const safeRangeTag = range?.label ? `_${range.label.replace(/[^a-zA-Z0-9_-]+/g, '')}` : '';
  const filename = isQuickTest ? `${baseName}_quicktest${safeRangeTag}_${width}x${height}_${fps}fps` : baseName;

  const throwIfAborted = () => {
    if (signal?.aborted) {
      throw new DOMException('Export cancelled by user.', 'AbortError');
    }
  };

  let videoCodec: Awaited<ReturnType<typeof getFirstEncodableVideoCodec>> = null;
  let audioCodec: Awaited<ReturnType<typeof getFirstEncodableAudioCodec>> = null;
  let webCodecsUnavailableReason: string | null = null;
  let renderedAudio: AudioBuffer | null = null;

  try {
    throwIfAborted();
    if (typeof VideoEncoder !== 'function') {
      webCodecsUnavailableReason = 'WebCodecs VideoEncoder unavailable in this browser';
    } else {
      const outputFormatProbe = new Mp4OutputFormat();
      videoCodec = await getFirstEncodableVideoCodec(
        outputFormatProbe.getSupportedVideoCodecs(),
        { width, height }
      );
      if (!videoCodec) {
        webCodecsUnavailableReason = `WebCodecs encoder unavailable for ${width}x${height}`;
      } else if (!isQuickTest && !muted) {
        audioCodec = await getFirstEncodableAudioCodec(
          outputFormatProbe.getSupportedAudioCodecs()
        );
      }
    }
  } catch (probeErr) {
    if (probeErr instanceof DOMException && probeErr.name === 'AbortError') {
      callbacks.onProgress(0);
      callbacks.onStatus('MP4 export cancelled.');
      return;
    }
    webCodecsUnavailableReason =
      probeErr instanceof Error ? probeErr.message : 'Unsupported WebCodecs';
  }

  if (!webCodecsUnavailableReason && videoCodec) {
    try {
      throwIfAborted();
      if (!isQuickTest && !muted) {
        callbacks.onStatus(`Synthesizing synchronized audio track (${resTag} · ${fps}fps)...`);
        renderedAudio = await renderOfflineAudioTrack(
          config,
          bgMusicBuffer,
          muted,
          musicVolume
        );
        throwIfAborted();
      }

      const isSoftGl = typeof document !== 'undefined' && detectSoftwareGl();
      const segPlan = buildSegmentedExportPlan(exportDuration, fps, isQuickTest ? 1 : segments);
      let totalSavedMb = 0;

      for (let p = 0; p < segPlan.parts.length; p++) {
        throwIfAborted();
        const part = segPlan.parts[p];
        const partName = isQuickTest
          ? filename
          : buildSegmentFileBaseName(
              config.title,
              aspectMode,
              resolution,
              fps,
              part.partIndex,
              part.totalParts
            );

        let outputFormat: Mp4OutputFormat | null = new Mp4OutputFormat();
        let target: BufferTarget | null = new BufferTarget();
        let output: Output | null = new Output({
          format: outputFormat,
          target,
        });

        const videoSource = new CanvasSource(canvas, {
          codec: videoCodec,
          quality: new Quality({ bitrate }),
          latencyMode: isQuickTest || isSoftGl ? 'realtime' : 'quality',
        });
        output.addVideoTrack(videoSource);

        let audioSource: AudioBufferSource | null = null;
        if (audioCodec && renderedAudio) {
          audioSource = new AudioBufferSource({
            codec: audioCodec,
            quality: new Quality({ bitrate: 192_000 }),
          });
          output.addAudioTrack(audioSource);
        }

        await output.start();
        if (audioSource && renderedAudio) {
          const sliceStart = startTime + part.startTime;
          const partAudio =
            part.totalParts > 1 || range
              ? sliceAudioBuffer(renderedAudio, sliceStart, part.durationSec)
              : renderedAudio;
          await audioSource.add(partAudio);
          audioSource.close();
        }

        const partTag = isQuickTest
          ? 'Quick Test · '
          : part.totalParts > 1
            ? `Part ${p + 1}/${part.totalParts} · `
            : '';
        callbacks.onStatus(
          `${partTag}Rendering ${isQuickTest ? 'Fast Preview' : 'Final quality'} · ${part.frameCount} frames (${width}x${height} ${fps}fps)...`
        );

        for (let localF = 0; localF < part.frameCount; localF++) {
          throwIfAborted();
          const globalF = part.startFrame + localF;
          const sceneTime = startTime + globalF * segPlan.frameDuration;
          const trackTime = localF * segPlan.frameDuration;
          await renderAtTime(sceneTime);
          await videoSource.add(trackTime, segPlan.frameDuration);
          throwIfAborted();
          callbacks.onProgress(Math.round(((globalF + 1) / segPlan.totalFrames) * 100));
          await new Promise((r) => setTimeout(r, 0));
        }

        throwIfAborted();
        videoSource.close();
        await output.finalize();

        const mp4Buffer = target.buffer;
        if (!mp4Buffer) {
          throw new Error(`Empty MP4 output buffer for ${partName}`);
        }

        const blob = new Blob([mp4Buffer], { type: 'video/mp4' });
        totalSavedMb += blob.size / (1024 * 1024);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${partName}.mp4`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);

        // Release references between parts so mobile browsers reclaim memory before next segment
        target = null;
        output = null;
        outputFormat = null;
        if (p < segPlan.parts.length - 1) {
          callbacks.onStatus(`Saved ${partName}.mp4 — freeing memory before part ${p + 2}/${part.totalParts}...`);
          await new Promise((r) => setTimeout(r, 120));
        }
      }
      renderedAudio = null;

      callbacks.onProgress(100);
      callbacks.onStatus(
        isQuickTest
          ? `Quick Test MP4 ready (${width}×${height} · ${fps}fps, ${segPlan.totalFrames} frames, ${exportDuration.toFixed(1)}s, ${totalSavedMb.toFixed(1)} MB).`
          : segPlan.parts.length > 1
            ? `Exported ${segPlan.parts.length} MP4 parts (${resTag} · ${fps}fps, ${segPlan.totalFrames} frames, ${totalSavedMb.toFixed(1)} MB total).`
            : `${resTag} ${fps}fps MP4 export complete (${segPlan.totalFrames} frames, ${totalSavedMb.toFixed(1)} MB).`
      );
      return;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        callbacks.onProgress(0);
        callbacks.onStatus('MP4 export cancelled.');
        return;
      }
      throw err;
    }
  }

  const reason = webCodecsUnavailableReason ?? 'Unsupported WebCodecs';
  callbacks.onStatus(`Using real-time ${fps}fps recorder fallback (${reason})...`);
  callbacks.onFallbackPlaybackStart();

  const stream = canvas.captureStream(fps);
  const mime = MediaRecorder.isTypeSupported('video/mp4;codecs=avc1,opus')
    ? 'video/mp4;codecs=avc1,opus'
    : MediaRecorder.isTypeSupported('video/mp4')
      ? 'video/mp4'
      : 'video/webm';
  const ext = mime.includes('mp4') ? 'mp4' : 'webm';

  await new Promise<void>((resolve) => {
    const rec = new MediaRecorder(stream, {
      mimeType: mime,
      videoBitsPerSecond: bitrate,
    });
    const chunks: BlobPart[] = [];
    let cancelled = false;

    rec.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    rec.onstop = () => {
      if (cancelled) {
        callbacks.onProgress(0);
        callbacks.onStatus('Export cancelled.');
        resolve();
        return;
      }
      const blob = new Blob(chunks, { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${filename}.${ext}`;
      a.click();
      URL.revokeObjectURL(url);
      callbacks.onProgress(100);
      callbacks.onStatus(`Exported ${resTag} ${fps}fps .${ext} via fallback recorder.`);
      resolve();
    };
    rec.start(250);
    const timer = setInterval(() => {
      if (signal?.aborted) {
        cancelled = true;
        clearInterval(timer);
        if (rec.state !== 'inactive') rec.stop();
        return;
      }
      const curT = callbacks.getCurrentPlaybackTime();
      callbacks.onProgress(Math.round((curT / tl.totalDuration) * 100));
      if (curT >= tl.totalDuration - 0.05) {
        clearInterval(timer);
        if (rec.state !== 'inactive') rec.stop();
      }
    }, 200);
  });
}
