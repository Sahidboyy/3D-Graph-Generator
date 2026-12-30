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
  PILLAR_ENTRANCE_EASINGS,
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
  const easingId = useId();
  const durId = useId();
  const leadId = useId();
  const staggerId = useId();
  const rankMinId = useId();
  const rankMaxId = useId();
  const startHeightId = useId();
  const shakeAmtId = useId();

  const settings = resolvePillarEntranceSettings(config);
  const modeDef = PILLAR_ENTRANCE_MODE_MAP[settings.mode] ?? PILLAR_ENTRANCE_MODES[0];
  const modeStr = settings.mode as string;
  const totalItems = Math.max(2, config.items.length);
  const premiumModes = PILLAR_ENTRANCE_MODES.filter((m) => m.group === 'premium');
  const classicModes = PILLAR_ENTRANCE_MODES.filter((m) => m.group === 'classic');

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
        <span className="text-[10px] font-medium text-amber-300/90 bg-amber-950/50 border border-amber-800/50 px-1.5 py-0.5 rounded tabular-nums">
          {settings.duration.toFixed(2)}s
        </span>
      </div>

      {/* Mode Dropdown */}
      <div className="flex flex-col gap-1">
        <label htmlFor={modeId} className="text-zinc-400 font-medium text-[11px]">
          Entrance Mode
        </label>
        <select
          id={modeId}
          data-testid="entrance-mode-select"
          value={settings.mode}
          onChange={(e) => {
            const nextMode = e.target.value as PillarEntranceMode;
            const nextDef = PILLAR_ENTRANCE_MODE_MAP[nextMode];
            (onPatchConfig as (patch: Record<string, unknown>) => void)({
              pillarEntranceMode: nextMode,
              pillarEntranceBounceEnabled: nextDef?.hasBounce ? true : false,
              ...(nextDef && config.pillarEntranceDuration === undefined
                ? { pillarEntranceDuration: nextDef.defaultDuration }
                : {}),
            });
          }}
          className="w-full bg-[#09090b] border border-zinc-800 rounded-lg px-2.5 py-2 text-zinc-100 text-xs focus:outline-none focus:border-zinc-500"
        >
          <optgroup label="Premium">
            {premiumModes.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </optgroup>
          <optgroup label="Classic">
            {classicModes.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </optgroup>
        </select>
        <p className="text-[10px] text-zinc-500 leading-snug">{modeDef.subtitle}</p>
      </div>

      {/* Optional Ground Impact Dust (Premium modes, default off) */}
      {modeDef.group === 'premium' && (
        <div className="bg-[#09090b] border border-zinc-800/80 rounded-lg px-2.5 py-2 flex items-center justify-between gap-2 text-[11px]">
          <label htmlFor="entrance-dust-toggle" className="text-zinc-300 cursor-pointer">
            Ground Impact Dust
          </label>
          <input
            id="entrance-dust-toggle"
            data-testid="entrance-dust-toggle"
            type="checkbox"
            checked={settings.impactDustEnabled}
            onChange={(e) =>
              (onPatchConfig as (patch: Record<string, unknown>) => void)({
                pillarEntranceImpactDustEnabled: e.target.checked,
              })
            }
            className="w-3.5 h-3.5 accent-amber-400 cursor-pointer"
          />
        </div>
      )}

      {/* Optional Bounce (Classic bounce/spring modes only, default on) */}
      {modeDef.hasBounce && (
        <div className="bg-[#09090b] border border-zinc-800/80 rounded-lg px-2.5 py-2 flex items-center justify-between gap-2 text-[11px]">
          <label htmlFor="entrance-bounce-toggle" className="text-zinc-300 cursor-pointer">
            Bounce
          </label>
          <input
            id="entrance-bounce-toggle"
            data-testid="entrance-bounce-toggle"
            type="checkbox"
            checked={settings.bounceEnabled}
            onChange={(e) =>
              (onPatchConfig as (patch: Record<string, unknown>) => void)({
                pillarEntranceBounceEnabled: e.target.checked,
              })
            }
            className="w-3.5 h-3.5 accent-amber-400 cursor-pointer"
          />
        </div>
      )}

      {/* Start height (Classic: Grow from Set Height) */}
      {modeStr === 'growFromSetHeight' && (
        <div className="bg-[#09090b] border border-zinc-800/80 rounded-lg p-2.5 flex flex-col gap-2">
          <div className="flex items-center justify-between text-[11px]">
            <label htmlFor={startHeightId} className="text-zinc-300 font-medium">
              Start height
            </label>
            <button
              type="button"
              onClick={() =>
                onPatchConfig({
                  pillarEntranceStartHeightPct:
                    settings.startHeightPct === undefined ? 40 : undefined,
                })
              }
              className={`px-1.5 py-0.5 rounded text-[10px] font-medium border ${
                settings.startHeightPct === undefined
                  ? 'bg-amber-950/60 border-amber-700/60 text-amber-300'
                  : 'bg-zinc-900 border-zinc-700 text-zinc-400'
              }`}
            >
              {settings.startHeightPct === undefined
                ? 'Auto'
                : `${Math.round(settings.startHeightPct)}%`}
            </button>
          </div>
          {settings.startHeightPct !== undefined && (
            <input
              id={startHeightId}
              data-testid="entrance-start-height-slider"
              type="range"
              min={0}
              max={90}
              step={1}
              value={settings.startHeightPct}
              onChange={(e) =>
                onPatchConfig({ pillarEntranceStartHeightPct: parseFloat(e.target.value) })
              }
              className="w-full accent-amber-400"
            />
          )}
        </div>
      )}

      {/* Slide direction (Classic: Slide In) */}
      {modeStr === 'slideIn' && (
        <div>
          <span className="text-zinc-400 font-medium block mb-1">Slide direction</span>
          <div className="grid grid-cols-3 gap-1 bg-zinc-950 p-0.5 rounded-md border border-zinc-800/80 text-[10px]">
            {SLIDE_DIR_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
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

      {/* Optional camera shake (Hydraulic Rise & Drop from Above, default off) */}
      {(modeStr === 'hydraulicRise' || modeStr === 'dropFromAbove') && (
        <div className="bg-[#09090b] border border-zinc-800/80 rounded-lg p-2.5 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <label htmlFor="entrance-shake-toggle" className="text-zinc-300 cursor-pointer">
              {modeStr === 'dropFromAbove'
                ? 'Micro camera shake on land'
                : 'Micro camera shake on settle'}
            </label>
            <input
              id="entrance-shake-toggle"
              data-testid="entrance-shake-toggle"
              type="checkbox"
              checked={settings.shakeEnabled}
              onChange={(e) =>
                onPatchConfig({ pillarEntranceShakeEnabled: e.target.checked })
              }
              className="w-3.5 h-3.5 accent-amber-400 cursor-pointer"
            />
          </div>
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
                data-testid="entrance-shake-slider"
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

      {/* Easing */}
      <div>
        <label htmlFor={easingId} className="text-zinc-400 font-medium block mb-1 text-[11px]">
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
          {PILLAR_ENTRANCE_EASINGS.map((opt) => (
            <option key={opt.id} value={opt.id}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      {modeStr !== 'growUntilCamera' && modeStr !== 'preRendered' && (
        <>
          {/* Duration */}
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
        </>
      )}
    </div>
  );
};
