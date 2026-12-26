import type { RankingItem, TimelineInfo } from '../types/template';

export const MAX_PILLAR_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB
export const MAX_ACTIVE_PILLAR_VIDEOS = 3;
export const PILLAR_VIDEO_RIGHTS_NOTICE = 'Only use videos you own or have permission to use';

export type VideoFitMode = 'cover' | 'contain';

export interface VideoCropRect {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
  dx: number;
  dy: number;
  dw: number;
  dh: number;
}

export function validatePillarVideoFile(file: {
  size: number;
  type?: string;
  name?: string;
}): { ok: true } | { ok: false; error: string } {
  const name = (file.name ?? '').toLowerCase();
  const type = (file.type ?? '').toLowerCase();
  const validExt =
    !name ||
    name.endsWith('.mp4') ||
    name.endsWith('.webm') ||
    name.endsWith('.m4v') ||
    name.endsWith('.mov');
  const validMime =
    !type ||
    type === 'video/mp4' ||
    type === 'video/webm' ||
    type === 'video/quicktime' ||
    type.startsWith('video/');

  if (!validExt && !validMime) {
    return { ok: false, error: 'Please upload an MP4 or WebM video file.' };
  }
  if (file.size > MAX_PILLAR_VIDEO_BYTES) {
    const mb = (file.size / (1024 * 1024)).toFixed(1);
    return {
      ok: false,
      error: `Video is ${mb} MB. Maximum file size per pillar is 50 MB.`,
    };
  }
  return { ok: true };
}

export function computePillarVideoTargetTime(params: {
  sceneTime: number;
  revealStart: number;
  trimStart?: number;
  trimEnd?: number;
  videoDuration: number;
  speed?: number;
  loop?: boolean;
  freezeLastFrame?: boolean;
}): number {
  const safeDur = Number.isFinite(params.videoDuration) && params.videoDuration > 0.05
    ? params.videoDuration
    : 10;
  const effStart = Math.max(0, Math.min(safeDur - 0.05, params.trimStart ?? 0));
  const rawEnd =
    params.trimEnd !== undefined && params.trimEnd > effStart + 0.05
      ? Math.min(safeDur, params.trimEnd)
      : safeDur;
  const span = Math.max(0.05, rawEnd - effStart);
  const speed = Math.max(0.25, Math.min(2.5, params.speed ?? 1));
  const loop = params.loop !== false;
  const freezeLast = params.freezeLastFrame !== false;

  if (params.sceneTime <= params.revealStart) {
    return effStart;
  }

  const elapsed = (params.sceneTime - params.revealStart) * speed;
  if (loop) {
    return effStart + (elapsed % span);
  }
  if (elapsed >= span) {
    return freezeLast ? Math.max(effStart, rawEnd - 0.02) : effStart;
  }
  return Math.min(rawEnd, effStart + elapsed);
}

export function selectNearestActiveVideoIndices(
  candidates: Array<{ idx: number; dist: number; hasVideo: boolean }>,
  maxActive = MAX_ACTIVE_PILLAR_VIDEOS
): number[] {
  return candidates
    .filter((c) => c.hasVideo && Number.isFinite(c.dist))
    .sort((a, b) => a.dist - b.dist || a.idx - b.idx)
    .slice(0, Math.max(0, maxActive))
    .map((c) => c.idx);
}

export function computeVideoCoverContainRect(
  srcW: number,
  srcH: number,
  dstX: number,
  dstY: number,
  dstW: number,
  dstH: number,
  fit: VideoFitMode = 'cover',
  yBias = 0.5
): VideoCropRect {
  const sW = Math.max(1, srcW);
  const sH = Math.max(1, srcH);
  const srcRatio = sW / sH;
  const dstRatio = Math.max(0.01, dstW / Math.max(1, dstH));

  if (fit === 'contain') {
    let dw = dstW;
    let dh = dw / srcRatio;
    if (dh > dstH) {
      dh = dstH;
      dw = dh * srcRatio;
    }
    return {
      sx: 0,
      sy: 0,
      sw: sW,
      sh: sH,
      dx: dstX + (dstW - dw) * 0.5,
      dy: dstY + (dstH - dh) * 0.5,
      dw,
      dh,
    };
  }

  // Cover: crop cleanly without distortion (yBias allows top-biased framing for portraits)
  const clampedYBias = Math.max(0, Math.min(1, yBias));
  let sx = 0;
  let sy = 0;
  let sw = sW;
  let sh = sH;
  if (srcRatio > dstRatio) {
    sw = sH * dstRatio;
    sx = (sW - sw) * 0.5;
  } else {
    sh = sW / dstRatio;
    sy = Math.max(0, (sH - sh) * clampedYBias);
  }
  return {
    sx,
    sy,
    sw,
    sh,
    dx: dstX,
    dy: dstY,
    dw: dstW,
    dh: dstH,
  };
}

export function itemHasActiveVideo(item: RankingItem): boolean {
  return item.mediaType === 'video' && Boolean(item.videoUrl && item.videoUrl.trim().length > 0);
}

export interface PillarAudioDuckWindow {
  idx: number;
  startSec: number;
  endSec: number;
  videoUrl: string;
  trimStart: number;
  trimEnd?: number;
  speed: number;
  loop: boolean;
  volume: number;
}

export function computeUnmutedPillarVideoWindows(
  items: RankingItem[],
  tl: TimelineInfo
): PillarAudioDuckWindow[] {
  const out: PillarAudioDuckWindow[] = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (!itemHasActiveVideo(it)) continue;
    if (it.videoMuted !== false) continue;
    const vol = Math.max(0, Math.min(100, it.videoVolume ?? 80));
    if (vol <= 0) continue;

    const startSec = tl.slotStarts[i] ?? tl.pillarStart;
    const durSec = tl.slotDurs[i] ?? 2;
    const endSec = Math.min(tl.totalDuration, startSec + durSec + 0.35);
    out.push({
      idx: i,
      startSec,
      endSec,
      videoUrl: it.videoUrl!.trim(),
      trimStart: Math.max(0, it.videoTrimStart ?? 0),
      trimEnd: it.videoTrimEnd,
      speed: Math.max(0.4, Math.min(2.0, it.videoSpeed ?? 1)),
      loop: it.videoLoop !== false,
      volume: vol / 100,
    });
  }
  return out;
}
