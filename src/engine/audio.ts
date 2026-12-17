import type { VideoTemplateConfig } from '../types/template';
import { computeCountUpDuration, computeTimeline } from '../utils/timeline';
import { computeUnmutedPillarVideoWindows } from './pillarVideo';

export type SoundEffectType = 'tick' | 'whoosh' | 'impact' | 'pop';

export interface ScheduledAudioCue {
  type: SoundEffectType;
  when: number;
  pitch: number;
  slotIndex?: number;
  rankFromTop?: number;
}

const noiseBufferCache = new WeakMap<BaseAudioContext, AudioBuffer>();

function getOrCreateNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const existing = noiseBufferCache.get(ctx);
  if (existing) return existing;

  const length = Math.max(1, Math.floor(ctx.sampleRate * 1.2));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  // Deterministic LCG + mild low-pass smoothing for warm cinematic air/whoosh texture
  let seed = 0x1a2b3c4d;
  let prev = 0;
  for (let i = 0; i < length; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const white = (seed / 0xffffffff) * 2 - 1;
    prev = prev * 0.45 + white * 0.55;
    data[i] = prev;
  }

  noiseBufferCache.set(ctx, buffer);
  return buffer;
}

/**
 * Pure deterministic cue planner shared by offline MP4 audio mixing and unit tests.
 */
export function buildAudioCueSchedule(cfg: VideoTemplateConfig): ScheduledAudioCue[] {
  const tl = computeTimeline(cfg);
  const cues: ScheduledAudioCue[] = [];
  const total = cfg.items.length;

  tl.slotStarts.forEach((st, i) => {
    const dur = tl.slotDurs[i];
    const rankFromTop = total - 1 - i;

    // Soft aerodynamic whoosh into each pillar transition
    cues.push({
      type: 'whoosh',
      when: st,
      pitch: 105 + Math.min(60, i * 2.5),
      slotIndex: i,
    });

    // Deeper sub-bass cinematic impact for the Top 3 pillars (#3, #2, #1 deepest)
    if (rankFromTop >= 0 && rankFromTop < 3) {
      cues.push({
        type: 'impact',
        when: st + 0.06,
        pitch: 96 - (2 - rankFromTop) * 8,
        slotIndex: i,
        rankFromTop,
      });
    }

    // Crisp mechanical ticks strictly synchronized inside the <=0.85s count-up window
    const countUpDur = computeCountUpDuration(dur);
    for (let k = 1; k <= 8; k++) {
      cues.push({
        type: 'tick',
        when: st + (countUpDur * k) / 9,
        pitch: 920,
        slotIndex: i,
      });
    }

    if (cfg.items[i].callout || cfg.items[i].subBadge) {
      cues.push({
        type: 'pop',
        when: st + Math.min(0.45, dur * 0.2) + 0.12,
        pitch: 540,
        slotIndex: i,
      });
    }
  });

  // Outro interaction pops (Like, Subscribe, Notification bell)
  cues.push({ type: 'pop', when: tl.outroStart + 0.1, pitch: 540 });
  cues.push({ type: 'pop', when: tl.outroStart + 1.4, pitch: 580 });
  cues.push({ type: 'pop', when: tl.outroStart + 2.75, pitch: 640 });

  return cues;
}

