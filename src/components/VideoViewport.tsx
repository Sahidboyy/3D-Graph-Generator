import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  CheckCircle2,
  AlertCircle,
  Monitor,
  Smartphone,
} from 'lucide-react';
import type {
  AspectMode,
  CameraControlSettings,
  CameraKeyframe,
  CameraStyleId,
  PreviewQuality,
  RankingItem,
  TimelineInfo,
} from '../types/template';
import {
  sampleCompiledCameraPath,
  type CompiledCameraPath,
} from '../engine/cameraModes';

interface VideoViewportProps {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  scrubberRef: React.RefObject<HTMLInputElement | null>;
  timeLabelRef: React.RefObject<HTMLSpanElement | null>;
  aspectMode: AspectMode;
  isExporting: boolean;
  isPlaying: boolean;
  isMuted: boolean;
  speed: number;
  previewQuality: PreviewQuality;
  cameraOnlyPreview?: boolean;
  cameraControl?: CameraControlSettings;
  cameraStyle?: CameraStyleId;
  showCameraPath?: boolean;
  compiledPath?: CompiledCameraPath | null;
  keyframes?: CameraKeyframe[];
  selectedKeyframeId?: string | null;
  getCurrentTime?: () => number;
  timeline: TimelineInfo;
  items: RankingItem[];
  adaptiveNotice?: string | null;
  statusMsg: string;
  statusIsError: boolean;
  onAspectModeChange: (mode: AspectMode) => void;
  onTogglePlay: () => void;
  onRestart: () => void;
  onToggleMute: () => void;
  onSpeedChange: (speed: number) => void;
  onPreviewQualityChange: (quality: PreviewQuality) => void;
  onToggleCameraOnlyPreview?: (enabled: boolean) => void;
  onDismissAdaptiveNotice?: () => void;
  onCameraControlChange?: (next: CameraControlSettings) => void;
  onSelectKeyframeId?: (id: string | null) => void;
  onUpdateKeyframe?: (id: string, patch: Partial<CameraKeyframe>) => void;
  onJumpToTime?: (timeSec: number) => void;
  onScrub: (norm: number) => void;
}

function projectWorldPoint(
  point: [number, number, number],
  camPos: [number, number, number],
  camLook: [number, number, number],
  fovDeg: number,
  stageW: number,
  stageH: number
): { x: number; y: number; depth: number } | null {
  const fx = camLook[0] - camPos[0];
  const fy = camLook[1] - camPos[1];
  const fz = camLook[2] - camPos[2];
  const fLen = Math.hypot(fx, fy, fz);
  if (fLen < 0.01) return null;
  const fxn = fx / fLen;
  const fyn = fy / fLen;
  const fzn = fz / fLen;

  let rx = -fzn;
  let rz = fxn;
  const rLen = Math.hypot(rx, rz);
  if (rLen < 1e-4) {
    rx = 1;
    rz = 0;
  } else {
    rx /= rLen;
    rz /= rLen;
  }
  const ux = -rz * fyn;
  const uz = rx * fyn;
  const uy = rz * fxn - rx * fzn;

  const vx = point[0] - camPos[0];
  const vy = point[1] - camPos[1];
  const vz = point[2] - camPos[2];
  const depth = vx * fxn + vy * fyn + vz * fzn;
  if (depth <= 0.25) return null;

  const aspect = stageW / Math.max(1, stageH);
  const vTan = Math.tan(((Math.min(90, Math.max(18, fovDeg)) * 0.5) * Math.PI) / 180);
  const hTan = vTan * aspect;
  const camX = vx * rx + vz * rz;
  const camY = vx * ux + vy * uy + vz * uz;
  const ndcX = camX / (depth * hTan);
  const ndcY = camY / (depth * vTan);
  return {
    x: (ndcX * 0.5 + 0.5) * stageW,
    y: (0.5 - ndcY * 0.5) * stageH,
    depth,
  };
}

