import React, { useId } from 'react';
import { Play } from 'lucide-react';
import type {
  PillarEntranceApplyTo,
  PillarEntranceEasing,
  PillarEntranceMode,
  PillarEntranceSlideDir,
  VideoTemplateConfig,
} from '../types/template';
import {
  PILLAR_ENTRANCE_MODES,
  PILLAR_ENTRANCE_MODE_MAP,
  resolvePillarEntranceSettings,
} from '../engine/pillarEntrance';

interface PillarEntranceSectionProps {
  config: VideoTemplateConfig;
  onPatchConfig: (patch: Partial<VideoTemplateConfig>) => void;
}

const APPLY_TO_OPTIONS: Array<{ id: PillarEntranceApplyTo; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'top5', label: 'Top 5' },
  { id: 'range', label: 'Rank range' },
];

const EASING_OPTIONS: Array<{ id: PillarEntranceEasing; label: string }> = [
  { id: 'easeOut', label: 'Ease Out' },
  { id: 'easeOutBack', label: 'Ease Out Back' },
  { id: 'spring', label: 'Spring' },
  { id: 'linear', label: 'Linear' },
];

const SLIDE_DIR_OPTIONS: Array<{ id: PillarEntranceSlideDir; label: string }> = [
  { id: 'left', label: 'Left' },
  { id: 'right', label: 'Right' },
  { id: 'back', label: 'Back' },
];