export function scheduleSoundEffect(
  ctx: BaseAudioContext,
  dest: AudioNode,
  type: SoundEffectType,
  when: number,
  pitch = 120
): void {
  const t0 = Math.max(0, when);

  if (type === 'tick') {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(920, t0);
    osc.frequency.exponentialRampToValueAtTime(340, t0 + 0.03);
    g.gain.setValueAtTime(0.048, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.034);
    osc.connect(g);
    g.connect(dest);
    osc.start(t0);
    osc.stop(t0 + 0.038);
    return;
  }

  if (type === 'whoosh') {
    // Soft filtered air swoosh + subtle airy pitch swell between pillars
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = getOrCreateNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(1.5, t0);
    filter.frequency.setValueAtTime(240, t0);
    filter.frequency.exponentialRampToValueAtTime(920, t0 + 0.14);
    filter.frequency.exponentialRampToValueAtTime(280, t0 + 0.42);

    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.0008, t0);
    nGain.gain.linearRampToValueAtTime(0.11, t0 + 0.13);
    nGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.44);

    noiseSrc.connect(filter);
    filter.connect(nGain);
    nGain.connect(dest);
    noiseSrc.start(t0, 0, 0.46);

    const airOsc = ctx.createOscillator();
    const airGain = ctx.createGain();
    airOsc.type = 'sine';
    airOsc.frequency.setValueAtTime(Math.max(70, pitch * 0.65), t0);
    airOsc.frequency.exponentialRampToValueAtTime(Math.max(110, pitch * 1.3), t0 + 0.28);
    airGain.gain.setValueAtTime(0.0005, t0);
    airGain.gain.linearRampToValueAtTime(0.035, t0 + 0.1);
    airGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.36);
    airOsc.connect(airGain);
    airGain.connect(dest);
    airOsc.start(t0);
    airOsc.stop(t0 + 0.38);
    return;
  }

  if (type === 'impact') {
    // Deep cinematic sub-bass boom + warm low transient punch for Top 3 reveals
    const subOsc = ctx.createOscillator();
    const subGain = ctx.createGain();
    const startFreq = Math.max(68, pitch);
    const tailFreq = Math.max(28, startFreq * 0.36);
    subOsc.type = 'sine';
    subOsc.frequency.setValueAtTime(startFreq, t0);
    subOsc.frequency.exponentialRampToValueAtTime(tailFreq, t0 + 0.55);
    subGain.gain.setValueAtTime(0.001, t0);
    subGain.gain.linearRampToValueAtTime(0.32, t0 + 0.018);
    subGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.85);
    subOsc.connect(subGain);
    subGain.connect(dest);
    subOsc.start(t0);
    subOsc.stop(t0 + 0.88);

    const punchOsc = ctx.createOscillator();
    const punchGain = ctx.createGain();
    punchOsc.type = 'triangle';
    punchOsc.frequency.setValueAtTime(startFreq * 1.75, t0);
    punchOsc.frequency.exponentialRampToValueAtTime(Math.max(42, startFreq * 0.52), t0 + 0.19);
    punchGain.gain.setValueAtTime(0.001, t0);
    punchGain.gain.linearRampToValueAtTime(0.14, t0 + 0.01);
    punchGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.24);
    punchOsc.connect(punchGain);
    punchGain.connect(dest);
    punchOsc.start(t0);
    punchOsc.stop(t0 + 0.26);

    const thudSrc = ctx.createBufferSource();
    thudSrc.buffer = getOrCreateNoiseBuffer(ctx);
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.setValueAtTime(460, t0);
    lowpass.frequency.exponentialRampToValueAtTime(110, t0 + 0.26);
    const thudGain = ctx.createGain();
    thudGain.gain.setValueAtTime(0.001, t0);
    thudGain.gain.linearRampToValueAtTime(0.16, t0 + 0.012);
    thudGain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.3);
    thudSrc.connect(lowpass);
    lowpass.connect(thudGain);
    thudGain.connect(dest);
    thudSrc.start(t0, 0.2, 0.32);
    return;
  }

  // Crisp subtle card pop
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(pitch, t0);
  osc.frequency.exponentialRampToValueAtTime(pitch * 1.9, t0 + 0.085);
  g.gain.setValueAtTime(0.075, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.115);
  osc.connect(g);
  g.connect(dest);
  osc.start(t0);
  osc.stop(t0 + 0.125);
}

