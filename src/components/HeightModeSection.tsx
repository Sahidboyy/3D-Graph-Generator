import React, { useId, useMemo } from 'react';
import { BarChart3, Box } from 'lucide-react';
import type { ScaleCurve, UnitPresetId, VideoTemplateConfig } from '../types/template';
import {
  DEFAULT_DOUBLING_ROW_SIZE,
  DEFAULT_DOUBLING_ROW_WIDTH_FACTOR,
  DEFAULT_EQUAL_SLAB_HEIGHT_RATIO,
  DEFAULT_HEIGHT_MULTIPLIER,
  DEFAULT_MAX_HEIGHT,
  DEFAULT_MIN_NEIGHBOUR_GAP_PCT,
  DEFAULT_PROPORTIONAL_GROWTH_EXP,
  DEFAULT_REAL_COMPARISON_SLENDERNESS_TARGET,
  DEFAULT_STEP_GROWTH_PCT,
  DEFAULT_STEP_START_PCT,
  DEFAULT_WALL_MAX_DEPTH,
  HEIGHT_MODES,
  UNIT_PRESET_VALUES,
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
}) => {
  const modeSelectId = useId();
  const unitPresetId = useId();
  const unitValId = useId();
  const maxHId = useId();
  const rcSlenderId = useId();
  const stepStartId = useId();
  const stepGrowthId = useId();
  const doublingRowSizeId = useId();
  const doublingRowFactorId = useId();
  const propGrowthId = useId();
  const slabHeightId = useId();
  const wallMaxDepthId = useId();
  const heightMultId = useId();
  const minGapId = useId();

  const plan = useMemo(() => computeAllPillarHeightPlan(config), [config]);
  const modeDef = HEIGHT_MODES.find((m) => m.id === plan.mode) ?? HEIGHT_MODES[0];
  const maxBarH = Math.max(0.01, ...plan.dims.map((d) => d.height));

  const showShapeSlider =
    plan.mode === 'realComparison' ||
    plan.mode === 'fixedStep' ||
    plan.mode === 'growingStep' ||
    plan.mode === 'proportionalGrowth' ||
    plan.mode === 'wallMode';

  const showMinGapSlider =
    plan.mode !== 'equalHeightSlabs' &&
    plan.mode !== 'doublingRows' &&
    plan.mode !== 'magnitudeTiers';

  const tallestTarget =
    typeof config.maxPillarHeight === 'number' &&
    Number.isFinite(config.maxPillarHeight) &&
    config.maxPillarHeight > 0
      ? Math.min(200, Math.max(10, config.maxPillarHeight))
      : DEFAULT_MAX_HEIGHT;

  const shapeTarget =
    typeof config.realComparisonSlendernessTarget === 'number' &&
    Number.isFinite(config.realComparisonSlendernessTarget)
      ? Math.min(8, Math.max(1.5, config.realComparisonSlendernessTarget))
      : DEFAULT_REAL_COMPARISON_SLENDERNESS_TARGET;

  const stepStartPct =
    typeof config.stepStartPct === 'number' && Number.isFinite(config.stepStartPct)
      ? Math.min(60, Math.max(5, config.stepStartPct))
      : DEFAULT_STEP_START_PCT;

  const stepGrowthPct =
    typeof config.stepGrowthPct === 'number' && Number.isFinite(config.stepGrowthPct)
      ? Math.min(40, Math.max(0, config.stepGrowthPct))
      : DEFAULT_STEP_GROWTH_PCT;

  const doublingRowSize = Math.round(
    typeof config.doublingRowSize === 'number' && Number.isFinite(config.doublingRowSize)
      ? Math.min(12, Math.max(2, config.doublingRowSize))
      : DEFAULT_DOUBLING_ROW_SIZE
  );

  const doublingRowWidthFactor =
    typeof config.doublingRowWidthFactor === 'number' &&
    Number.isFinite(config.doublingRowWidthFactor)
      ? Math.min(3.0, Math.max(1.2, config.doublingRowWidthFactor))
      : DEFAULT_DOUBLING_ROW_WIDTH_FACTOR;

  const proportionalGrowthExp =
    typeof config.proportionalGrowthExp === 'number' &&
    Number.isFinite(config.proportionalGrowthExp)
      ? Math.min(1, Math.max(0, config.proportionalGrowthExp))
      : DEFAULT_PROPORTIONAL_GROWTH_EXP;

  const equalSlabHeightRatio =
    typeof config.equalSlabHeightRatio === 'number' &&
    Number.isFinite(config.equalSlabHeightRatio)
      ? Math.min(0.6, Math.max(0.05, config.equalSlabHeightRatio))
      : DEFAULT_EQUAL_SLAB_HEIGHT_RATIO;

  const wallMaxDepth =
    typeof config.wallMaxDepth === 'number' && Number.isFinite(config.wallMaxDepth)
      ? Math.min(120, Math.max(6, config.wallMaxDepth))
      : DEFAULT_WALL_MAX_DEPTH;

  const minNeighbourGapPct =
    typeof config.minNeighbourGapPct === 'number' && Number.isFinite(config.minNeighbourGapPct)
      ? Math.min(25, Math.max(0, config.minNeighbourGapPct))
      : DEFAULT_MIN_NEIGHBOUR_GAP_PCT;

  const hwStats = useMemo(() => {
    if (plan.dims.length === 0) {
      return { median: 0, smallest: 0, tallest: 0 };
    }
    const hws = plan.dims
      .map((d) => d.height / Math.max(0.01, d.width))
      .sort((a, b) => a - b);
    const mid = Math.floor(hws.length / 2);
    const median = hws.length % 2 === 1 ? hws[mid] : (hws[mid - 1] + hws[mid]) / 2;

    let smallestDim = plan.dims[0];
    let tallestDim = plan.dims[0];
    for (let i = 1; i < plan.dims.length; i++) {
      const cur = plan.dims[i];
      if (cur.height < smallestDim.height - 1e-9) smallestDim = cur;
      if (cur.height > tallestDim.height + 1e-9) tallestDim = cur;
    }

    return {
      median,
      smallest: smallestDim.height / Math.max(0.01, smallestDim.width),
      tallest: tallestDim.height / Math.max(0.01, tallestDim.width),
    };
  }, [plan.dims]);

  const manualValueDisplay =
    plan.unit.preset === 'custom'
      ? config.unitValue ?? plan.unit.unitAbsValue
      : UNIT_PRESET_VALUES[
          plan.unit.preset === 'auto' ? 'million' : plan.unit.preset
        ]?.value ?? plan.unit.unitAbsValue;

  return (
    <div
      className="border-t border-zinc-800 pt-3 flex flex-col gap-3"
      data-testid="height-mode-section"
    >
      {/* 1. MODE DROPDOWN + LIVE MINI PREVIEW STRIP */}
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

      <div className="grid grid-cols-[1fr_92px] gap-2.5 items-stretch">
        <div className="flex flex-col gap-1 min-w-0">
          <label htmlFor={modeSelectId} className="sr-only">
            Height Mode
          </label>
          <select
            id={modeSelectId}
            data-testid="height-mode-select"
            value={plan.mode}
            onChange={(e) =>
              onPatchConfig({ scaleCurve: e.target.value as ScaleCurve })
            }
            className="w-full bg-[#09090b] border border-zinc-800 rounded-lg px-2.5 py-2 text-zinc-100 text-xs focus:outline-none focus:border-zinc-500"
          >
            {HEIGHT_MODES.map((m) => (
              <option key={m.id} value={m.id}>
                {m.shortLabel}
              </option>
            ))}
          </select>
          <span className="text-[10px] text-zinc-400 leading-tight truncate" title={modeDef.description}>
            {modeDef.description}
          </span>
        </div>

        <div
          data-testid="height-preview-chart"
          aria-label="Preview of resulting pillar heights"
          className="bg-[#09090b] border border-zinc-800 rounded-lg px-1.5 py-1.5 flex items-end gap-[2px] h-[54px] overflow-hidden"
        >
          {plan.dims.slice(0, 24).map((d, idx) => {
            const pct = Math.max(4, Math.round((d.height / maxBarH) * 100));
            return (
              <div
                key={idx}
                className="flex-1 min-w-[2px] flex flex-col justify-end h-full"
                title={`#${idx + 1} ${config.items[idx]?.name ?? ''}: ${d.height.toFixed(1)}u`}
              >
                <div
                  style={{ height: `${pct}%` }}
                  className={`w-full rounded-t-[1px] ${
                    idx === plan.dims.length - 1 ? 'bg-[#dc2626]' : 'bg-sky-500/85'
                  }`}
                />
              </div>
            );
          })}
        </div>
      </div>

      {/* 2. UNIT CUBE */}
      <div
        className="rounded-lg border border-zinc-800/90 bg-[#09090b] p-2.5 flex flex-col gap-2"
        data-testid="unit-cube-section"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-zinc-200 font-semibold text-[11px]">
            <Box className="w-3.5 h-3.5 text-sky-400" />
            <span>Unit cube</span>
          </div>
          <span
            data-testid="resolved-unit-badge"
            className="text-[10px] font-semibold text-sky-300 bg-sky-950/60 border border-sky-800/60 px-1.5 py-0.5 rounded tabular-nums truncate max-w-[180px]"
            title={plan.unit.unitLabel}
          >
            {plan.unit.unitLabel}
          </span>
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-zinc-300 font-medium whitespace-nowrap">
            1 cube =
          </span>
          <div className="grid grid-cols-2 gap-1 bg-zinc-950 p-0.5 rounded-md border border-zinc-800/80 text-[10px] min-w-[120px]">
            <button
              type="button"
              data-testid="unit-mode-auto-btn"
              onClick={() => onPatchConfig({ unitMode: 'auto', unitPreset: 'auto' })}
              className={`py-1 px-2.5 rounded font-medium transition-colors ${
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
              onClick={() =>
                onPatchConfig({
                  unitMode: 'manual',
                  unitPreset: plan.unit.preset === 'auto' ? 'million' : plan.unit.preset,
                })
              }
              className={`py-1 px-2.5 rounded font-medium transition-colors ${
                plan.unit.mode === 'manual'
                  ? 'bg-zinc-800 text-zinc-100'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Manual
            </button>
          </div>
        </div>

        {plan.unit.mode === 'manual' && (
          <div className="grid grid-cols-2 gap-1.5">
            <div className="flex flex-col gap-0.5">
              <label htmlFor={unitValId} className="sr-only">
                Unit value
              </label>
              <input
                id={unitValId}
                data-testid="unit-custom-value-input"
                type="number"
                min={0.001}
                step="any"
                value={manualValueDisplay}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  if (Number.isFinite(val) && val > 0) {
                    onPatchConfig({
                      unitMode: 'manual',
                      unitPreset: 'custom',
                      unitValue: val,
                    });
                  }
                }}
                className="w-full bg-[#121215] border border-zinc-800 rounded px-2 py-1 text-[11px] text-zinc-100 tabular-nums focus:outline-none focus:border-zinc-500"
              />
            </div>
            <div className="flex flex-col gap-0.5">
              <label htmlFor={unitPresetId} className="sr-only">
                Unit preset
              </label>
              <select
                id={unitPresetId}
                data-testid="unit-preset-select"
                value={plan.unit.preset === 'auto' ? 'million' : plan.unit.preset}
                onChange={(e) => {
                  const nextPreset = e.target.value as UnitPresetId;
                  if (nextPreset === 'custom') {
                    onPatchConfig({
                      unitMode: 'manual',
                      unitPreset: 'custom',
                      unitValue: config.unitValue ?? plan.unit.unitAbsValue,
                    });
                  } else {
                    onPatchConfig({ unitMode: 'manual', unitPreset: nextPreset });
                  }
                }}
                className="w-full bg-[#121215] border border-zinc-800 rounded px-2 py-1 text-[11px] text-zinc-100 focus:outline-none focus:border-zinc-500"
              >
                <option value="thousand">Thousand (1,000)</option>
                <option value="million">Million (1,000,000)</option>
                <option value="billion">Billion (1,000,000,000)</option>
                <option value="trillion">Trillion (1,000,000,000,000)</option>
                <option value="custom">Custom</option>
              </select>
            </div>
          </div>
        )}

        <div className="flex flex-col gap-1.5 pt-0.5 text-[11px]">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="tpl-ref-cube" className="text-zinc-300 cursor-pointer">
              Show reference cube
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
            <label htmlFor="tpl-unit-intro" className="text-zinc-300 cursor-pointer">
              Cube intro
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
            <label htmlFor="tpl-cube-count-badge" className="text-zinc-300 cursor-pointer">
              Show cube count on pillars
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

      {/* 3. SIZE AND SHAPE */}
      <div
        className="bg-[#09090b] border border-zinc-800/80 rounded-lg p-2.5 flex flex-col gap-2.5"
        data-testid="size-and-shape-controls"
      >
        <div className="text-zinc-200 font-semibold text-[11px]">Size and shape</div>

        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between text-[11px]">
            <label htmlFor={maxHId} className="text-zinc-300">
              Tallest pillar
            </label>
            <span className="text-zinc-200 font-semibold tabular-nums" data-testid="max-height-value">
              {Math.round(tallestTarget)} u
            </span>
          </div>
          <input
            id={maxHId}
            data-testid="max-height-slider"
            type="range"
            min={10}
            max={200}
            step={1}
            value={tallestTarget}
            onChange={(e) => onPatchConfig({ maxPillarHeight: parseFloat(e.target.value) })}
            className="w-full accent-[#dc2626] cursor-pointer"
          />
        </div>

        {showShapeSlider && (
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[11px]">
              <label htmlFor={rcSlenderId} className="text-zinc-300">
                {plan.mode === 'proportionalGrowth'
                  ? 'Shape (tallest H/W)'
                  : plan.mode === 'wallMode'
                    ? 'Shape (base H/W)'
                    : 'Shape (H/W)'}
              </label>
              <span
                className="text-sky-300 font-semibold tabular-nums"
                data-testid="slenderness-target-value"
              >
                {shapeTarget.toFixed(1)}
              </span>
            </div>
            <input
              id={rcSlenderId}
              data-testid="slenderness-target-slider"
              type="range"
              min={1.5}
              max={8.0}
              step={0.1}
              value={shapeTarget}
              onChange={(e) =>
                onPatchConfig({ realComparisonSlendernessTarget: parseFloat(e.target.value) })
              }
              className="w-full accent-sky-400 cursor-pointer"
            />
            <div className="flex justify-between text-[9px] text-zinc-500">
              <span>Wide</span>
              <span>Tall</span>
            </div>
          </div>
        )}

        <div
          data-testid="shape-hw-readout"
          className="text-[10px] text-zinc-400 tabular-nums border-t border-zinc-800/70 pt-1.5"
        >
          Median H/W <span className="text-zinc-200 font-semibold">{hwStats.median.toFixed(1)}</span>{' '}
          - smallest <span className="text-zinc-200 font-semibold">{hwStats.smallest.toFixed(1)}</span>{' '}
          - tallest <span className="text-zinc-200 font-semibold">{hwStats.tallest.toFixed(1)}</span>
        </div>
      </div>

      {/* 4. MODE OPTIONS */}
      {(plan.mode === 'fixedStep' || plan.mode === 'growingStep') && (
        <div
          className="bg-[#09090b] border border-zinc-800/80 rounded-lg p-2.5 flex flex-col gap-2.5"
          data-testid="step-mode-options"
        >
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[11px]">
              <label htmlFor={stepStartId} className="text-zinc-300">
                Start height
              </label>
              <span
                className="text-zinc-200 font-semibold tabular-nums"
                data-testid="step-start-pct-value"
              >
                {Math.round(stepStartPct)}%
              </span>
            </div>
            <input
              id={stepStartId}
              data-testid="step-start-pct-slider"
              type="range"
              min={5}
              max={60}
              step={1}
              value={stepStartPct}
              onChange={(e) => onPatchConfig({ stepStartPct: parseFloat(e.target.value) })}
              className="w-full accent-[#dc2626] cursor-pointer"
            />
          </div>

          {plan.mode === 'growingStep' && (
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-[11px]">
                <label htmlFor={stepGrowthId} className="text-zinc-300">
                  Growth per pillar
                </label>
                <span
                  className="text-zinc-200 font-semibold tabular-nums"
                  data-testid="step-growth-pct-value"
                >
                  {Math.round(stepGrowthPct)}%
                </span>
              </div>
              <input
                id={stepGrowthId}
                data-testid="step-growth-pct-slider"
                type="range"
                min={0}
                max={40}
                step={1}
                value={stepGrowthPct}
                onChange={(e) => onPatchConfig({ stepGrowthPct: parseFloat(e.target.value) })}
                className="w-full accent-[#dc2626] cursor-pointer"
              />
            </div>
          )}
        </div>
      )}

      {plan.mode === 'doublingRows' && (
        <div
          className="bg-[#09090b] border border-zinc-800/80 rounded-lg p-2.5 flex flex-col gap-2.5"
          data-testid="doubling-rows-options"
        >
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[11px]">
              <label htmlFor={doublingRowSizeId} className="text-zinc-300">
                Pillars per row
              </label>
              <span
                className="text-zinc-200 font-semibold tabular-nums"
                data-testid="doubling-row-size-value"
              >
                {doublingRowSize}
              </span>
            </div>
            <input
              id={doublingRowSizeId}
              data-testid="doubling-row-size-slider"
              type="range"
              min={2}
              max={12}
              step={1}
              value={doublingRowSize}
              onChange={(e) => onPatchConfig({ doublingRowSize: parseInt(e.target.value, 10) })}
              className="w-full accent-[#dc2626] cursor-pointer"
            />
          </div>

          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[11px]">
              <label htmlFor={doublingRowFactorId} className="text-zinc-300">
                Width factor per row
              </label>
              <span
                className="text-sky-300 font-semibold tabular-nums"
                data-testid="doubling-row-factor-value"
              >
                {doublingRowWidthFactor.toFixed(2)}×
              </span>
            </div>
            <input
              id={doublingRowFactorId}
              data-testid="doubling-row-factor-slider"
              type="range"
              min={1.2}
              max={3.0}
              step={0.05}
              value={doublingRowWidthFactor}
              onChange={(e) =>
                onPatchConfig({ doublingRowWidthFactor: parseFloat(e.target.value) })
              }
              className="w-full accent-sky-400 cursor-pointer"
            />
          </div>

          {plan.doublingRowsGuardTriggered && plan.doublingRowsGuardNote && (
            <div
              data-testid="doubling-rows-guard-note"
              className="text-[10px] text-amber-300/90 bg-amber-950/35 border border-amber-800/50 rounded px-2 py-1 leading-snug"
            >
              {plan.doublingRowsGuardNote}
            </div>
          )}
        </div>
      )}

      {plan.mode === 'proportionalGrowth' && (
        <div
          className="bg-[#09090b] border border-zinc-800/80 rounded-lg p-2.5 flex flex-col gap-2"
          data-testid="proportional-growth-options"
        >
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[11px]">
              <label htmlFor={propGrowthId} className="text-zinc-300">
                Width follows height
              </label>
              <span
                className="text-sky-300 font-semibold tabular-nums"
                data-testid="proportional-growth-value"
              >
                {proportionalGrowthExp.toFixed(2)}
              </span>
            </div>
            <input
              id={propGrowthId}
              data-testid="proportional-growth-slider"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={proportionalGrowthExp}
              onChange={(e) =>
                onPatchConfig({ proportionalGrowthExp: parseFloat(e.target.value) })
              }
              className="w-full accent-sky-400 cursor-pointer"
            />
            <div className="flex justify-between text-[9px] text-zinc-500">
              <span>Same footprint (0)</span>
              <span>Uniform H/W (1)</span>
            </div>
          </div>
        </div>
      )}

      {plan.mode === 'equalHeightSlabs' && (
        <div
          className="bg-[#09090b] border border-zinc-800/80 rounded-lg p-2.5 flex flex-col gap-2"
          data-testid="equal-slab-options"
        >
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[11px]">
              <label htmlFor={slabHeightId} className="text-zinc-300">
                Slab height
              </label>
              <span
                className="text-zinc-200 font-semibold tabular-nums"
                data-testid="equal-slab-height-value"
              >
                {equalSlabHeightRatio.toFixed(2)}× ({plan.tallestHeight.toFixed(1)} u)
              </span>
            </div>
            <input
              id={slabHeightId}
              data-testid="equal-slab-height-slider"
              type="range"
              min={0.05}
              max={0.6}
              step={0.01}
              value={equalSlabHeightRatio}
              onChange={(e) =>
                onPatchConfig({ equalSlabHeightRatio: parseFloat(e.target.value) })
              }
              className="w-full accent-[#dc2626] cursor-pointer"
            />
          </div>
        </div>
      )}

      {plan.mode === 'wallMode' && (
        <div
          className="bg-[#09090b] border border-zinc-800/80 rounded-lg p-2.5 flex flex-col gap-2"
          data-testid="wall-mode-options"
        >
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[11px]">
              <label htmlFor={wallMaxDepthId} className="text-zinc-300">
                Max depth
              </label>
              <span
                className="text-zinc-200 font-semibold tabular-nums"
                data-testid="wall-max-depth-value"
              >
                {Math.round(wallMaxDepth)} u
              </span>
            </div>
            <input
              id={wallMaxDepthId}
              data-testid="wall-max-depth-slider"
              type="range"
              min={6}
              max={120}
              step={1}
              value={wallMaxDepth}
              onChange={(e) => onPatchConfig({ wallMaxDepth: parseFloat(e.target.value) })}
              className="w-full accent-[#dc2626] cursor-pointer"
            />
          </div>
        </div>
      )}

      {plan.mode === 'magnitudeTiers' && (
        <div
          className="bg-[#09090b] border border-zinc-800/80 rounded-lg p-2.5 flex items-center justify-between gap-2 text-[11px]"
          data-testid="magnitude-tiers-options"
        >
          <label htmlFor="tpl-magnitude-tier-lines" className="text-zinc-300 cursor-pointer">
            Show tier boundaries
          </label>
          <input
            id="tpl-magnitude-tier-lines"
            data-testid="show-magnitude-tier-lines-toggle"
            type="checkbox"
            checked={plan.showMagnitudeTierLines}
            onChange={(e) => onPatchConfig({ showMagnitudeTierLines: e.target.checked })}
            className="w-3.5 h-3.5 accent-sky-400 cursor-pointer"
          />
        </div>
      )}

      {/* 5. DIFFERENCES */}
      <div
        className="bg-[#09090b] border border-zinc-800/80 rounded-lg p-2.5 flex flex-col gap-2.5"
        data-testid="pillar-multipliers-controls"
      >
        <div className="text-zinc-200 font-semibold text-[11px]">Differences</div>

        <div className="flex flex-col gap-1">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <label htmlFor={heightMultId} className="text-zinc-300">
              Height multiplier
            </label>
            <div className="flex items-center gap-1.5">
              <span
                data-testid="height-multiplier-value"
                className="text-amber-300 font-semibold tabular-nums"
              >
                {plan.heightMultiplier.toFixed(2)}×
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
            min={0.1}
            max={20}
            step={0.05}
            value={Math.min(20, Math.max(0.1, plan.heightMultiplier))}
            onChange={(e) => onPatchConfig({ heightMultiplier: parseFloat(e.target.value) })}
            className="w-full accent-amber-400 cursor-pointer"
          />
          <div className="flex justify-between text-[9px] text-zinc-500 tabular-nums">
            <span>0.1×</span>
            <span>20×</span>
          </div>
        </div>

        {showMinGapSlider && (
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[11px]">
              <label htmlFor={minGapId} className="text-zinc-300">
                Min gap between neighbours
              </label>
              <span
                data-testid="min-neighbour-gap-value"
                className="text-zinc-200 font-semibold tabular-nums"
              >
                {Math.round(minNeighbourGapPct)}%
              </span>
            </div>
            <input
              id={minGapId}
              data-testid="min-neighbour-gap-slider"
              type="range"
              min={0}
              max={25}
              step={1}
              value={minNeighbourGapPct}
              onChange={(e) => onPatchConfig({ minNeighbourGapPct: parseFloat(e.target.value) })}
              className="w-full accent-amber-400 cursor-pointer"
            />
          </div>
        )}
      </div>

      {/* 6. BOTTOM TOGGLES */}
      <div className="flex flex-col gap-1.5 text-[11px]">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="tpl-step-line" className="text-zinc-300 cursor-pointer">
            Show step line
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

        <div className="flex items-center justify-between gap-2">
          <label htmlFor="tpl-ratio-labels" className="text-zinc-300 cursor-pointer">
            Show ratio labels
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
      </div>
    </div>
  );
};
