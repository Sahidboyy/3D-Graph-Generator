import React, { useId, useMemo } from 'react';
import { AlertTriangle, BarChart3, ArrowRight, Box } from 'lucide-react';
import type { ScaleCurve, UnitPresetId, VideoTemplateConfig } from '../types/template';
import {
  DEFAULT_BLEND_PERCENT,
  DEFAULT_FIXED_STEP_UNITS,
  DEFAULT_FOOTPRINT_SCALE,
  DEFAULT_HEIGHT_EXAGGERATION,
  DEFAULT_HEIGHT_MULTIPLIER,
  DEFAULT_MAX_HEIGHT,
  DEFAULT_MAX_HEIGHT_CAP,
  DEFAULT_MIN_HEIGHT,
  DEFAULT_MULTIPLIER_FACTOR,
  DEFAULT_WIDTH_MULTIPLIER,
  DEFAULT_POWER_EXPONENT,
  DEFAULT_REAL_COMPARISON_SLENDERNESS_TARGET,
  DEFAULT_REAL_DATA_CURVE_EXPONENT,
  DEFAULT_REAL_DATA_LOOK_BETA,
  DEFAULT_REAL_DATA_LOOK_FINALE_BOOST_PCT,
  DEFAULT_REAL_DATA_LOOK_SLENDERNESS_MAX,
  DEFAULT_REAL_DATA_LOOK_SLENDERNESS_MIN,
  DEFAULT_REAL_DATA_LOOK_VISIBLE_STEP_FACTOR,
  DEFAULT_REAL_DATA_SLENDERNESS_MAX,
  DEFAULT_REAL_DATA_SLENDERNESS_MIN,
  DEFAULT_REAL_DATA_WIDTH_CONTRAST,
  DEFAULT_UNIT_CUBE_SIDE,
  HEIGHT_MODES,
  MAX_WIDTH_GROWTH_EXPONENT,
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
  const unitPresetId = useId();
  const unitValId = useId();
  const unitLabelId = useId();
  const cubeSideId = useId();
  const widthGrowthId = useId();
  const expId = useId();
  const stepId = useId();
  const blendId = useId();
  const multId = useId();
  const minHId = useId();
  const maxHId = useId();
  const exagId = useId();
  const footId = useId();
  const capId = useId();
  const rdExpId = useId();
  const rdContrastId = useId();
  const rdSMinId = useId();
  const rdSMaxId = useId();
  const rcSlenderId = useId();
  const rdlBetaId = useId();
  const rdlSMinId = useId();
  const rdlSMaxId = useId();
  const rdlBoostId = useId();
  const rdlStepId = useId();
  const heightMultId = useId();
  const widthMultId = useId();

  const plan = useMemo(() => computeAllPillarHeightPlan(config), [config]);
  const modeDef = HEIGHT_MODES.find((m) => m.id === plan.mode) ?? HEIGHT_MODES[0];
  const maxBarH = Math.max(0.01, ...plan.dims.map((d) => d.height));

  return (
    <div
      className="border-t border-zinc-800 pt-3 flex flex-col gap-3"
      data-testid="height-mode-section"
    >
      {/* THE UNIT CUBE */}
      <div
        className="rounded-lg border border-zinc-800/90 bg-[#09090b] p-2.5 flex flex-col gap-2"
        data-testid="unit-cube-section"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-zinc-200 font-semibold text-[11px]">
            <Box className="w-3.5 h-3.5 text-sky-400" />
            <span>Unit Cube Standard</span>
          </div>
          <span
            data-testid="resolved-unit-badge"
            className="text-[10px] font-semibold text-sky-300 bg-sky-950/60 border border-sky-800/60 px-1.5 py-0.5 rounded tabular-nums"
          >
            {plan.unit.unitLabel}
          </span>
        </div>

        {/* Auto / Manual toggle */}
        <div className="grid grid-cols-2 gap-1 bg-zinc-950 p-0.5 rounded-md border border-zinc-800/80 text-[10px]">
          <button
            type="button"
            data-testid="unit-mode-auto-btn"
            onClick={() => onPatchConfig({ unitMode: 'auto' })}
            className={`py-1 rounded font-medium transition-colors ${
              plan.unit.mode === 'auto'
                ? 'bg-zinc-800 text-zinc-100'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Auto
          </button>
          <button
            type="button"
            data-testid="unit-mode-manual-btn"
            onClick={() => onPatchConfig({ unitMode: 'manual' })}
            className={`py-1 rounded font-medium transition-colors ${
              plan.unit.mode === 'manual'
                ? 'bg-zinc-800 text-zinc-100'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Manual
          </button>
        </div>

        {plan.unit.mode === 'manual' && (
          <div className="flex flex-col gap-1.5">
            <label htmlFor={unitPresetId} className="sr-only">
              Unit Preset
            </label>
            <select
              id={unitPresetId}
              data-testid="unit-preset-select"
              value={plan.unit.preset}
              onChange={(e) =>
                onPatchConfig({ unitPreset: e.target.value as UnitPresetId })
              }
              className="w-full bg-[#121215] border border-zinc-800 rounded px-2 py-1 text-[11px] text-zinc-100 focus:outline-none focus:border-zinc-500"
            >
              <option value="thousand">Thousand (1,000)</option>
              <option value="million">Million (1,000,000)</option>
              <option value="billion">Billion (1,000,000,000)</option>
              <option value="trillion">Trillion (1,000,000,000,000)</option>
              <option value="custom">Custom number &amp; label</option>
            </select>

            {plan.unit.preset === 'custom' && (
              <div className="grid grid-cols-2 gap-1.5">
                <div className="flex flex-col gap-0.5">
                  <label htmlFor={unitValId} className="text-[10px] text-zinc-400">
                    Unit value
                  </label>
                  <input
                    id={unitValId}
                    data-testid="unit-custom-value-input"
                    type="number"
                    min={0.001}
                    step="any"
                    value={config.unitValue ?? plan.unit.unitAbsValue}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      if (Number.isFinite(val) && val > 0) {
                        onPatchConfig({ unitValue: val });
                      }
                    }}
                    className="w-full bg-[#121215] border border-zinc-800 rounded px-2 py-1 text-[11px] text-zinc-100 tabular-nums focus:outline-none focus:border-zinc-500"
                  />
                </div>
                <div className="flex flex-col gap-0.5">
                  <label htmlFor={unitLabelId} className="text-[10px] text-zinc-400">
                    Cube label
                  </label>
                  <input
                    id={unitLabelId}
                    data-testid="unit-custom-label-input"
                    type="text"
                    placeholder="e.g. 5 MILLION"
                    value={config.unitLabel ?? ''}
                    onChange={(e) => onPatchConfig({ unitLabel: e.target.value })}
                    className="w-full bg-[#121215] border border-zinc-800 rounded px-2 py-1 text-[11px] text-zinc-100 focus:outline-none focus:border-zinc-500"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* Cube side s0 slider */}
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-[11px]">
            <label htmlFor={cubeSideId} className="text-zinc-300">
              Cube side (s₀)
            </label>
            <div className="flex items-center gap-1.5">
              <span
                data-testid="unit-cube-side-value"
                className="text-zinc-200 font-semibold tabular-nums"
              >
                {plan.unitCubeSide.toFixed(1)} u
              </span>
              {Math.abs(plan.unitCubeSide - DEFAULT_UNIT_CUBE_SIDE) > 0.05 && (
                <button
                  type="button"
                  onClick={() => onPatchConfig({ unitCubeSide: DEFAULT_UNIT_CUBE_SIDE })}
                  className="text-[9px] text-zinc-400 hover:text-white px-1 rounded border border-zinc-800"
                >
                  Reset
                </button>
              )}
            </div>
          </div>
          <input
            id={cubeSideId}
            data-testid="unit-cube-side-slider"
            type="range"
            min={1.0}
            max={4.0}
            step={0.1}
            value={plan.unitCubeSide}
            onChange={(e) => onPatchConfig({ unitCubeSide: parseFloat(e.target.value) })}
            className="w-full accent-sky-400 cursor-pointer"
          />
        </div>

        {/* Unit cube toggles */}
        <div className="flex flex-col gap-1.5 pt-0.5 text-[11px]">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="tpl-unit-intro" className="text-zinc-300 cursor-pointer">
              Unit Cube Intro (5 s)
            </label>
            <input
              id="tpl-unit-intro"
              data-testid="unit-cube-intro-toggle"
              type="checkbox"
              checked={plan.unitCubeIntroEnabled}
              onChange={(e) => onPatchConfig({ unitCubeIntroEnabled: e.target.checked })}
              className="w-3.5 h-3.5 accent-sky-400 cursor-pointer"
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="tpl-ref-cube" className="text-zinc-300 cursor-pointer">
              Keep reference cube
            </label>
            <input
              id="tpl-ref-cube"
              data-testid="keep-ref-cube-toggle"
              type="checkbox"
              checked={plan.keepReferenceCube}
              onChange={(e) => onPatchConfig({ keepReferenceCube: e.target.checked })}
              className="w-3.5 h-3.5 accent-sky-400 cursor-pointer"
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="tpl-cube-count-badge" className="text-zinc-300 cursor-pointer">
              Show cube count badge
            </label>
            <input
              id="tpl-cube-count-badge"
              data-testid="show-cube-count-badge-toggle"
              type="checkbox"
              checked={plan.showCubeCountBadge}
              onChange={(e) => onPatchConfig({ showCubeCountBadge: e.target.checked })}
              className="w-3.5 h-3.5 accent-sky-400 cursor-pointer"
            />
          </div>
        </div>
      </div>

      {/* PILLAR HEIGHT MODE */}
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
              if (nextMode === 'realComparison') {
                onPatchConfig({
                  scaleCurve: nextMode,
                  heightMultiplier: 1.0,
                  widthMultiplier: 1.0,
                  realDataLookVisibleStepFactor: 0,
                });
              } else {
                onPatchConfig({ scaleCurve: nextMode });
              }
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

      {/* Compressed note for Blend or opt-in Fit to range in Real Comparison */}
      {((plan.mode === 'realComparison' && plan.realComparisonFitToRange) ||
        plan.mode === 'blend') &&
        plan.isCompressed && (
        <div
          data-testid="real-comparison-compressed-note"
          className="rounded-lg border border-amber-700/60 bg-amber-950/35 px-2.5 py-1.5 flex items-center gap-1.5 text-[10px] text-amber-200"
        >
          <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span>
            Compressed (exponent p = {plan.compressionExponent.toFixed(2)}) so heights fit Min–Max
            range.
          </span>
        </div>
      )}

      {/* Warning when Linear smallest pillar < 3% of tallest */}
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
      {plan.mode === 'realDataLook' && (
        <div
          className="flex flex-col gap-2 bg-[#09090b] border border-zinc-800/80 rounded-lg p-2.5"
          data-testid="real-data-look-controls"
        >
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[10px]">
              <label htmlFor={rdlBetaId} className="text-zinc-300 font-medium">
                Baseline (β) <span className="text-zinc-500 font-normal">— height only</span>
              </label>
              <span className="text-sky-300 font-semibold tabular-nums" data-testid="real-data-look-beta-value">
                {(plan.realDataLookBeta ?? DEFAULT_REAL_DATA_LOOK_BETA).toFixed(2)}
              </span>
            </div>
            <input
              id={rdlBetaId}
              data-testid="real-data-look-beta-slider"
              type="range"
              min={0}
              max={0.95}
              step={0.01}
              value={plan.realDataLookBeta ?? DEFAULT_REAL_DATA_LOOK_BETA}
              onChange={(e) => onPatchConfig({ realDataLookBeta: parseFloat(e.target.value) })}
              className="w-full accent-sky-400 cursor-pointer"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-[10px]">
                <label htmlFor={rdlSMinId} className="text-zinc-300 font-medium">
                  Min H/W (Smin)
                </label>
                <span className="text-zinc-200 font-semibold tabular-nums" data-testid="real-data-look-smin-value">
                  {(plan.realDataLookSlendernessMin ?? DEFAULT_REAL_DATA_LOOK_SLENDERNESS_MIN).toFixed(1)}
                </span>
              </div>
              <input
                id={rdlSMinId}
                data-testid="real-data-look-smin-slider"
                type="range"
                min={1.5}
                max={8.0}
                step={0.1}
                value={plan.realDataLookSlendernessMin ?? DEFAULT_REAL_DATA_LOOK_SLENDERNESS_MIN}
                onChange={(e) => onPatchConfig({ realDataLookSlendernessMin: parseFloat(e.target.value) })}
                className="w-full accent-[#dc2626] cursor-pointer"
              />
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-[10px]">
                <label htmlFor={rdlSMaxId} className="text-zinc-300 font-medium">
                  Max H/W (Smax)
                </label>
                <span className="text-zinc-200 font-semibold tabular-nums" data-testid="real-data-look-smax-value">
                  {(plan.realDataLookSlendernessMax ?? DEFAULT_REAL_DATA_LOOK_SLENDERNESS_MAX).toFixed(1)}
                </span>
              </div>
              <input
                id={rdlSMaxId}
                data-testid="real-data-look-smax-slider"
                type="range"
                min={1.5}
                max={8.0}
                step={0.1}
                value={plan.realDataLookSlendernessMax ?? DEFAULT_REAL_DATA_LOOK_SLENDERNESS_MAX}
                onChange={(e) => onPatchConfig({ realDataLookSlendernessMax: parseFloat(e.target.value) })}
                className="w-full accent-[#dc2626] cursor-pointer"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-[10px]">
                <label htmlFor={rdlBoostId} className="text-zinc-300 font-medium">
                  Finale boost
                </label>
                <span className="text-amber-300 font-semibold tabular-nums" data-testid="real-data-look-boost-value">
                  {Math.round(plan.realDataLookFinaleBoostPct ?? DEFAULT_REAL_DATA_LOOK_FINALE_BOOST_PCT)}%
                </span>
              </div>
              <input
                id={rdlBoostId}
                data-testid="real-data-look-boost-slider"
                type="range"
                min={0}
                max={60}
                step={1}
                value={plan.realDataLookFinaleBoostPct ?? DEFAULT_REAL_DATA_LOOK_FINALE_BOOST_PCT}
                onChange={(e) => onPatchConfig({ realDataLookFinaleBoostPct: parseFloat(e.target.value) })}
                className="w-full accent-amber-400 cursor-pointer"
              />
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-[10px]">
                <label htmlFor={rdlStepId} className="text-zinc-300 font-medium">
                  Visible step
                </label>
                <span className="text-amber-300 font-semibold tabular-nums" data-testid="real-data-look-step-value">
                  {(plan.realDataLookVisibleStepFactor ?? DEFAULT_REAL_DATA_LOOK_VISIBLE_STEP_FACTOR).toFixed(2)}× W̄
                </span>
              </div>
              <input
                id={rdlStepId}
                data-testid="real-data-look-step-slider"
                type="range"
                min={0}
                max={0.5}
                step={0.01}
                value={plan.realDataLookVisibleStepFactor ?? DEFAULT_REAL_DATA_LOOK_VISIBLE_STEP_FACTOR}
                onChange={(e) => onPatchConfig({ realDataLookVisibleStepFactor: parseFloat(e.target.value) })}
                className="w-full accent-amber-400 cursor-pointer"
              />
            </div>
          </div>

          <p className="text-[10px] text-zinc-500 leading-snug pt-0.5">
            Heights compute first (Baseline + Height multiplier + Visible step), then square widths derive from final heights via Min/Max H/W.
          </p>
        </div>
      )}

      {plan.mode === 'realDataStyle' && (
        <div
          className="flex flex-col gap-2 bg-[#09090b] border border-zinc-800/80 rounded-lg p-2.5"
          data-testid="real-data-style-controls"
        >
          <div className="grid grid-cols-2 gap-2.5">
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-[10px]">
                <label htmlFor={rdExpId} className="text-zinc-300 font-medium">
                  Curve Exp
                </label>
                <span className="text-sky-300 font-semibold tabular-nums" data-testid="real-data-exp-value">
                  {(plan.realDataCurveExponent ?? DEFAULT_REAL_DATA_CURVE_EXPONENT).toFixed(2)}
                </span>
              </div>
              <input
                id={rdExpId}
                data-testid="real-data-exp-slider"
                type="range"
                min={0.2}
                max={2.0}
                step={0.05}
                value={plan.realDataCurveExponent ?? DEFAULT_REAL_DATA_CURVE_EXPONENT}
                onChange={(e) => onPatchConfig({ realDataCurveExponent: parseFloat(e.target.value) })}
                className="w-full accent-sky-400 cursor-pointer"
              />
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-[10px]">
                <label htmlFor={rdContrastId} className="text-zinc-300 font-medium">
                  Width Contrast
                </label>
                <span className="text-sky-300 font-semibold tabular-nums" data-testid="real-data-contrast-value">
                  {(plan.realDataWidthContrast ?? DEFAULT_REAL_DATA_WIDTH_CONTRAST).toFixed(2)}×
                </span>
              </div>
              <input
                id={rdContrastId}
                data-testid="real-data-contrast-slider"
                type="range"
                min={1.0}
                max={2.5}
                step={0.05}
                value={plan.realDataWidthContrast ?? DEFAULT_REAL_DATA_WIDTH_CONTRAST}
                onChange={(e) => onPatchConfig({ realDataWidthContrast: parseFloat(e.target.value) })}
                className="w-full accent-sky-400 cursor-pointer"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-[10px]">
                <label htmlFor={rdSMinId} className="text-zinc-300 font-medium">
                  Min H/W
                </label>
                <span className="text-zinc-200 font-semibold tabular-nums" data-testid="real-data-smin-value">
                  {(plan.realDataSlendernessMin ?? DEFAULT_REAL_DATA_SLENDERNESS_MIN).toFixed(1)}
                </span>
              </div>
              <input
                id={rdSMinId}
                data-testid="real-data-smin-slider"
                type="range"
                min={1.5}
                max={8.0}
                step={0.1}
                value={plan.realDataSlendernessMin ?? DEFAULT_REAL_DATA_SLENDERNESS_MIN}
                onChange={(e) => onPatchConfig({ realDataSlendernessMin: parseFloat(e.target.value) })}
                className="w-full accent-[#dc2626] cursor-pointer"
              />
            </div>

            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-[10px]">
                <label htmlFor={rdSMaxId} className="text-zinc-300 font-medium">
                  Max H/W
                </label>
                <span className="text-zinc-200 font-semibold tabular-nums" data-testid="real-data-smax-value">
                  {(plan.realDataSlendernessMax ?? DEFAULT_REAL_DATA_SLENDERNESS_MAX).toFixed(1)}
                </span>
              </div>
              <input
                id={rdSMaxId}
                data-testid="real-data-smax-slider"
                type="range"
                min={1.5}
                max={8.0}
                step={0.1}
                value={plan.realDataSlendernessMax ?? DEFAULT_REAL_DATA_SLENDERNESS_MAX}
                onChange={(e) => onPatchConfig({ realDataSlendernessMax: parseFloat(e.target.value) })}
                className="w-full accent-[#dc2626] cursor-pointer"
              />
            </div>
          </div>
        </div>
      )}

      {(plan.mode === 'realComparison' || plan.mode === 'blend') && (
        <div className="flex flex-col gap-2 bg-[#09090b] border border-zinc-800/80 rounded-lg p-2.5">
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[11px]">
              <label htmlFor={widthGrowthId} className="text-zinc-300 font-medium">
                Width growth (a)
              </label>
            <div className="flex items-center gap-2">
              <span
                data-testid="width-growth-value"
                className="text-sky-300 font-semibold tabular-nums"
              >
                {plan.widthGrowthExponent.toFixed(3)}
              </span>
              <label className="flex items-center gap-1 text-[10px] text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  data-testid="width-growth-auto-toggle"
                  checked={plan.widthGrowthAuto}
                  onChange={(e) => onPatchConfig({ widthGrowthAuto: e.target.checked })}
                  className="w-3 h-3 accent-sky-400 cursor-pointer"
                />
                <span>AUTO</span>
              </label>
            </div>
          </div>
          <input
            id={widthGrowthId}
            data-testid="width-growth-slider"
            type="range"
            min={0}
            max={MAX_WIDTH_GROWTH_EXPONENT}
            step={0.005}
            disabled={plan.widthGrowthAuto}
            value={plan.widthGrowthExponent}
            onChange={(e) =>
              onPatchConfig({
                widthGrowthAuto: false,
                widthGrowthExponent: parseFloat(e.target.value),
              })
            }
            className={`w-full accent-sky-400 ${
              plan.widthGrowthAuto ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
            }`}
          />
          <div className="flex justify-between text-[9px] text-zinc-500">
            <span>0.000 (fixed width)</span>
            <span>0.333 (true cube)</span>
          </div>
          </div>
          {plan.mode === 'realComparison' && (
            <div className="flex flex-col gap-1.5 pt-1 border-t border-zinc-800/60">
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-[10px]">
                  <label htmlFor={rcSlenderId} className="text-zinc-300 font-medium">
                    Slenderness target
                  </label>
                  <span className="text-sky-300 font-semibold tabular-nums" data-testid="slenderness-target-value">
                    {(plan.realComparisonSlendernessTarget ?? DEFAULT_REAL_COMPARISON_SLENDERNESS_TARGET).toFixed(1)}
                  </span>
                </div>
                <input
                  id={rcSlenderId}
                  data-testid="slenderness-target-slider"
                  type="range"
                  min={1.5}
                  max={6.0}
                  step={0.1}
                  value={plan.realComparisonSlendernessTarget ?? DEFAULT_REAL_COMPARISON_SLENDERNESS_TARGET}
                  onChange={(e) =>
                    onPatchConfig({ realComparisonSlendernessTarget: parseFloat(e.target.value) })
                  }
                  className="w-full accent-sky-400 cursor-pointer"
                />
              </div>
              <div className="flex items-center justify-between gap-2 pt-0.5 text-[10px]">
                <label htmlFor="tpl-rc-fit-range" className="text-zinc-300 cursor-pointer">
                  Fit to range <span className="text-zinc-500">(compresses, not to scale)</span>
                </label>
                <input
                  id="tpl-rc-fit-range"
                  data-testid="real-comparison-fit-to-range-toggle"
                  type="checkbox"
                  checked={plan.realComparisonFitToRange}
                  onChange={(e) => onPatchConfig({ realComparisonFitToRange: e.target.checked })}
                  className="w-3.5 h-3.5 accent-amber-400 cursor-pointer"
                />
              </div>
              <p className="text-[9.5px] text-zinc-500 leading-snug">
                AUTO solves a via bisection (clamped 0.12–0.30) so the median pillar matches Slenderness target. Volume stays exact: h × w² = r × s₀³.
              </p>
            </div>
          )}
        </div>
      )}

      {plan.mode === 'blend' && (
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-[11px]">
            <label htmlFor={blendId} className="text-zinc-300 font-medium">
              Blend (Fixed Step ↔ Real)
            </label>
            <span className="text-zinc-200 font-semibold tabular-nums" data-testid="blend-percent-value">
              {Math.round(plan.blendPercent ?? DEFAULT_BLEND_PERCENT)}%
            </span>
          </div>
          <input
            id={blendId}
            data-testid="blend-percent-slider"
            type="range"
            min={0}
            max={100}
            step={1}
            value={plan.blendPercent ?? DEFAULT_BLEND_PERCENT}
            onChange={(e) => onPatchConfig({ blendPercent: parseFloat(e.target.value) })}
            className="w-full accent-[#dc2626] cursor-pointer"
          />
        </div>
      )}

      {(plan.mode === 'fixedStep' || plan.mode === 'blend') && (
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-[11px]">
            <label htmlFor={stepId} className="text-zinc-300 font-medium">
              Fixed Step per Rank
            </label>
            <span className="text-zinc-200 font-semibold tabular-nums" data-testid="fixed-step-value">
              +{(plan.fixedStepUnits || DEFAULT_FIXED_STEP_UNITS).toFixed(1)} u
            </span>
          </div>
          <input
            id={stepId}
            data-testid="fixed-step-slider"
            type="range"
            min={0.5}
            max={6.0}
            step={0.1}
            value={plan.fixedStepUnits || DEFAULT_FIXED_STEP_UNITS}
            onChange={(e) => onPatchConfig({ fixedStepUnits: parseFloat(e.target.value) })}
            className="w-full accent-[#dc2626] cursor-pointer"
          />
        </div>
      )}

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

      {/* Difference Multipliers (available for ALL height modes, no Min/Max clamp) */}
      <div
        className="bg-[#09090b] border border-zinc-800/80 rounded-lg p-2.5 flex flex-col gap-2.5"
        data-testid="pillar-multipliers-controls"
      >
        {/* Height multiplier */}
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <label htmlFor={heightMultId} className="text-zinc-200 font-medium">
              Height multiplier
            </label>
            <div className="flex items-center gap-1.5">
              <span
                data-testid="height-multiplier-value"
                className="text-amber-300 font-semibold tabular-nums"
              >
                {plan.heightMultiplier.toFixed(1)}×
              </span>
              <button
                type="button"
                data-testid="height-multiplier-reset-btn"
                onClick={() => onPatchConfig({ heightMultiplier: DEFAULT_HEIGHT_MULTIPLIER })}
                className={`px-1.5 py-0.5 rounded border text-[10px] transition-colors ${
                  Math.abs(plan.heightMultiplier - DEFAULT_HEIGHT_MULTIPLIER) > 1e-4
                    ? 'border-zinc-600 bg-zinc-800 text-zinc-100 hover:bg-zinc-700'
                    : 'border-zinc-800 bg-[#09090b] text-zinc-500 hover:text-zinc-300'
                }`}
              >
                Reset
              </button>
            </div>
          </div>
          <input
            id={heightMultId}
            data-testid="height-multiplier-slider"
            type="range"
            min={1}
            max={10}
            step={0.1}
            value={plan.heightMultiplier}
            onChange={(e) => onPatchConfig({ heightMultiplier: parseFloat(e.target.value) })}
            className="w-full accent-amber-400 cursor-pointer"
          />
          <div className="flex justify-between text-[9px] text-zinc-500 tabular-nums">
            <span>1× (mode default)</span>
            <span>10×</span>
          </div>
        </div>

        {/* Width multiplier */}
        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <label htmlFor={widthMultId} className="text-zinc-200 font-medium">
              Width multiplier
            </label>
            <div className="flex items-center gap-1.5">
              <span
                data-testid="width-multiplier-value"
                className="text-sky-300 font-semibold tabular-nums"
              >
                {plan.widthMultiplier.toFixed(1)}×
              </span>
              <button
                type="button"
                data-testid="width-multiplier-reset-btn"
                onClick={() => onPatchConfig({ widthMultiplier: DEFAULT_WIDTH_MULTIPLIER })}
                className={`px-1.5 py-0.5 rounded border text-[10px] transition-colors ${
                  Math.abs(plan.widthMultiplier - DEFAULT_WIDTH_MULTIPLIER) > 1e-4
                    ? 'border-zinc-600 bg-zinc-800 text-zinc-100 hover:bg-zinc-700'
                    : 'border-zinc-800 bg-[#09090b] text-zinc-500 hover:text-zinc-300'
                }`}
              >
                Reset
              </button>
            </div>
          </div>
          <input
            id={widthMultId}
            data-testid="width-multiplier-slider"
            type="range"
            min={1}
            max={5}
            step={0.1}
            value={plan.widthMultiplier}
            onChange={(e) => onPatchConfig({ widthMultiplier: parseFloat(e.target.value) })}
            className="w-full accent-sky-400 cursor-pointer"
          />
          <div className="flex justify-between text-[9px] text-zinc-500 tabular-nums">
            <span>1× (mode default)</span>
            <span>5×</span>
          </div>
        </div>

        {plan.slenderTallestWarning && (
          <div
            data-testid="slender-pillar-warning"
            className="rounded-md border border-amber-700/60 bg-amber-950/35 px-2 py-1.5 flex items-start gap-1.5 text-[10px] text-amber-200"
          >
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
            <span>
              Tallest pillar exceeds max H/W ({plan.tallestSlenderness.toFixed(1)} &gt;{' '}
              {plan.mode === 'realDataLook'
                ? plan.realDataLookSlendernessMax.toFixed(1)
                : '12'}
              ). Increase Width multiplier or lower Height multiplier for better readability.
            </span>
          </div>
        )}
      </div>

      {/* Common Height / Footprint controls (hidden in Real Data Look and unclamped Real Comparison) */}
      {plan.mode !== 'realDataLook' &&
        !(plan.mode === 'realComparison' && !plan.realComparisonFitToRange) && (
      <div className="bg-[#09090b] border border-zinc-800/80 rounded-lg p-2.5 flex flex-col gap-2">
        <div className="grid grid-cols-2 gap-2.5">
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[10px]">
              <label htmlFor={minHId} className="text-zinc-300">
                Min Height
              </label>
              <span className="text-zinc-200 font-semibold tabular-nums" data-testid="min-height-value">
                {plan.minHeight.toFixed(1)} u
              </span>
            </div>
            <input
              id={minHId}
              data-testid="min-height-slider"
              type="range"
              min={1}
              max={24}
              step={0.5}
              value={config.minPillarHeight ?? DEFAULT_MIN_HEIGHT}
              onChange={(e) => onPatchConfig({ minPillarHeight: parseFloat(e.target.value) })}
              className="w-full accent-[#dc2626] cursor-pointer"
            />
          </div>

          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[10px]">
              <label htmlFor={maxHId} className="text-zinc-300">
                Max Height
              </label>
              <span className="text-zinc-200 font-semibold tabular-nums" data-testid="max-height-value">
                {plan.maxHeight.toFixed(0)} u
              </span>
            </div>
            <input
              id={maxHId}
              data-testid="max-height-slider"
              type="range"
              min={10}
              max={80}
              step={1}
              value={plan.maxHeight ?? DEFAULT_MAX_HEIGHT}
              onChange={(e) => onPatchConfig({ maxPillarHeight: parseFloat(e.target.value) })}
              className="w-full accent-[#dc2626] cursor-pointer"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[10px]">
              <label htmlFor={exagId} className="text-zinc-300">
                Exaggeration
              </label>
              <span className="text-zinc-200 font-semibold tabular-nums" data-testid="height-exag-value">
                {(plan.heightExaggeration ?? DEFAULT_HEIGHT_EXAGGERATION).toFixed(2)}x
              </span>
            </div>
            <input
              id={exagId}
              data-testid="height-exag-slider"
              type="range"
              min={0.5}
              max={2.0}
              step={0.05}
              value={plan.heightExaggeration ?? DEFAULT_HEIGHT_EXAGGERATION}
              onChange={(e) => onPatchConfig({ heightExaggeration: parseFloat(e.target.value) })}
              className="w-full accent-[#dc2626] cursor-pointer"
            />
          </div>

          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[10px]">
              <label htmlFor={footId} className="text-zinc-300">
                Footprint
              </label>
              <span className="text-zinc-200 font-semibold tabular-nums" data-testid="footprint-scale-value">
                {(plan.footprintScale ?? DEFAULT_FOOTPRINT_SCALE).toFixed(2)}x
              </span>
            </div>
            <input
              id={footId}
              data-testid="footprint-scale-slider"
              type="range"
              min={0.6}
              max={1.6}
              step={0.05}
              value={plan.footprintScale ?? DEFAULT_FOOTPRINT_SCALE}
              onChange={(e) => onPatchConfig({ footprintScale: parseFloat(e.target.value) })}
              className="w-full accent-[#dc2626] cursor-pointer"
            />
          </div>
        </div>
      </div>
      )}

      {/* Show step line toggle */}
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <label htmlFor="tpl-step-line" className="text-zinc-300 cursor-pointer">
          Show step line (gold previous height &amp; +delta)
        </label>
        <input
          id="tpl-step-line"
          data-testid="show-step-line-toggle"
          type="checkbox"
          checked={plan.showStepLine}
          onChange={(e) => onPatchConfig({ showStepLine: e.target.checked })}
          className="w-3.5 h-3.5 accent-amber-400 cursor-pointer"
        />
      </div>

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

      {/* Max height cap + broken pillar effect (hidden in Real Data Look and unclamped Real Comparison) */}
      {plan.mode !== 'realDataLook' &&
        !(plan.mode === 'realComparison' && !plan.realComparisonFitToRange) && (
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
      )}

      {/* On-screen scale tag toggle */}
      {plan.isNotToScale ? (
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <label htmlFor="tpl-not-to-scale" className="text-zinc-300 cursor-pointer">
            Show &ldquo;Not to scale&rdquo; on-screen tag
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
      ) : (
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <label htmlFor="tpl-true-scale" className="text-zinc-300 cursor-pointer">
            Show &ldquo;True scale&rdquo; on-screen tag
            <span className="text-emerald-400/80"> (True scale active)</span>
          </label>
          <input
            id="tpl-true-scale"
            data-testid="true-scale-tag-toggle"
            type="checkbox"
            checked={plan.showTrueScaleTag}
            onChange={(e) => onPatchConfig({ showTrueScaleTag: e.target.checked })}
            className="w-3.5 h-3.5 accent-emerald-500 cursor-pointer"
          />
        </div>
      )}
    </div>
  );
};
