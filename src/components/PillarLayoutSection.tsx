import React, { useId, useMemo } from 'react';
import { LayoutGrid } from 'lucide-react';
import type { CameraLayout, RowSplitMode, VideoTemplateConfig } from '../types/template';
import { computeAllPillarHeightPlan } from '../engine/heightModes';
import {
  buildPlacementOptionsFromConfig,
  computeAllPillarPlacements,
  computeMinimumPillarClearGap,
  isMultiRowGridLayout,
  resolvePillarLayoutSettings,
} from '../engine/pillarLayout';

interface PillarLayoutSectionProps {
  config: VideoTemplateConfig;
  onPatchConfig: (patch: Partial<VideoTemplateConfig>) => void;
}

export const PillarLayoutSection: React.FC<PillarLayoutSectionProps> = ({
  config,
  onPatchConfig,
}) => {
  const gapId = useId();
  const rowGapId = useId();
  const staggerId = useId();
  const boostId = useId();
  const splitRatioId = useId();
  const dirId = useId();

  const resolved = useMemo(() => resolvePillarLayoutSettings(config), [config]);
  const isMultiRow = isMultiRowGridLayout(resolved.layout);

  const summary = useMemo(() => {
    const plan = computeAllPillarHeightPlan(config);
    const placements = computeAllPillarPlacements(
      plan.dims,
      config.cameraLayout,
      buildPlacementOptionsFromConfig(config)
    );
    const gapReport = computeMinimumPillarClearGap(plan.dims, placements);
    const rowCounts = new Map<number, number>();
    for (const p of placements) {
      rowCounts.set(p.row, (rowCounts.get(p.row) ?? 0) + 1);
    }
    return {
      minClearGap: gapReport.minClearGap,
      rowCounts: Array.from(rowCounts.entries()).sort((a, b) => a[0] - b[0]),
    };
  }, [config]);

  return (
    <div
      className="rounded-lg border border-zinc-800/90 bg-[#09090b] p-2.5 flex flex-col gap-2.5"
      data-testid="pillar-layout-section"
    >
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor="tpl-layout"
          className="text-zinc-200 font-semibold text-[11px] flex items-center gap-1.5"
        >
          <LayoutGrid className="w-3.5 h-3.5 text-sky-400" />
          <span>Pillar Layout</span>
        </label>
        <span
          data-testid="min-clear-gap-badge"
          className="text-[10px] font-medium text-emerald-300 bg-emerald-950/50 border border-emerald-800/60 px-1.5 py-0.5 rounded tabular-nums"
          title="Minimum edge-to-edge clear gap between any two pillars"
        >
          Min clear: {summary.minClearGap.toFixed(2)}u
        </span>
      </div>

      <select
        id="tpl-layout"
        data-testid="layout-mode-select"
        value={config.cameraLayout}
        onChange={(e) => onPatchConfig({ cameraLayout: e.target.value as CameraLayout })}
        className="w-full bg-[#121215] border border-zinc-800 rounded-lg px-2.5 py-1.5 text-zinc-100 text-[11px] focus:outline-none focus:border-zinc-500"
      >
        <option value="singleRow">Single Row</option>
        <option value="twoRows">Two Rows (Real Data)</option>
        <option value="threeRows">Three Rows</option>
        <optgroup label="Legacy Layouts">
          <option value="linear">10-Per-Row Serpentine</option>
          <option value="zigzag">Zigzag Sweeps (10/Row)</option>
          <option value="serpentine">Multi-Row Parade</option>
          <option value="arc">3D Arena Arc</option>
        </optgroup>
      </select>

      {/* Gap slider (width-aware spacing) */}
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between text-[11px]">
          <label htmlFor={gapId} className="text-zinc-400">
            Gap <span className="text-zinc-500">(× avg width)</span>
          </label>
          <span className="text-zinc-200 tabular-nums font-medium">
            {resolved.pillarGapFactor.toFixed(2)}×
          </span>
        </div>
        <input
          id={gapId}
          data-testid="pillar-gap-slider"
          type="range"
          min={0.1}
          max={1.5}
          step={0.05}
          value={resolved.pillarGapFactor}
          onChange={(e) => onPatchConfig({ pillarGapFactor: parseFloat(e.target.value) })}
          className="w-full accent-sky-400"
        />
      </div>

      {isMultiRow && (
        <div className="border-t border-zinc-800/80 pt-2 flex flex-col gap-2.5">
          {/* Split vs Alternate */}
          <div className="flex flex-col gap-1">
            <span className="text-[10px] text-zinc-400 uppercase tracking-wider font-semibold">
              Row Distribution
            </span>
            <div
              role="group"
              aria-label="Row distribution mode"
              className="grid grid-cols-2 gap-1 bg-zinc-950 p-0.5 rounded-md border border-zinc-800/80 text-[10px]"
            >
              {(
                [
                  { id: 'split', label: 'Smaller Front / Larger Back' },
                  { id: 'alternate', label: 'Alternate Rows' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  data-testid={`row-split-mode-${m.id}`}
                  aria-pressed={resolved.rowSplitMode === m.id}
                  onClick={() => onPatchConfig({ rowSplitMode: m.id as RowSplitMode })}
                  className={`py-1 px-1.5 rounded font-medium transition-colors ${
                    resolved.rowSplitMode === m.id
                      ? 'bg-zinc-800 text-zinc-100'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {resolved.rowSplitMode === 'split' && (
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between text-[11px]">
                <label htmlFor={splitRatioId} className="text-zinc-400">
                  Front Row Split
                </label>
                <span className="text-zinc-200 tabular-nums font-medium">
                  {Math.round(resolved.rowSplitRatio * 100)}%
                </span>
              </div>
              <input
                id={splitRatioId}
                data-testid="row-split-ratio-slider"
                type="range"
                min={0.15}
                max={0.85}
                step={0.05}
                value={resolved.rowSplitRatio}
                onChange={(e) => onPatchConfig({ rowSplitRatio: parseFloat(e.target.value) })}
                className="w-full accent-sky-400"
              />
            </div>
          )}

          {/* Row gap */}
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[11px]">
              <label htmlFor={rowGapId} className="text-zinc-400">
                Row gap <span className="text-zinc-500">(× avg depth)</span>
              </label>
              <span className="text-zinc-200 tabular-nums font-medium">
                {resolved.rowGapFactor.toFixed(2)}×
              </span>
            </div>
            <input
              id={rowGapId}
              data-testid="row-gap-slider"
              type="range"
              min={0}
              max={1.5}
              step={0.05}
              value={resolved.rowGapFactor}
              onChange={(e) => onPatchConfig({ rowGapFactor: parseFloat(e.target.value) })}
              className="w-full accent-sky-400"
            />
          </div>

          {/* Sideways stagger */}
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[11px]">
              <label htmlFor={staggerId} className="text-zinc-400">
                Sideways stagger
              </label>
              <span className="text-zinc-200 tabular-nums font-medium">
                {resolved.rowStagger.toFixed(2)} pitch
              </span>
            </div>
            <input
              id={staggerId}
              data-testid="row-stagger-slider"
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={resolved.rowStagger}
              onChange={(e) => onPatchConfig({ rowStagger: parseFloat(e.target.value) })}
              className="w-full accent-sky-400"
            />
          </div>

          {/* Back-row scale boost */}
          <div className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-[11px]">
              <label htmlFor={boostId} className="text-zinc-400">
                Back-row scale boost
              </label>
              <span className="text-zinc-200 tabular-nums font-medium">
                {resolved.backRowScaleBoost.toFixed(2)}×
              </span>
            </div>
            <input
              id={boostId}
              data-testid="back-row-boost-slider"
              type="range"
              min={0.9}
              max={1.3}
              step={0.05}
              value={resolved.backRowScaleBoost}
              onChange={(e) => onPatchConfig({ backRowScaleBoost: parseFloat(e.target.value) })}
              className="w-full accent-sky-400"
            />
          </div>

          {/* Rows follow rank direction */}
          <label
            htmlFor={dirId}
            className="flex items-center justify-between gap-2 text-[11px] text-zinc-300 cursor-pointer select-none pt-0.5"
          >
            <span>Rows follow rank direction</span>
            <input
              id={dirId}
              data-testid="rows-follow-direction-checkbox"
              type="checkbox"
              checked={resolved.rowsFollowRankDirection}
              onChange={(e) => onPatchConfig({ rowsFollowRankDirection: e.target.checked })}
              className="accent-sky-400 w-3.5 h-3.5"
            />
          </label>

          {/* Compact row breakdown */}
          <div
            data-testid="row-breakdown-summary"
            className="text-[10px] text-zinc-400 bg-zinc-950/80 border border-zinc-800/70 rounded px-2 py-1 flex items-center justify-between gap-2 tabular-nums"
          >
            <span>
              {summary.rowCounts
                .map(([r, count]) => `Row ${r + 1}: ${count}`)
                .join(' • ')}
            </span>
            <span className="text-zinc-500">
              {resolved.rowsFollowRankDirection ? 'Same dir' : 'Serpentine'}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