export async function renderOfflineAudioTrack(
  cfg: VideoTemplateConfig,
  bgMusicBuffer: AudioBuffer | null,
  muted: boolean,
  musicVolume = 1
): Promise<AudioBuffer> {
  const tl = computeTimeline(cfg);
  const sampleRate = 48000;
  const offCtx = new OfflineAudioContext(2, Math.ceil(tl.totalDuration * sampleRate), sampleRate);
  const baseMusicGain = Math.max(0, Math.min(1.5, musicVolume)) * 0.24;

  if (!muted) {
    // Master glue compressor prevents digital clipping when mixing soundtrack & pillar video audio
    const masterLimiter = offCtx.createDynamicsCompressor();
    masterLimiter.threshold.setValueAtTime(-6, 0);
    masterLimiter.knee.setValueAtTime(12, 0);
    masterLimiter.ratio.setValueAtTime(4, 0);
    masterLimiter.attack.setValueAtTime(0.004, 0);
    masterLimiter.release.setValueAtTime(0.18, 0);
    masterLimiter.connect(offCtx.destination);

    const videoWindows = computeUnmutedPillarVideoWindows(cfg.items, tl);

    if (bgMusicBuffer && baseMusicGain > 0.001) {
      const src = offCtx.createBufferSource();
      src.buffer = bgMusicBuffer;
      src.loop = true;
      const musicGain = offCtx.createGain();
      musicGain.gain.setValueAtTime(baseMusicGain, 0);

      // Duck background music cleanly while an unmuted pillar video is playing
      for (const win of videoWindows) {
        const vDuck = baseMusicGain * 0.22;
        musicGain.gain.setValueAtTime(baseMusicGain, Math.max(0, win.startSec - 0.08));
        musicGain.gain.linearRampToValueAtTime(vDuck, win.startSec + 0.08);
        musicGain.gain.setValueAtTime(vDuck, Math.max(win.startSec + 0.1, win.endSec - 0.1));
        musicGain.gain.linearRampToValueAtTime(
          baseMusicGain,
          Math.min(tl.totalDuration - 0.1, win.endSec + 0.2)
        );
      }

      const fadeStart = Math.max(0.5, tl.totalDuration - 0.8);
      musicGain.gain.setValueAtTime(baseMusicGain, fadeStart);
      musicGain.gain.linearRampToValueAtTime(Math.min(0.015, baseMusicGain), tl.totalDuration);
      src.connect(musicGain);
      musicGain.connect(masterLimiter);
      src.start(0);
      src.stop(tl.totalDuration);
    }

    if (videoWindows.length > 0 && typeof fetch === 'function') {
      const decodedMap = new Map<string, AudioBuffer | null>();
      for (const win of videoWindows) {
        if (!decodedMap.has(win.videoUrl)) {
          try {
            const resp = await fetch(win.videoUrl);
            if (!resp.ok) {
              decodedMap.set(win.videoUrl, null);
              continue;
            }
            const arr = await resp.arrayBuffer();
            const buf = await offCtx.decodeAudioData(arr);
            decodedMap.set(win.videoUrl, buf);
          } catch {
            decodedMap.set(win.videoUrl, null);
          }
        }
        const buf = decodedMap.get(win.videoUrl);
        if (!buf || buf.duration <= 0.05) continue;

        const src = offCtx.createBufferSource();
        src.buffer = buf;
        src.playbackRate.setValueAtTime(win.speed, 0);
        const effStart = Math.max(0, Math.min(buf.duration - 0.05, win.trimStart));
        const effEnd =
          win.trimEnd !== undefined && win.trimEnd > effStart + 0.05
            ? Math.min(buf.duration, win.trimEnd)
            : buf.duration;
        const clipSpan = Math.max(0.05, effEnd - effStart);
        src.loop = win.loop;
        if (win.loop) {
          src.loopStart = effStart;
          src.loopEnd = effEnd;
        }
        const vGain = offCtx.createGain();
        vGain.gain.setValueAtTime(win.volume * 0.85, Math.max(0, win.startSec));
        src.connect(vGain);
        vGain.connect(masterLimiter);
        const playDur = Math.max(0.05, win.endSec - win.startSec);
        if (win.loop) {
          src.start(win.startSec, effStart, playDur);
        } else {
          src.start(win.startSec, effStart, Math.min(playDur, clipSpan / win.speed));
        }
      }
    }

  }

  return offCtx.startRendering();
}

export function sliceAudioBuffer(
  source: AudioBuffer,
  startSec: number,
  durationSec: number
): AudioBuffer {
  const sampleRate = source.sampleRate || 48000;
  const numChannels = Math.max(1, source.numberOfChannels);
  const startSample = Math.max(0, Math.min(source.length, Math.floor(startSec * sampleRate)));
  const length = Math.max(1, Math.ceil(durationSec * sampleRate));
  const slice = new AudioBuffer({
    numberOfChannels: numChannels,
    length,
    sampleRate,
  });
  for (let ch = 0; ch < numChannels; ch++) {
    const srcData = source.getChannelData(ch);
    const dstData = slice.getChannelData(ch);
    const availEnd = Math.min(source.length, startSample + length);
    if (availEnd > startSample) {
      dstData.set(srcData.subarray(startSample, availEnd), 0);
    }
  }
  return slice;
}
