import React, { useId, useRef } from 'react';
import { Camera, Copy, Eye, Plus, RotateCcw, Trash2 } from 'lucide-react';
import type {
  AspectMode,
  CameraControlSettings,
  CameraKeyframe,
  CameraStyleId,
  VideoTemplateConfig,
} from '../types/template';
import {
  CAMERA_STYLES,
  generateKeyframesFromStyle,
  getCameraCapabilities,
  resolveCameraSettings,
} from '../engine/cameraModes';

interface CameraModeSectionProps {
  config: VideoTemplateConfig;
  aspectMode: AspectMode;
  cameraControl: CameraControlSettings;
  showCameraPath: boolean;
  selectedKeyframeId: string | null;
  getCurrentTime?: () => number;
  onToggleShowCameraPath: (show: boolean) => void;
  onSelectKeyframeId: (id: string | null) => void;
  onJumpToTime?: (timeSec: number) => void;
  onPatchConfig: (patch: Partial<VideoTemplateConfig>) => void;
}

export const CameraModeSection: React.FC<CameraModeSectionProps> = ({
  config,
  aspectMode,
  cameraControl,
  showCameraPath,
  selectedKeyframeId,
  getCurrentTime,
  onToggleShowCameraPath,
  onSelectKeyframeId,
  onJumpToTime,
  onPatchConfig,
}) => {
  const camCfg = resolveCameraSettings(config);
  const caps = getCameraCapabilities(camCfg.style, aspectMode, cameraControl.mode);

  const lastAutoStyleRef = useRef<CameraStyleId>(
    camCfg.style === 'manualKeyframes' ? 'smoothPan' : camCfg.style
  );
  if (camCfg.style !== 'manualKeyframes') {
    lastAutoStyleRef.current = camCfg.style;
  }

  const styleId = useId();
  const speedId = useId();
  const easeId = useId();
  const slowdownId = useId();
  const top3HoldId = useId();
  const top1HoldId = useId();
  const heightId = useId();
  const tiltId = useId();
  const fovId = useId();
  const distId = useId();
  const shakeId = useId();
  const blurId = useId();
  const pathToggleId = useId();

  const sharedDisabled = Boolean(caps.sharedControlsDisabledReason);
  const sharedTitle = caps.sharedControlsDisabledReason ?? undefined;

  const addKeyframeAtCurrent = () => {
    const existing = camCfg.keyframes;
    const tNow = getCurrentTime ? Math.round(getCurrentTime() * 10) / 10 : undefined;
    const nextTime =
      typeof tNow === 'number' && !existing.some((k) => Math.abs(k.time - tNow) < 0.15)
        ? tNow
        : existing.length > 0
          ? Math.round((existing[existing.length - 1].time + 3.0) * 10) / 10
          : 0;
    const aspect = aspectMode === '16:9' ? 16 / 9 : 9 / 16;
    const seeded = generateKeyframesFromStyle(config, lastAutoStyleRef.current, aspect);
    const closestSeed =
      seeded.reduce(
        (best, cur) =>
          Math.abs(cur.time - nextTime) < Math.abs(best.time - nextTime) ? cur : best,
        seeded[0]
      ) ?? null;

    const kf: CameraKeyframe = {
      id: `kf_${Date.now()}_${existing.length}`,
      time: nextTime,
      pos: closestSeed ? [...closestSeed.pos] : [12 - existing.length * 6, 9, 28],
      look: closestSeed ? [...closestSeed.look] : [10 - existing.length * 6, 5, 0],
      fov: closestSeed?.fov ?? camCfg.baseFov,
      ease: 'smooth',
    };
    const nextList = [...existing, kf].sort((a, b) => a.time - b.time);
    onPatchConfig({ cameraKeyframes: nextList });
    onSelectKeyframeId(kf.id);
    onJumpToTime?.(kf.time);
  };

  const handleCopyFromCurrentStyle = () => {
    const aspect = aspectMode === '16:9' ? 16 / 9 : 9 / 16;
    const source = lastAutoStyleRef.current === 'manualKeyframes' ? 'smoothPan' : lastAutoStyleRef.current;
    const copied = generateKeyframesFromStyle(config, source, aspect);
    onPatchConfig({
      cameraStyle: 'manualKeyframes',
      cameraKeyframes: copied,
    });
    if (copied.length > 0) {
      onSelectKeyframeId(copied[0].id);
    }
  };

  const updateKeyframe = (id: string, patch: Partial<CameraKeyframe>) => {
    const next = camCfg.keyframes
      .map((k) => (k.id === id ? { ...k, ...patch } : k))
      .sort((a, b) => a.time - b.time);
    onPatchConfig({ cameraKeyframes: next });
  };

  const removeKeyframe = (id: string) => {
    const filtered = camCfg.keyframes.filter((k) => k.id !== id);
    onPatchConfig({ cameraKeyframes: filtered });
    if (selectedKeyframeId === id) {
      onSelectKeyframeId(filtered[0]?.id ?? null);
    }
  };

  const handleResetStyle = () => {
    onPatchConfig({
      cameraMovementSpeed: 1.0,
      cameraEaseAmount: 65,
      cameraSlowdown: 65,
      cameraHoldSec: 0.4,
      cameraTop3HoldSec: 1.5,
      cameraHoldTop1Sec: 2.0,
      cameraHeightOffset: 0,
      cameraTiltOffset: 0,
      cameraFov: undefined,
      cameraDistanceScale: 1.0,
      cameraShakeEnabled: false,
      motionBlurEnabled: false,
    });
  };

  const dollyDisabledInPortrait = Boolean(caps.styleDisabledReason.dollyZoom);

  return (
    <div
      className="border-t border-zinc-800 pt-3 flex flex-col gap-3"
      data-testid="camera-mode-section"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-zinc-200 font-semibold">
          <Camera className="w-3.5 h-3.5 text-[#dc2626]" />
          <span>Camera Style</span>
        </div>
        <button
          type="button"
          data-testid="reset-camera-style-btn"
          onClick={handleResetStyle}
          title="Reset all style sliders, offsets, and toggles back to defaults"
          className="text-[10px] text-zinc-300 hover:text-white px-2 py-0.5 rounded border border-zinc-800 bg-[#09090b] flex items-center gap-1"
        >
          <RotateCcw className="w-2.5 h-2.5" />
          <span>Reset style</span>
        </button>
      </div>

      <div>
        <label htmlFor={styleId} className="text-zinc-400 font-medium block mb-1.5">
          Movement Style
        </label>
        <select
          id={styleId}
          data-testid="camera-style-select"
          value={camCfg.style}
          onChange={(e) => {
            const chosen = e.target.value as CameraStyleId;
            if (caps.styleDisabledReason[chosen]) return;
            onPatchConfig({ cameraStyle: chosen });
          }}
          className="w-full bg-[#09090b] border border-zinc-800 rounded-lg px-2.5 py-2 text-zinc-100 focus:outline-none focus:border-zinc-500"
        >
          {CAMERA_STYLES.map((s) => {
            const disabledReason = caps.styleDisabledReason[s.id];
            return (
              <option
                key={s.id}
                value={s.id}
                disabled={Boolean(disabledReason)}
                title={disabledReason ?? s.subtitle}
              >
                {s.label}
                {disabledReason ? ' (Unavailable in 9:16)' : ''}
              </option>
            );
          })}
        </select>
        <p className="text-[10px] text-zinc-400 mt-1">
          {CAMERA_STYLES.find((s) => s.id === camCfg.style)?.subtitle}
        </p>
        {dollyDisabledInPortrait && (
          <p
            className="text-[10px] text-amber-300/90 mt-1 bg-amber-950/30 border border-amber-900/50 rounded px-2 py-1"
            title={caps.styleDisabledReason.dollyZoom}
          >
            {caps.styleDisabledReason.dollyZoom}
          </p>
        )}
      </div>

      {/* Shared Motion & Framing Sliders */}
      <div
        className={`bg-[#09090b] border border-zinc-800 rounded-lg p-2.5 flex flex-col gap-2.5 ${
          sharedDisabled ? 'opacity-55' : ''
        }`}
        title={sharedTitle}
      >
        {sharedDisabled && (
          <p className="text-[10px] text-amber-300 border-b border-zinc-800 pb-1.5">
            {caps.sharedControlsDisabledReason}
          </p>
        )}

        <div>
          <div className="flex items-center justify-between text-[11px] mb-0.5">
            <label htmlFor={speedId} className="text-zinc-300 font-medium">
              Speed
            </label>
            <span className="text-zinc-200 font-semibold tabular-nums">
              {camCfg.movementSpeed.toFixed(1)}x
            </span>
          </div>
          <input
            id={speedId}
            data-testid="camera-speed-slider"
            type="range"
            min={0.4}
            max={2.0}
            step={0.1}
            disabled={sharedDisabled}
            title={sharedTitle}
            value={camCfg.movementSpeed}
            onChange={(e) => onPatchConfig({ cameraMovementSpeed: parseFloat(e.target.value) })}
            className="w-full accent-[#dc2626] cursor-pointer disabled:cursor-not-allowed"
          />
        </div>

        <div>
          <div className="flex items-center justify-between text-[11px] mb-0.5">
            <label htmlFor={easeId} className="text-zinc-300 font-medium">
              Ease Amount
            </label>
            <span className="text-zinc-200 font-semibold tabular-nums">
              {camCfg.easeAmount}%
            </span>
          </div>
          <input
            id={easeId}
            data-testid="camera-ease-slider"
            type="range"
            min={0}
            max={100}
            step={5}
            disabled={sharedDisabled}
            title={sharedTitle}
            value={camCfg.easeAmount}
            onChange={(e) => onPatchConfig({ cameraEaseAmount: Number(e.target.value) })}
            className="w-full accent-[#dc2626] cursor-pointer disabled:cursor-not-allowed"
          />
        </div>

        <div>
          <div className="flex items-center justify-between text-[11px] mb-0.5">
            <label htmlFor={slowdownId} className="text-zinc-300 font-medium">
              Slowdown per Pillar
            </label>
            <span className="text-zinc-200 font-semibold tabular-nums">
              {camCfg.slowdown}% ({100 - camCfg.slowdown}% min)
            </span>
          </div>
          <input
            id={slowdownId}
            data-testid="camera-slowdown-slider"
            type="range"
            min={0}
            max={85}
            step={5}
            disabled={sharedDisabled}
            title={sharedTitle}
            value={camCfg.slowdown}
            onChange={(e) => onPatchConfig({ cameraSlowdown: Number(e.target.value) })}
            className="w-full accent-[#dc2626] cursor-pointer disabled:cursor-not-allowed"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <div className="flex items-center justify-between text-[11px] mb-0.5">
              <label htmlFor={top3HoldId} className="text-zinc-300 font-medium">
                Hold Top 3
              </label>
              <span className="text-zinc-200 font-semibold tabular-nums">
                {camCfg.holdTop3.toFixed(1)}s
              </span>
            </div>
            <input
              id={top3HoldId}
              data-testid="camera-top3-hold-slider"
              type="range"
              min={0}
              max={5.0}
              step={0.1}
              disabled={sharedDisabled}
              title={sharedTitle}
              value={camCfg.holdTop3}
              onChange={(e) => onPatchConfig({ cameraTop3HoldSec: parseFloat(e.target.value) })}
              className="w-full accent-[#dc2626] cursor-pointer disabled:cursor-not-allowed"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-[11px] mb-0.5">
              <label htmlFor={top1HoldId} className="text-zinc-300 font-medium">
                Hold on #1
              </label>
              <span className="text-zinc-200 font-semibold tabular-nums">
                {camCfg.holdTop1.toFixed(1)}s
              </span>
            </div>
            <input
              id={top1HoldId}
              data-testid="camera-top1-hold-slider"
              type="range"
              min={0}
              max={6.0}
              step={0.1}
              disabled={sharedDisabled}
              title={sharedTitle}
              value={camCfg.holdTop1}
              onChange={(e) => onPatchConfig({ cameraHoldTop1Sec: parseFloat(e.target.value) })}
              className="w-full accent-[#dc2626] cursor-pointer disabled:cursor-not-allowed"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <div className="flex items-center justify-between text-[11px] mb-0.5">
              <label htmlFor={heightId} className="text-zinc-300 font-medium">
                Height Offset
              </label>
              <span className="text-zinc-200 font-semibold tabular-nums">
                {camCfg.heightOffset > 0 ? '+' : ''}
                {camCfg.heightOffset.toFixed(1)}m
              </span>
            </div>
            <input
              id={heightId}
              data-testid="camera-height-offset-slider"
              type="range"
              min={-8}
              max={15}
              step={0.5}
              disabled={sharedDisabled}
              title={sharedTitle}
              value={camCfg.heightOffset}
              onChange={(e) => onPatchConfig({ cameraHeightOffset: parseFloat(e.target.value) })}
              className="w-full accent-[#dc2626] cursor-pointer disabled:cursor-not-allowed"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-[11px] mb-0.5">
              <label htmlFor={tiltId} className="text-zinc-300 font-medium">
                Tilt Offset
              </label>
              <span className="text-zinc-200 font-semibold tabular-nums">
                {camCfg.tiltOffsetDeg > 0 ? '+' : ''}
                {Math.round(camCfg.tiltOffsetDeg)}°
              </span>
            </div>
            <input
              id={tiltId}
              data-testid="camera-tilt-offset-slider"
              type="range"
              min={-20}
              max={25}
              step={1}
              disabled={sharedDisabled}
              title={sharedTitle}
              value={camCfg.tiltOffsetDeg}
              onChange={(e) => onPatchConfig({ cameraTiltOffset: Number(e.target.value) })}
              className="w-full accent-[#dc2626] cursor-pointer disabled:cursor-not-allowed"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <div className="flex items-center justify-between text-[11px] mb-0.5">
              <label htmlFor={fovId} className="text-zinc-300 font-medium">
                FOV
              </label>
              <span className="text-zinc-200 font-semibold tabular-nums" data-testid="camera-fov-val">
                {camCfg.baseFov}°
              </span>
            </div>
            <input
              id={fovId}
              data-testid="camera-fov-slider"
              type="range"
              min={24}
              max={75}
              step={1}
              disabled={sharedDisabled}
              title={sharedTitle}
              value={camCfg.baseFov}
              onChange={(e) => onPatchConfig({ cameraFov: Number(e.target.value) })}
              className="w-full accent-[#dc2626] cursor-pointer disabled:cursor-not-allowed"
            />
          </div>

          <div>
            <div className="flex items-center justify-between text-[11px] mb-0.5">
              <label htmlFor={distId} className="text-zinc-300 font-medium">
                Distance
              </label>
              <span className="text-zinc-200 font-semibold tabular-nums">
                {camCfg.distanceScale.toFixed(2)}x
              </span>
            </div>
            <input
              id={distId}
              data-testid="camera-distance-slider"
              type="range"
              min={0.65}
              max={1.8}
              step={0.05}
              disabled={sharedDisabled}
              title={sharedTitle}
              value={camCfg.distanceScale}
              onChange={(e) => onPatchConfig({ cameraDistanceScale: parseFloat(e.target.value) })}
              className="w-full accent-[#dc2626] cursor-pointer disabled:cursor-not-allowed"
            />
          </div>
        </div>
      </div>

      {/* Effect & Debug Overlays */}
      <div className="flex flex-col gap-2 text-[11px]">
        <div
          className="flex items-center justify-between gap-2"
          title="Applies deterministic camera velocity motion blur during MP4 export only"
        >
          <label htmlFor={blurId} className="text-zinc-300 cursor-pointer">
            Motion Blur <span className="text-zinc-500">(export only)</span>
          </label>
          <input
            id={blurId}
            data-testid="camera-motion-blur-toggle"
            type="checkbox"
            checked={camCfg.motionBlurEnabled}
            onChange={(e) => onPatchConfig({ motionBlurEnabled: e.target.checked })}
            className="w-3.5 h-3.5 accent-[#dc2626] cursor-pointer"
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <label htmlFor={shakeId} className="text-zinc-300 cursor-pointer">
            Camera Shake <span className="text-zinc-500">(3D only)</span>
          </label>
          <input
            id={shakeId}
            data-testid="camera-shake-toggle"
            type="checkbox"
            checked={camCfg.shakeEnabled}
            onChange={(e) => onPatchConfig({ cameraShakeEnabled: e.target.checked })}
            className="w-3.5 h-3.5 accent-[#dc2626] cursor-pointer"
          />
        </div>

        <div
          className="flex items-center justify-between gap-2 border-t border-zinc-800/80 pt-2"
          title="Preview-only overlay showing 3D path curve and live speed graph"
        >
          <label htmlFor={pathToggleId} className="text-zinc-300 cursor-pointer flex items-center gap-1.5">
            <Eye className="w-3 h-3 text-sky-400" />
            <span>Show camera path</span>
          </label>
          <input
            id={pathToggleId}
            data-testid="show-camera-path-toggle"
            type="checkbox"
            checked={showCameraPath}
            onChange={(e) => onToggleShowCameraPath(e.target.checked)}
            className="w-3.5 h-3.5 accent-[#dc2626] cursor-pointer"
          />
        </div>
      </div>

      {/* Manual Keyframes Editor */}
      {camCfg.style === 'manualKeyframes' && (
        <div
          className="bg-[#09090b] border border-zinc-800 rounded-lg p-2.5 flex flex-col gap-2"
          data-testid="manual-keyframes-panel"
        >
          <div className="flex items-center justify-between gap-1.5 flex-wrap">
            <span className="text-[11px] font-semibold text-zinc-200">
              Keyframes ({camCfg.keyframes.length})
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="copy-style-keyframes-btn"
                onClick={handleCopyFromCurrentStyle}
                title="Generate editable keyframes along the previous camera style path"
                className="px-2 py-1 rounded bg-[#18181c] hover:bg-zinc-800 border border-zinc-700 text-zinc-200 text-[10px] font-medium flex items-center gap-1"
              >
                <Copy className="w-3 h-3" />
                <span>Copy from current style</span>
              </button>
              <button
                type="button"
                data-testid="add-camera-keyframe-btn"
                onClick={addKeyframeAtCurrent}
                className="px-2 py-1 rounded bg-[#dc2626] hover:bg-red-500 text-white text-[10px] font-semibold flex items-center gap-1"
              >
                <Plus className="w-3 h-3" />
                <span>Add Key</span>
              </button>
            </div>
          </div>

          <p className="text-[10px] text-zinc-400">
            Select a keyframe and drag the 3D handles on the preview canvas to reposition camera & look target.
          </p>

          {camCfg.keyframes.length < 2 && (
            <p className="text-[10px] text-amber-300">
              Add at least 2 keyframes or click &ldquo;Copy from current style&rdquo;.
            </p>
          )}

          <div className="flex flex-col gap-1.5 max-h-60 overflow-y-auto">
            {camCfg.keyframes.map((kf, ki) => {
              const isSelected = kf.id === (selectedKeyframeId ?? camCfg.keyframes[0]?.id);
              return (
                <div
                  key={kf.id}
                  onClick={() => {
                    onSelectKeyframeId(kf.id);
                    onJumpToTime?.(kf.time);
                  }}
                  className={`border rounded p-2 flex flex-col gap-1.5 cursor-pointer transition-colors ${
                    isSelected
                      ? 'border-[#dc2626] bg-[#181214]'
                      : 'border-zinc-800 bg-[#121215] hover:border-zinc-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[10px] font-semibold text-zinc-200">
                      KF #{ki + 1}
                    </span>
                    <div className="flex items-center gap-1">
                      <label className="text-[10px] text-zinc-400" onClick={(e) => e.stopPropagation()}>
                        t:
                        <input
                          type="number"
                          step={0.5}
                          min={0}
                          value={kf.time}
                          onChange={(e) =>
                            updateKeyframe(kf.id, {
                              time: Math.max(0, parseFloat(e.target.value) || 0),
                            })
                          }
                          className="ml-1 w-11 bg-[#09090b] border border-zinc-700 rounded px-1 py-0.5 text-zinc-100 tabular-nums text-[10px]"
                        />
                      </label>
                      <label className="text-[10px] text-zinc-400" onClick={(e) => e.stopPropagation()}>
                        FOV:
                        <input
                          type="number"
                          min={24}
                          max={75}
                          value={kf.fov ?? camCfg.baseFov}
                          onChange={(e) =>
                            updateKeyframe(kf.id, {
                              fov: Number(e.target.value) || camCfg.baseFov,
                            })
                          }
                          className="ml-1 w-10 bg-[#09090b] border border-zinc-700 rounded px-1 py-0.5 text-zinc-100 tabular-nums text-[10px]"
                        />
                      </label>
                      <select
                        aria-label={`Keyframe ${ki + 1} ease`}
                        value={kf.ease ?? 'smooth'}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) =>
                          updateKeyframe(kf.id, {
                            ease: e.target.value as CameraKeyframe['ease'],
                          })
                        }
                        className="bg-[#09090b] border border-zinc-700 rounded px-1 py-0.5 text-zinc-100 text-[10px]"
                      >
                        <option value="smooth">Smooth</option>
                        <option value="linear">Linear</option>
                        <option value="easeIn">Ease In</option>
                        <option value="easeOut">Ease Out</option>
                      </select>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeKeyframe(kf.id);
                        }}
                        aria-label={`Remove keyframe ${ki + 1}`}
                        className="text-zinc-500 hover:text-red-400 p-0.5"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-1" onClick={(e) => e.stopPropagation()}>
                    {(['Pos X', 'Pos Y', 'Pos Z'] as const).map((label, ai) => (
                      <label key={label} className="text-[9px] text-zinc-400 flex items-center gap-0.5">
                        <span className="shrink-0">{label.slice(-1)}:</span>
                        <input
                          type="number"
                          step={0.5}
                          value={Math.round(kf.pos[ai] * 10) / 10}
                          onChange={(e) => {
                            const nextPos: [number, number, number] = [...kf.pos];
                            nextPos[ai] = parseFloat(e.target.value) || 0;
                            updateKeyframe(kf.id, { pos: nextPos });
                          }}
                          className="w-full bg-[#09090b] border border-zinc-700 rounded px-1 py-0.5 text-zinc-100 tabular-nums text-[10px]"
                        />
                      </label>
                    ))}
                  </div>
                  <div className="grid grid-cols-3 gap-1" onClick={(e) => e.stopPropagation()}>
                    {(['Look X', 'Look Y', 'Look Z'] as const).map((label, ai) => (
                      <label key={label} className="text-[9px] text-zinc-500 flex items-center gap-0.5">
                        <span className="shrink-0">L{label.slice(-1)}:</span>
                        <input
                          type="number"
                          step={0.5}
                          value={Math.round(kf.look[ai] * 10) / 10}
                          onChange={(e) => {
                            const nextLook: [number, number, number] = [...kf.look];
                            nextLook[ai] = parseFloat(e.target.value) || 0;
                            updateKeyframe(kf.id, { look: nextLook });
                          }}
                          className="w-full bg-[#09090b] border border-zinc-700 rounded px-1 py-0.5 text-zinc-200 tabular-nums text-[10px]"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