function formatSeconds(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export const VideoViewport: React.FC<VideoViewportProps> = ({
  canvasRef,
  scrubberRef,
  timeLabelRef,
  aspectMode,
  isExporting,
  isPlaying,
  isMuted,
  speed,
  previewQuality,
  cameraOnlyPreview = false,
  cameraControl,
  cameraStyle,
  showCameraPath = false,
  compiledPath,
  keyframes,
  selectedKeyframeId,
  getCurrentTime,
  timeline,
  items,
  adaptiveNotice,
  statusMsg,
  statusIsError,
  onAspectModeChange,
  onTogglePlay,
  onRestart,
  onToggleMute,
  onSpeedChange,
  onPreviewQualityChange,
  onToggleCameraOnlyPreview,
  onDismissAdaptiveNotice,
  onCameraControlChange,
  onSelectKeyframeId,
  onUpdateKeyframe,
  onJumpToTime,
  onScrub,
}) => {
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const [stageBox, setStageBox] = useState<{ w: number; h: number } | null>(null);
  const [hudTime, setHudTime] = useState(0);

  const dragRef = useRef<{
    startX: number;
    startY: number;
    baseYaw: number;
    basePitch: number;
  } | null>(null);

  const gizmoDragRef = useRef<{
    kind: 'orbitPos' | 'moveLook';
    kfId: string;
    startX: number;
    startY: number;
    startPos: [number, number, number];
    startLook: [number, number, number];
  } | null>(null);

  const isManual = cameraControl?.mode === 'manual' && Boolean(onCameraControlChange);
  const isManualKeyframesGizmo =
    !isManual && cameraStyle === 'manualKeyframes' && Boolean(onUpdateKeyframe);
  const camRef = useRef(cameraControl);
  camRef.current = cameraControl;
  const camChangeRef = useRef(onCameraControlChange);
  camChangeRef.current = onCameraControlChange;

  const activeKf =
    isManualKeyframesGizmo && keyframes && keyframes.length > 0
      ? keyframes.find((k) => k.id === selectedKeyframeId) ?? keyframes[0]
      : null;

  // Poll playback timestamp smoothly when Debug Path HUD or Keyframe Gizmo overlay is visible
  useEffect(() => {
    if ((!showCameraPath && !isManualKeyframesGizmo) || !getCurrentTime) return;
    setHudTime(getCurrentTime());
    const id = window.setInterval(() => {
      setHudTime(getCurrentTime());
    }, 60);
    return () => window.clearInterval(id);
  }, [showCameraPath, isManualKeyframesGizmo, getCurrentTime]);

  // Measure available center area so canvas preserves exact 16:9 or 9:16 without page scroll
  useEffect(() => {
    const el = stageContainerRef.current;
    if (!el) return;
    const targetRatio = aspectMode === '16:9' ? 16 / 9 : 9 / 16;

    const computeSize = () => {
      const rect = el.getBoundingClientRect();
      const availW = Math.max(160, rect.width - 16);
      const availH = Math.max(160, rect.height - 16);
      let w = availW;
      let h = w / targetRatio;
      if (h > availH) {
        h = availH;
        w = h * targetRatio;
      }
      setStageBox({ w: Math.floor(w), h: Math.floor(h) });
    };

    computeSize();
    const ro = new ResizeObserver(computeSize);
    ro.observe(el);
    return () => ro.disconnect();
  }, [aspectMode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onNativeWheel = (e: WheelEvent) => {
      const ctrl = camRef.current;
      const update = camChangeRef.current;
      if (!ctrl || ctrl.mode !== 'manual' || !update) return;
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.08 : -0.08;
      const nextZoom = Math.max(
        0.45,
        Math.min(2.2, Math.round((ctrl.zoom + delta) * 20) / 20)
      );
      if (nextZoom !== ctrl.zoom) {
        update({ ...ctrl, zoom: nextZoom });
      }
    };
    canvas.addEventListener('wheel', onNativeWheel, { passive: false });
    return () => {
      canvas.removeEventListener('wheel', onNativeWheel);
    };
  }, [canvasRef]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isManualKeyframesGizmo && activeKf && onUpdateKeyframe) {
      e.currentTarget.setPointerCapture(e.pointerId);
      gizmoDragRef.current = {
        kind: 'orbitPos',
        kfId: activeKf.id,
        startX: e.clientX,
        startY: e.clientY,
        startPos: [...activeKf.pos],
        startLook: [...activeKf.look],
      };
      return;
    }
    if (!isManual || !cameraControl) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      baseYaw: cameraControl.horizontalAngle,
      basePitch: cameraControl.verticalAngle,
    };
  };

  const applyGizmoDrag = (e: React.PointerEvent<Element>) => {
    const g = gizmoDragRef.current;
    if (!g || !onUpdateKeyframe) return;
    const dx = e.clientX - g.startX;
    const dy = e.clientY - g.startY;
    if (g.kind === 'moveLook') {
      const nextLook: [number, number, number] = [
        Math.round((g.startLook[0] + dx * 0.08) * 100) / 100,
        Math.max(0.2, Math.round((g.startLook[1] - dy * 0.08) * 100) / 100),
        g.startLook[2],
      ];
      onUpdateKeyframe(g.kfId, { look: nextLook });
      return;
    }
    // Orbit / elevate active keyframe camera position around look target
    const ox = g.startPos[0] - g.startLook[0];
    const oy = g.startPos[1] - g.startLook[1];
    const oz = g.startPos[2] - g.startLook[2];
    const horizDist = Math.max(2, Math.hypot(ox, oz));
    const baseTheta = Math.atan2(ox, oz);
    if (e.shiftKey) {
      onUpdateKeyframe(g.kfId, {
        pos: [
          Math.round((g.startPos[0] - dx * 0.1) * 100) / 100,
          Math.max(1.2, Math.round((g.startPos[1] + dy * 0.1) * 100) / 100),
          g.startPos[2],
        ],
      });
    } else {
      const theta = baseTheta - dx * 0.008;
      const nextX = g.startLook[0] + Math.sin(theta) * horizDist;
      const nextZ = g.startLook[2] + Math.cos(theta) * horizDist;
      const nextY = Math.max(1.2, g.startLook[1] + oy + dy * 0.08);
      onUpdateKeyframe(g.kfId, {
        pos: [
          Math.round(nextX * 100) / 100,
          Math.round(nextY * 100) / 100,
          Math.round(nextZ * 100) / 100,
        ],
      });
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (gizmoDragRef.current) {
      applyGizmoDrag(e);
      return;
    }
    if (!dragRef.current || !cameraControl || !onCameraControlChange) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    const nextYaw = Math.max(
      -75,
      Math.min(75, Math.round(dragRef.current.baseYaw - dx * 0.25))
    );
    const nextPitch = Math.max(
      -15,
      Math.min(45, Math.round(dragRef.current.basePitch + dy * 0.18))
    );
    if (
      nextYaw !== cameraControl.horizontalAngle ||
      nextPitch !== cameraControl.verticalAngle
    ) {
      onCameraControlChange({
        ...cameraControl,
        horizontalAngle: nextYaw,
        verticalAngle: nextPitch,
      });
    }
  };

  const handlePointerUp = () => {
    dragRef.current = null;
    gizmoDragRef.current = null;
  };

  const totalDur = Math.max(0.1, timeline.totalDuration);
  const currentSample =
    compiledPath && compiledPath.samples.length > 0
      ? sampleCompiledCameraPath(compiledPath, hudTime)
      : null;

  const speedGraphData = (() => {
    if (!showCameraPath || !compiledPath || compiledPath.samples.length < 2) return null;
    const samples = compiledPath.samples;
    const maxV = Math.max(1, samples.reduce((m, s) => Math.max(m, s.speed), 0));
    const w = 200;
    const h = 44;
    const step = Math.max(1, Math.floor(samples.length / 80));
    const pts: string[] = [];
    for (let i = 0; i < samples.length; i += step) {
      const x = (samples[i].t / Math.max(0.1, compiledPath.totalDuration)) * w;
      const y = h - 4 - (samples[i].speed / maxV) * (h - 8);
      pts.push(`${x.toFixed(1)},${y.toFixed(1)}`);
    }
    const last = samples[samples.length - 1];
    pts.push(`${w.toFixed(1)},${(h - 4 - (last.speed / maxV) * (h - 8)).toFixed(1)}`);
    const cursorX = Math.max(
      0,
      Math.min(w, (hudTime / Math.max(0.1, compiledPath.totalDuration)) * w)
    );
    return {
      polyline: pts.join(' '),
      maxV,
      cursorX,
      w,
      h,
      curSpeed: currentSample?.speed ?? 0,
    };
  })();

  const lookTargetProj =
    isManualKeyframesGizmo && activeKf && currentSample && stageBox
      ? projectWorldPoint(
          activeKf.look,
          currentSample.pose.pos,
          currentSample.pose.look,
          currentSample.fov,
          stageBox.w,
          stageBox.h
        )
      : null;

  return (
    <section
      aria-label="Video preview and timeline"
      className="flex-1 min-w-0 min-h-0 flex flex-col bg-[#09090b]"
    >
      {/* Top switch above preview */}
      <div className="px-4 py-2 border-b border-zinc-800 bg-[#121215] flex items-center justify-between gap-4 shrink-0">
        <div
          role="group"
          aria-label="Preview aspect ratio"
          className="flex items-center gap-1 bg-[#09090b] border border-zinc-800 rounded-lg p-0.5 text-xs"
        >
          <button
            type="button"
            aria-pressed={aspectMode === '16:9'}
            disabled={isExporting}
            onClick={() => onAspectModeChange('16:9')}
            className={`px-2.5 py-1 rounded-md font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors disabled:opacity-50 ${
              aspectMode === '16:9'
                ? 'bg-[#dc2626] text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Monitor className="w-3.5 h-3.5" />
            <span>16:9</span>
          </button>
          <button
            type="button"
            aria-pressed={aspectMode === '9:16'}
            disabled={isExporting}
            onClick={() => onAspectModeChange('9:16')}
            className={`px-2.5 py-1 rounded-md font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors disabled:opacity-50 ${
              aspectMode === '9:16'
                ? 'bg-[#dc2626] text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>9:16</span>
          </button>
        </div>

        <div className="flex items-center gap-3 text-[11px] text-zinc-400">
          {isManual && (
            <span className="text-zinc-300 font-medium hidden sm:inline">
              Drag preview to orbit · Scroll to zoom
            </span>
          )}
          {isManualKeyframesGizmo && (
            <span className="text-sky-300 font-medium hidden sm:inline">
              Drag canvas to orbit keyframe · Drag reticle to aim
            </span>
          )}
          <span className="tabular-nums text-zinc-500">
            {aspectMode === '16:9' ? '1280×720' : '720×1280'}
          </span>
        </div>
      </div>

      {/* Centered Aspect-Preserving Preview Stage */}
      <div
        ref={stageContainerRef}
        className="flex-1 min-h-0 flex items-center justify-center p-2 overflow-hidden bg-[#09090b]"
      >
        <div
          className="relative rounded-lg overflow-hidden border border-zinc-800 bg-black flex items-center justify-center shrink-0"
          style={
            stageBox
              ? { width: `${stageBox.w}px`, height: `${stageBox.h}px` }
              : undefined
          }
        >
          <canvas
            ref={canvasRef}
            data-testid="video-canvas"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className={`w-full h-full block ${
              isManual || isManualKeyframesGizmo
                ? 'cursor-grab active:cursor-grabbing touch-none'
                : ''
            }`}
          />

          {/* Interactive 3D Keyframe Gizmo Overlay (Manual Keyframes mode) */}
          {isManualKeyframesGizmo && activeKf && stageBox && currentSample && (
            <div
              className="pointer-events-none absolute inset-0 overflow-hidden"
              data-testid="manual-keyframe-gizmo"
            >
              {/* Projected other keyframes in view */}
              {keyframes?.map((kf, ki) => {
                if (kf.id === activeKf.id) return null;
                const p = projectWorldPoint(
                  kf.pos,
                  currentSample.pose.pos,
                  currentSample.pose.look,
                  currentSample.fov,
                  stageBox.w,
                  stageBox.h
                );
                if (!p || p.x < -20 || p.x > stageBox.w + 20 || p.y < -20 || p.y > stageBox.h + 20) {
                  return null;
                }
                return (
                  <button
                    key={kf.id}
                    type="button"
                    onClick={() => {
                      onSelectKeyframeId?.(kf.id);
                      onJumpToTime?.(kf.time);
                    }}
                    style={{ left: `${p.x}px`, top: `${p.y}px` }}
                    title={`Select KF #${ki + 1} (${kf.time.toFixed(1)}s)`}
                    className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-zinc-900/90 border border-sky-400 text-[9px] font-bold text-sky-200 flex items-center justify-center hover:scale-110 transition-transform"
                  >
                    {ki + 1}
                  </button>
                );
              })}

              {/* Draggable Look-Target 3D Reticle */}
              {lookTargetProj && (
                <div
                  role="slider"
                  aria-label="Drag look target"
                  aria-valuenow={Math.round(activeKf.look[0])}
                  style={{
                    left: `${Math.max(14, Math.min(stageBox.w - 14, lookTargetProj.x))}px`,
                    top: `${Math.max(14, Math.min(stageBox.h - 14, lookTargetProj.y))}px`,
                  }}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                    gizmoDragRef.current = {
                      kind: 'moveLook',
                      kfId: activeKf.id,
                      startX: e.clientX,
                      startY: e.clientY,
                      startPos: [...activeKf.pos],
                      startLook: [...activeKf.look],
                    };
                  }}
                  onPointerMove={(e) => {
                    if (gizmoDragRef.current?.kind === 'moveLook') applyGizmoDrag(e);
                  }}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  title="Drag to aim look-at target (X/Y)"
                  className="pointer-events-auto absolute -translate-x-1/2 -translate-y-1/2 w-7 h-7 rounded-full border-2 border-[#ef4444] bg-[#ef4444]/20 flex items-center justify-center cursor-move touch-none shadow-md"
                >
                  <span className="w-2 h-2 rounded-full bg-white" />
                </div>
              )}

              <div className="absolute bottom-2 left-2 bg-[#09090b]/85 border border-zinc-700/80 rounded px-2 py-1 text-[10px] text-zinc-200">
                Editing Keyframe @ {activeKf.time.toFixed(1)}s · Pos [
                {activeKf.pos.map((n) => n.toFixed(1)).join(', ')}]
              </div>
            </div>
          )}

          {/* Preview-only Live Speed Graph HUD */}
          {showCameraPath && speedGraphData && compiledPath && (
            <div
              data-testid="camera-speed-hud"
              className="pointer-events-none absolute bottom-2 right-2 bg-[#09090b]/85 border border-zinc-700/80 rounded-lg p-2 backdrop-blur-sm text-[10px] text-zinc-200 w-52 shadow-lg"
            >
              <div className="flex items-center justify-between mb-1">
                <span className="font-semibold text-sky-300 uppercase tracking-wide">
                  {compiledPath.effectiveStyle}
                </span>
                <span className="tabular-nums font-bold text-white">
                  {speedGraphData.curSpeed.toFixed(1)} m/s
                </span>
              </div>
              <svg
                width={speedGraphData.w}
                height={speedGraphData.h}
                viewBox={`0 0 ${speedGraphData.w} ${speedGraphData.h}`}
                className="w-full h-11 overflow-visible block"
              >
                <defs>
                  <linearGradient id="camSpeedGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#38bdf8" />
                    <stop offset="50%" stopColor="#facc15" />
                    <stop offset="100%" stopColor="#ef4444" />
                  </linearGradient>
                </defs>
                <polyline
                  fill="none"
                  stroke="url(#camSpeedGrad)"
                  strokeWidth="1.75"
                  points={speedGraphData.polyline}
                />
                <line
                  x1={speedGraphData.cursorX}
                  y1={0}
                  x2={speedGraphData.cursorX}
                  y2={speedGraphData.h}
                  stroke="#ffffff"
                  strokeWidth="1.25"
                  strokeDasharray="2 2"
                />
              </svg>
              <div className="flex items-center justify-between text-[9px] text-zinc-400 mt-0.5 tabular-nums">
                <span>Max Δv: {compiledPath.maxConsecutiveSpeedDelta.toFixed(2)} m/s</span>
                {compiledPath.effectiveStyle === 'cinematicCuts' ? (
                  <span>{compiledPath.cutsPerMinute.toFixed(1)} cuts/min</span>
                ) : (
                  <span>Peak: {speedGraphData.maxV.toFixed(1)} m/s</span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Timeline & Transport Controls */}
      <div className="border-t border-zinc-800 bg-[#121215] px-4 py-2.5 flex flex-col gap-2 shrink-0">
        {/* Scrubber + Pillar Markers */}
        <div className="flex items-center gap-3">
          <div className="relative flex-1 flex flex-col justify-center">
            {/* Pillar Marker Track */}
            <div
              aria-label="Pillar timeline markers"
              className="relative h-3 w-full mb-0.5 select-none"
            >
              {timeline.slotStarts.map((slotTime, idx) => {
                const pct = Math.min(99.2, Math.max(0.4, (slotTime / totalDur) * 100));
                const item = items[idx];
                const rank = items.length - idx;
                const isTop3 = rank <= 3;
                const label = item
                  ? `#${rank} ${item.name} (${formatSeconds(slotTime)})`
                  : `Pillar ${idx + 1} (${formatSeconds(slotTime)})`;
                return (
                  <button
                    key={`${idx}-${item?.name ?? 'slot'}`}
                    type="button"
                    title={label}
                    aria-label={`Jump to ${label}`}
                    onClick={() =>
                      onScrub(Math.min(0.999, (slotTime + 0.05) / totalDur))
                    }
                    style={{ left: `${pct}%` }}
                    className={`absolute bottom-0 -translate-x-1/2 rounded-sm transition-colors cursor-pointer ${
                      isTop3
                        ? 'w-1.5 h-3 bg-[#dc2626] hover:bg-red-400'
                        : 'w-1 h-2 bg-zinc-600 hover:bg-zinc-300'
                    }`}
                  />
                );
              })}
            </div>

            <input
              ref={scrubberRef}
              type="range"
              aria-label="Timeline scrubber"
              min={0}
              max={1}
              step={0.001}
              defaultValue={0}
              onChange={(e) => onScrub(parseFloat(e.target.value))}
              className="w-full h-1.5 accent-[#dc2626] cursor-pointer"
            />
          </div>

          <span className="text-xs text-zinc-400 tabular-nums whitespace-nowrap shrink-0">
            <span ref={timeLabelRef} className="text-zinc-200 font-medium">
              00:00
            </span>{' '}
            / {formatSeconds(timeline.totalDuration)}
          </span>
        </div>

        {/* Transport Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onTogglePlay}
              title="Play or pause (Space)"
              className="bg-zinc-100 hover:bg-white text-zinc-950 px-3.5 py-1.5 rounded-lg font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{isPlaying ? 'Pause' : 'Play'}</span>
            </button>

            <button
              type="button"
              onClick={onRestart}
              title="Restart from beginning"
              className="bg-[#18181c] hover:bg-zinc-800 border border-zinc-800 text-zinc-200 px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restart</span>
            </button>

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={isMuted ? 'Unmute audio' : 'Mute audio'}
              title={isMuted ? 'Unmute audio' : 'Mute audio'}
              className="bg-[#18181c] hover:bg-zinc-800 border border-zinc-800 text-zinc-200 p-1.5 rounded-lg shrink-0 transition-colors"
            >
              {isMuted ? (
                <VolumeX className="w-4 h-4 text-zinc-500" />
              ) : (
                <Volume2 className="w-4 h-4 text-zinc-200" />
              )}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {/* Performance Preset Selector */}
            <div
              role="group"
              aria-label="Performance preset"
              className="flex flex-wrap items-center gap-0.5 bg-[#09090b] border border-zinc-800 rounded-lg p-0.5"
            >
              <span className="text-zinc-500 px-2 whitespace-nowrap">Performance</span>
              {(
                [
                  {
                    id: 'low',
                    label: 'Low (phones)',
                    shortLabel: 'Low',
                    title: 'Low (phones): 1x DPR, 1024 shadows, 0.25x reflections, post off',
                    exportOnly: false,
                  },
                  {
                    id: 'medium',
                    label: 'Medium',
                    shortLabel: 'Medium',
                    title: 'Medium: 1.5x DPR, 2048 shadows, 0.5x reflections & post',
                    exportOnly: false,
                  },
                  {
                    id: 'high',
                    label: 'High',
                    shortLabel: 'High',
                    title: 'High: 2x DPR, 4096 shadows, full reflections & post',
                    exportOnly: false,
                  },
                  {
                    id: 'final',
                    label: 'Final',
                    shortLabel: 'Final',
                    title: 'Final is used automatically for MP4 Export',
                    exportOnly: true,
                  },
                ] as const
              ).map((q) => (
                <button
                  key={q.id}
                  type="button"
                  disabled={q.exportOnly}
                  aria-pressed={previewQuality === q.id}
                  title={q.title}
                  onClick={() => {
                    if (!q.exportOnly) onPreviewQualityChange(q.id);
                  }}
                  className={`px-2 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                    q.exportOnly
                      ? 'text-zinc-500 border border-zinc-800/70 opacity-75 cursor-not-allowed'
                      : previewQuality === q.id
                        ? 'bg-[#dc2626] text-white'
                        : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {q.id === 'low' ? (
                    <>
                      <span className="hidden sm:inline">{q.label}</span>
                      <span className="sm:hidden">{q.shortLabel}</span>
                    </>
                  ) : q.id === 'final' ? (
                    <>
                      <span>Final</span>
                      <span className="ml-1 text-[10px] text-zinc-500">Export</span>
                    </>
                  ) : (
                    q.label
                  )}
                </button>
              ))}
            </div>

            {/* Speed 1x / 1.5x / 2x */}
            <div
              role="group"
              aria-label="Playback speed"
              className="flex items-center gap-0.5 bg-[#09090b] border border-zinc-800 rounded-lg p-0.5"
            >
              <span className="text-zinc-500 px-2 whitespace-nowrap">Speed</span>
              {[1, 1.5, 2].map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={speed === s}
                  onClick={() => onSpeedChange(s)}
                  className={`px-2 py-1 rounded-md text-xs font-medium tabular-nums whitespace-nowrap shrink-0 transition-colors ${
                    speed === s
                      ? 'bg-[#dc2626] text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {s}x
                </button>
              ))}
            </div>
            {/* Camera-only lightweight preview toggle for slow PCs */}
            {onToggleCameraOnlyPreview && (
              <button
                type="button"
                data-testid="camera-only-toggle"
                aria-pressed={cameraOnlyPreview}
                title="Draws pillars as simple colored boxes with labels (no shadows, reflections, bloom, or photos) for smooth camera review"
                onClick={() => onToggleCameraOnlyPreview(!cameraOnlyPreview)}
                className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  cameraOnlyPreview
                    ? 'bg-sky-600 border-sky-500 text-white'
                    : 'bg-[#09090b] border-zinc-800 text-zinc-300 hover:text-white hover:border-zinc-700'
                }`}
              >
                Camera only
              </button>
            )}
          </div>
        </div>

        {/* Adaptive Performance Step-Down Notice */}
        {adaptiveNotice && (
          <div
            data-testid="adaptive-performance-notice"
            role="status"
            className="border border-amber-800/60 bg-amber-950/35 rounded-lg px-3 py-1.5 text-xs flex items-center justify-between gap-2 text-amber-200"
          >
            <span className="truncate">{adaptiveNotice}</span>
            {onDismissAdaptiveNotice && (
              <button
                type="button"
                onClick={onDismissAdaptiveNotice}
                className="text-amber-300 hover:text-amber-100 text-[11px] font-medium shrink-0"
              >
                Dismiss
              </button>
            )}
          </div>
        )}

        {/* Inline Feedback Status */}
        {statusMsg && (
          <div
            role="status"
            className={`border rounded-lg px-3 py-1.5 text-xs flex items-center gap-2 ${
              statusIsError
                ? 'bg-red-950/40 border-red-900/70 text-red-200'
                : 'bg-[#09090b] border-zinc-800 text-zinc-300'
            }`}
          >
            {statusIsError ? (
              <AlertCircle className="w-3.5 h-3.5 text-[#dc2626] shrink-0" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
            )}
            <span className="truncate">{statusMsg}</span>
          </div>
        )}
      </div>
    </section>
  );
};
