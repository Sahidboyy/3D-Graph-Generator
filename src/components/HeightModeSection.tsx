import React, { useId, useMemo } from 'react';
import { AlertTriangle, BarChart3, ArrowRight } from 'lucide-react';
import type { ScaleCurve, VideoTemplateConfig } from '../types/template';
import {
  DEFAULT_FIXED_STEP_UNITS,
  DEFAULT_MAX_HEIGHT_CAP,
  DEFAULT_MULTIPLIER_FACTOR,
  DEFAULT_POWER_EXPONENT,
  HEIGHT_MODES,
  computeAllPillarHeightPlan,
  formatRatioCompact,
} from '../engine/heightModes';

interface HeightModeSectionProps {
  config: VideoTemplateConfig;
  onPatchConfig: (patch: Partial<VideoTemplateConfig>) => void;
  onOpenDataTab?: () => void;
}

export const HeightModeSection: React.FC<HeightModeSectionProps> = ({
  config,
  onPatchConfig,
  onOpenDataTab,
}) => {
  const modeSelectId = useId();
  const expId = useId();
  const stepId = useId();
  const multId = useId();
  const capId = useId();

  const plan = useMemo(() => computeAllPillarHeightPlan(config), [config]);
  const modeDef = HEIGHT_MODES.find((m) => m.id === plan.mode) ?? HEIGHT_MODES[1];
  const maxBarH = Math.max(0.01, ...plan.dims.map((d) => d.height));

  return (
    <div
      className="border-t border-zinc-800 pt-3 flex flex-col gap-3"
      data-testid="height-mode-section"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-zinc-200 font-semibold">
          <BarChart3 className="w-3.5 h-3.5 text-[#dc2626]" />
          <span>Pillar Height Mode</span>
        </div>
        <span
          data-testid="height-ratio-readout"
          className="text-[11px] text-zinc-400 tabular-nums"
          title="Ratio between tallest and smallest pillar heights"
        >
          Tallest / Smallest:{' '}
          <strong className="text-zinc-200 font-semibold">
            {formatRatioCompact(plan.heightRatio)}
          </strong>
        </span>
      </div>

      {/* Dropdown + Live Mini Height Preview Chart side by side */}
      <div className="grid grid-cols-[1fr_92px] gap-2.5 items-stretch">
        <div className="flex flex-col gap-1 min-w-0">
          <label htmlFor={modeSelectId} className="sr-only">
            Height Mode
          </label>
          <select
            id={modeSelectId}
            data-testid="height-mode-select"
            value={plan.mode}
            onChange={(e) => {
              const nextMode = e.target.value as ScaleCurve;
              onPatchConfig({
                scaleCurve: nextMode,
                ...(nextMode === 'realRatio' ? { showRealRatioLabels: true } : {}),
              });
            }}
            className="w-full bg-[#09090b] border border-zinc-800 rounded-lg px-2.5 py-2 text-zinc-100 text-xs focus:outline-none focus:border-zinc-500"
          >
            {HEIGHT_MODES.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
          <span className="text-[10px] text-zinc-400 leading-tight">{modeDef.description}</span>
        </div>

        {/* Live Bar Preview Chart */}
        <div
          data-testid="height-preview-chart"
          aria-label="Preview of resulting pillar heights"
          className="bg-[#09090b] border border-zinc-800 rounded-lg px-1.5 py-1.5 flex items-end gap-[2px] h-[54px] overflow-hidden"
        >
          {plan.dims.slice(0, 24).map((d, idx) => {
            const pct = Math.max(4, Math.round((d.height / maxBarH) * 100));
            const capped = plan.isCapped[idx];
            return (
              <div
                key={idx}
                className="flex-1 min-w-[2px] flex flex-col justify-end h-full"
                title={`#${idx + 1} ${config.items[idx]?.name ?? ''}: ${d.height.toFixed(1)}u${
                  capped ? ' (capped)' : ''
                }`}
              >
                <div
                  style={{ height: `${pct}%` }}
                  className={`w-full rounded-t-[1px] ${
                    capped
                      ? 'bg-amber-400'
                      : idx === plan.dims.length - 1
                        ? 'bg-[#dc2626]'
                        : 'bg-sky-500/85'
                  }`}
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* Warning when Linear / Real Ratio smallest pillar < 3% of tallest */}
      {plan.tinySmallestLinearWarning && (
        <div
          data-testid="linear-tiny-warning"
          className="rounded-lg border border-amber-700/60 bg-amber-950/35 px-2.5 py-2 flex flex-col gap-1.5 text-[11px] text-amber-200"
        >
          <div className="flex items-start gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
            <span>
              Smallest pillar is {plan.smallestPctOfTallest.toFixed(1)}% of tallest (&lt;3%) and
              may look nearly flat.
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="switch-to-power-btn"
              onClick={() => onPatchConfig({ scaleCurve: 'power' })}
              className="px-2 py-1 rounded bg-amber-900/60 hover:bg-amber-800/80 border border-amber-600/60 text-amber-100 text-[10px] font-semibold transition-colors"
            >
              Switch to Power Curve
            </button>
            <button
              type="button"
              data-testid="switch-to-log-btn"
              onClick={() => onPatchConfig({ scaleCurve: 'log' })}
              className="px-2 py-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-zinc-200 text-[10px] font-medium transition-colors"
            >
              Use Log10
            </button>
          </div>
        </div>
      )}

      {/* Mode-specific controls */}
      {plan.mode === 'power' && (
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-[11px]">
            <label htmlFor={expId} className="text-zinc-300 font-medium">
              Curve Exponent
            </label>
            <div className="flex items-center gap-2">
              <span className="text-zinc-200 font-semibold tabular-nums" data-testid="power-exp-value">
                {plan.powerExponent.toFixed(2)}
              </span>
              {Math.abs(plan.powerExponent - DEFAULT_POWER_EXPONENT) > 0.005 && (
                <button
                  type="button"
                  onClick={() => onPatchConfig({ powerExponent: DEFAULT_POWER_EXPONENT })}
                  className="px-1.5 py-0.5 rounded border border-zinc-800 bg-[#09090b] text-[10px] text-zinc-400 hover:text-white"
                >
                  Reset
                </button>
              )}
            </div>
          </div>
          <input
            id={expId}
            data-testid="power-exponent-slider"
            type="range"
            min={0.3}
            max={1.0}
            step={0.02}
            value={plan.powerExponent}
            onChange={(e) => onPatchConfig({ powerExponent: parseFloat(e.target.value) })}
            className="w-full accent-[#dc2626] cursor-pointer"
          />
        </div>
      )}

      {plan.mode === 'fixedStep' && (
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-[11px]">
            <label htmlFor={stepId} className="text-zinc-300 font-medium">
              Height Step per Rank
            </label>
            <span className="text-zinc-200 font-semibold tabular-nums" data-testid="fixed-step-value">
              +{plan.fixedStepUnits.toFixed(1)}x units
            </span>
          </div>
          <input
            id={stepId}
            data-testid="fixed-step-slider"
            type="range"
            min={0.3}
            max={3.0}
            step={0.1}
            value={plan.fixedStepUnits || DEFAULT_FIXED_STEP_UNITS}
            onChange={(e) => onPatchConfig({ fixedStepUnits: parseFloat(e.target.value) })}
            className="w-full accent-[#dc2626] cursor-pointer"
          />
        </div>
      )}

      {plan.mode === 'multiplier' && (
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-[11px]">
            <label htmlFor={multId} className="text-zinc-300 font-medium">
              Multiplier Step
            </label>
            <span className="text-amber-300 font-semibold tabular-nums" data-testid="multiplier-live-label">
              each pillar is {plan.multiplierFactor.toFixed(2).replace(/\.?0+$/, '')}x taller
            </span>
          </div>
          <input
            id={multId}
            data-testid="multiplier-slider"
            type="range"
            min={1.1}
            max={3.0}
            step={0.05}
            value={plan.multiplierFactor || DEFAULT_MULTIPLIER_FACTOR}
            onChange={(e) => onPatchConfig({ multiplierFactor: parseFloat(e.target.value) })}
            className="w-full accent-[#dc2626] cursor-pointer"
          />
        </div>
      )}

      {plan.mode === 'manual' && (
        <div className="rounded-lg border border-zinc-800 bg-[#09090b] px-2.5 py-2 flex items-center justify-between gap-2 text-[11px]">
          <span className="text-zinc-300">Set custom % heights per pillar in the Data table.</span>
          {onOpenDataTab && (
            <button
              type="button"
              data-testid="jump-to-manual-data-btn"
              onClick={onOpenDataTab}
              className="px-2 py-1 rounded bg-[#18181c] hover:bg-zinc-800 border border-zinc-700 text-zinc-100 text-[10px] font-medium flex items-center gap-1 shrink-0 whitespace-nowrap"
            >
              <span>Data</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          )}
        </div>
      )}

      {/* Real Ratio Labels toggle */}
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <label htmlFor="tpl-ratio-labels" className="text-zinc-300 cursor-pointer">
          Show ratio labels on pillars
        </label>
        <input
          id="tpl-ratio-labels"
          data-testid="show-ratio-labels-toggle"
          type="checkbox"
          checked={plan.showRatioLabels}
          onChange={(e) => onPatchConfig({ showRealRatioLabels: e.target.checked })}
          className="w-3.5 h-3.5 accent-[#dc2626] cursor-pointer"
        />
      </div>

      {/* Max height cap + broken pillar effect */}
      <div className="flex flex-col gap-1.5 bg-[#09090b] border border-zinc-800/80 rounded-lg p-2.5">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <label htmlFor="tpl-cap-toggle" className="text-zinc-300 font-medium cursor-pointer">
            Max height cap
          </label>
          <input
            id="tpl-cap-toggle"
            data-testid="max-height-cap-toggle"
            type="checkbox"
            checked={plan.maxHeightCapEnabled}
            onChange={(e) =>
              onPatchConfig({
                maxHeightCapEnabled: e.target.checked,
                maxHeightCap: config.maxHeightCap ?? DEFAULT_MAX_HEIGHT_CAP,
              })
            }
            className="w-3.5 h-3.5 accent-[#dc2626] cursor-pointer"
          />
        </div>

        {plan.maxHeightCapEnabled && (
          <>
            <div className="flex items-center justify-between text-[10px] text-zinc-400">
              <label htmlFor={capId}>Cap ceiling</label>
              <span className="text-zinc-200 font-semibold tabular-nums" data-testid="max-height-cap-value">
                {plan.maxHeightCap} units
              </span>
            </div>
            <input
              id={capId}
              data-testid="max-height-cap-slider"
              type="range"
              min={8}
              max={60}
              step={1}
              value={plan.maxHeightCap}
              onChange={(e) => onPatchConfig({ maxHeightCap: Number(e.target.value) })}
              className="w-full accent-[#dc2626] cursor-pointer"
            />
            <div className="flex items-center justify-between gap-2 text-[10px] pt-0.5">
              <label htmlFor="tpl-broken-cap" className="text-zinc-400 cursor-pointer">
                Broken pillar zigzag when capped
              </label>
              <input
                id="tpl-broken-cap"
                data-testid="broken-pillar-cap-toggle"
                type="checkbox"
                checked={plan.brokenPillarCap}
                onChange={(e) => onPatchConfig({ brokenPillarCap: e.target.checked })}
                className="w-3.5 h-3.5 accent-[#dc2626] cursor-pointer"
              />
            </div>
          </>
        )}
      </div>

      {/* On-screen "Not to scale" tag toggle */}
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <label htmlFor="tpl-not-to-scale" className="text-zinc-300 cursor-pointer">
          Show &ldquo;Not to scale&rdquo; on-screen tag
          {!plan.isNotToScale && <span className="text-zinc-500"> (True scale active)</span>}
        </label>
        <input
          id="tpl-not-to-scale"
          data-testid="not-to-scale-toggle"
          type="checkbox"
          checked={plan.showNotToScaleTag}
          onChange={(e) => onPatchConfig({ showNotToScaleTag: e.target.checked })}
          className="w-3.5 h-3.5 accent-[#dc2626] cursor-pointer"
        />
      </div>
    </div>
  );
};