export const PillarEntranceSection: React.FC<PillarEntranceSectionProps> = ({
  config,
  onPatchConfig,
}) => {
  const modeId = useId();
  const durId = useId();
  const easingId = useId();
  const leadId = useId();
  const staggerId = useId();
  const startHId = useId();
  const shakeId = useId();
  const shakeAmtId = useId();
  const rankMinId = useId();
  const rankMaxId = useId();

  const settings = resolvePillarEntranceSettings(config);
  const modeDef = PILLAR_ENTRANCE_MODE_MAP[settings.mode];
  const totalItems = Math.max(2, config.items.length);

  const handleModeChange = (nextMode: PillarEntranceMode) => {
    const nextDef = PILLAR_ENTRANCE_MODE_MAP[nextMode];
    onPatchConfig({
      pillarEntranceMode: nextMode,
      pillarEntranceDuration: nextDef.defaultDuration,
      pillarEntranceEasing: nextDef.defaultEasing,
    });
  };

  return (
    <div
      className="border-t border-zinc-800 pt-3 flex flex-col gap-3"
      data-testid="pillar-entrance-section"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-zinc-200 font-semibold text-[11px]">
          <Play className="w-3.5 h-3.5 text-amber-400" />
          <span>Pillar Entrance</span>
        </div>
        <span className="text-[10px] font-medium text-amber-300/90 bg-amber-950/50 border border-amber-800/50 px-1.5 py-0.5 rounded">
          {modeDef.isDefault ? 'Default' : `${settings.duration.toFixed(2)}s`}
        </span>
      </div>

      {/* Mode dropdown */}
      <div>
        <label htmlFor={modeId} className="text-zinc-400 font-medium block mb-1">
          Entrance Animation
        </label>
        <select
          id={modeId}
          data-testid="pillar-entrance-mode-select"
          value={settings.mode}
          onChange={(e) => handleModeChange(e.target.value as PillarEntranceMode)}
          className="w-full bg-[#09090b] border border-zinc-800 rounded-lg px-2.5 py-1.5 text-zinc-100 text-xs focus:outline-none focus:border-zinc-500"
        >
          {PILLAR_ENTRANCE_MODES.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
              {m.isDefault ? ' (Default)' : ''}
            </option>
          ))}
        </select>
        <p className="text-[10px] text-zinc-500 mt-1 leading-snug">{modeDef.subtitle}</p>
      </div>

      {/* Apply To */}
      <div>
        <span className="text-zinc-400 font-medium block mb-1">Apply to</span>
        <div className="grid grid-cols-3 gap-1 bg-zinc-950 p-0.5 rounded-md border border-zinc-800/80 text-[10px]">
          {APPLY_TO_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              data-testid={`entrance-apply-${opt.id}`}
              onClick={() => onPatchConfig({ pillarEntranceApplyTo: opt.id })}
              className={`py-1 rounded font-medium transition-colors ${
                settings.applyTo === opt.id
                  ? 'bg-zinc-800 text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {settings.applyTo === 'range' && (
          <div className="grid grid-cols-2 gap-2 mt-2">
            <div>
              <label htmlFor={rankMinId} className="text-[10px] text-zinc-400 block mb-0.5">
                Min Rank
              </label>
              <input
                id={rankMinId}
                data-testid="entrance-rank-min"
                type="number"
                min={1}
                max={totalItems}
                value={settings.rankMin}
                onChange={(e) =>
                  onPatchConfig({
                    pillarEntranceRankMin: Math.max(1, parseInt(e.target.value, 10) || 1),
                  })
                }
                className="w-full bg-[#09090b] border border-zinc-800 rounded px-2 py-1 text-zinc-100 text-[11px] tabular-nums"
              />
            </div>
            <div>
              <label htmlFor={rankMaxId} className="text-[10px] text-zinc-400 block mb-0.5">
                Max Rank
              </label>
              <input
                id={rankMaxId}
                data-testid="entrance-rank-max"
                type="number"
                min={1}
                max={totalItems}
                value={settings.rankMax}
                onChange={(e) =>
                  onPatchConfig({
                    pillarEntranceRankMax: Math.max(1, parseInt(e.target.value, 10) || 10),
                  })
                }
                className="w-full bg-[#09090b] border border-zinc-800 rounded px-2 py-1 text-zinc-100 text-[11px] tabular-nums"
              />
            </div>
          </div>
        )}
      </div>

      {/* Mode-specific controls */}
      {settings.mode === 'growFromSetHeight' && (
        <div>
          <div className="flex justify-between text-[11px] mb-1">
            <label htmlFor={startHId} className="text-zinc-400 font-medium">
              Start height
            </label>
            <span className="text-zinc-200 tabular-nums">{settings.startHeightPct}%</span>
          </div>
          <input
            id={startHId}
            data-testid="entrance-start-height-slider"
            type="range"
            min={10}
            max={90}
            step={5}
            value={settings.startHeightPct}
            onChange={(e) =>
              onPatchConfig({ pillarEntranceStartHeightPct: parseFloat(e.target.value) })
            }
            className="w-full accent-amber-400"
          />
        </div>
      )}

      {settings.mode === 'slideIn' && (
        <div>
          <span className="text-zinc-400 font-medium block mb-1">Slide direction</span>
          <div className="grid grid-cols-3 gap-1 bg-zinc-950 p-0.5 rounded-md border border-zinc-800/80 text-[10px]">
            {SLIDE_DIR_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                data-testid={`entrance-slide-${opt.id}`}
                onClick={() => onPatchConfig({ pillarEntranceSlideDir: opt.id })}
                className={`py-1 rounded font-medium transition-colors ${
                  settings.slideDir === opt.id
                    ? 'bg-zinc-800 text-zinc-100'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {settings.mode === 'dropFromAbove' && (
        <div className="rounded-lg border border-zinc-800/80 bg-[#09090b] p-2 flex flex-col gap-2">
          <label
            htmlFor={shakeId}
            className="flex items-center justify-between cursor-pointer text-[11px] text-zinc-300"
          >
            <span>Impact micro camera shake</span>
            <input
              id={shakeId}
              data-testid="entrance-shake-toggle"
              type="checkbox"
              checked={settings.shakeEnabled}
              onChange={(e) => onPatchConfig({ pillarEntranceShakeEnabled: e.target.checked })}
              className="accent-amber-400"
            />
          </label>
          {settings.shakeEnabled && (
            <div>
              <div className="flex justify-between text-[10px] mb-1">
                <label htmlFor={shakeAmtId} className="text-zinc-400">
                  Shake amount
                </label>
                <span className="text-zinc-200 tabular-nums">
                  {settings.shakeAmountDeg.toFixed(2)}°
                </span>
              </div>
              <input
                id={shakeAmtId}
                data-testid="entrance-shake-amount"
                type="range"
                min={0}
                max={0.4}
                step={0.02}
                value={settings.shakeAmountDeg}
                onChange={(e) =>
                  onPatchConfig({ pillarEntranceShakeAmount: parseFloat(e.target.value) })
                }
                className="w-full accent-amber-400"
              />
            </div>
          )}
        </div>
      )}

      {/* Duration & Easing */}
      {settings.mode !== 'preRendered' && (
        <div className="flex flex-col gap-2.5">
          <div>
            <div className="flex justify-between text-[11px] mb-1">
              <label htmlFor={durId} className="text-zinc-400 font-medium">
                Duration
              </label>
              <span className="text-zinc-200 tabular-nums">{settings.duration.toFixed(2)} s</span>
            </div>
            <input
              id={durId}
              data-testid="entrance-duration-slider"
              type="range"
              min={0.4}
              max={3.0}
              step={0.05}
              value={settings.duration}
              onChange={(e) =>
                onPatchConfig({ pillarEntranceDuration: parseFloat(e.target.value) })
              }
              className="w-full accent-amber-400"
            />
          </div>

          <div>
            <label htmlFor={easingId} className="text-zinc-400 font-medium block mb-1">
              Easing
            </label>
            <select
              id={easingId}
              data-testid="entrance-easing-select"
              value={settings.easing}
              onChange={(e) =>
                onPatchConfig({ pillarEntranceEasing: e.target.value as PillarEntranceEasing })
              }
              className="w-full bg-[#09090b] border border-zinc-800 rounded-lg px-2.5 py-1.5 text-zinc-100 text-xs focus:outline-none focus:border-zinc-500"
            >
              {EASING_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      {/* Trigger Timing & Group Stagger */}
      <div className="flex flex-col gap-2.5">
        <div>
          <div className="flex justify-between text-[11px] mb-1">
            <label htmlFor={leadId} className="text-zinc-400 font-medium">
              Trigger before camera
            </label>
            <span className="text-zinc-200 tabular-nums">
              {settings.triggerLeadSec.toFixed(1)} s
            </span>
          </div>
          <input
            id={leadId}
            data-testid="entrance-lead-slider"
            type="range"
            min={0}
            max={4.0}
            step={0.1}
            value={settings.triggerLeadSec}
            onChange={(e) =>
              onPatchConfig({ pillarEntranceTriggerLeadSec: parseFloat(e.target.value) })
            }
            className="w-full accent-amber-400"
          />
        </div>

        <div>
          <div className="flex justify-between text-[11px] mb-1">
            <label htmlFor={staggerId} className="text-zinc-400 font-medium">
              Group stagger
            </label>
            <span className="text-zinc-200 tabular-nums">
              {settings.staggerSec.toFixed(2)} s
            </span>
          </div>
          <input
            id={staggerId}
            data-testid="entrance-stagger-slider"
            type="range"
            min={0}
            max={0.8}
            step={0.05}
            value={settings.staggerSec}
            onChange={(e) =>
              onPatchConfig({ pillarEntranceStaggerSec: parseFloat(e.target.value) })
            }
            className="w-full accent-amber-400"
          />
        </div>
      </div>
    </div>
  );
};
