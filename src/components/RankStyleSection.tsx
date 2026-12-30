import React, { useId } from 'react';
import { Hash } from 'lucide-react';
import type { RankColorModeId, RankNumberStyleId, VideoTemplateConfig } from '../types/template';
import {
  DEFAULT_RANK_NUMBER_SIZE_FRAC,
  DEFAULT_RANK_NUMBER_STYLE,
  DEFAULT_RANK_STYLE,
  resolveRankStyleSettings,
} from '../engine/rankColors';
import { resolveTextStyleSettings, TEXT_STYLE_OPTIONS } from '../engine/pillarLabels';

interface RankStyleSectionProps {
  config: VideoTemplateConfig;
  onPatchConfig: (patch: Partial<VideoTemplateConfig>) => void;
}

export const RankStyleSection: React.FC<RankStyleSectionProps> = ({
  config,
  onPatchConfig,
}) => {
  const settings = resolveRankStyleSettings(config);
  const textCfg = resolveTextStyleSettings(config);
  const activeTextStyleLabel =
    TEXT_STYLE_OPTIONS.find((opt) => opt.id === textCfg.style)?.label ?? 'Classic';
  const styleId = useId();
  const modeId = useId();
  const outThickId = useId();
  const sizeFracId = useId();
  const glowId = useId();

  const isDirty =
    settings.style !== DEFAULT_RANK_NUMBER_STYLE ||
    Math.abs(settings.sizeFrac - DEFAULT_RANK_NUMBER_SIZE_FRAC) > 0.004 ||
    settings.colorMode !== DEFAULT_RANK_STYLE.colorMode ||
    settings.singleColor.toLowerCase() !== DEFAULT_RANK_STYLE.singleColor ||
    settings.firstColor.toLowerCase() !== DEFAULT_RANK_STYLE.firstColor ||
    settings.secondColor.toLowerCase() !== DEFAULT_RANK_STYLE.secondColor ||
    settings.thirdColor.toLowerCase() !== DEFAULT_RANK_STYLE.thirdColor ||
    settings.othersColor.toLowerCase() !== DEFAULT_RANK_STYLE.othersColor ||
    settings.outlineColor.toLowerCase() !== DEFAULT_RANK_STYLE.outlineColor ||
    Math.abs(settings.outlineThickness - DEFAULT_RANK_STYLE.outlineThickness) > 0.005 ||
    settings.glowStrength !== DEFAULT_RANK_STYLE.glowStrength ||
    textCfg.hasCustomRankColor;

  return (
    <div
      className="border-t border-zinc-800 pt-3 flex flex-col gap-3"
      data-testid="rank-style-section"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-zinc-200 font-semibold">
          <Hash className="w-3.5 h-3.5 text-[#ffd43b]" />
          <span>Rank Numbers</span>
        </div>
        {isDirty && (
          <button
            type="button"
            data-testid="reset-rank-style-btn"
            onClick={() =>
              onPatchConfig({
                rankNumberStyle: DEFAULT_RANK_NUMBER_STYLE,
                rankNumberSizeFrac: DEFAULT_RANK_NUMBER_SIZE_FRAC,
                rankColorMode: DEFAULT_RANK_STYLE.colorMode,
                rankSingleColor: DEFAULT_RANK_STYLE.singleColor,
                rankCustomColors: {
                  first: DEFAULT_RANK_STYLE.firstColor,
                  second: DEFAULT_RANK_STYLE.secondColor,
                  third: DEFAULT_RANK_STYLE.thirdColor,
                  others: DEFAULT_RANK_STYLE.othersColor,
                },
                rankOutlineColor: DEFAULT_RANK_STYLE.outlineColor,
                rankOutlineThickness: DEFAULT_RANK_STYLE.outlineThickness,
                rankSizeScale: DEFAULT_RANK_STYLE.sizeScale,
                rankGlowStrength: DEFAULT_RANK_STYLE.glowStrength,
                textRankColor: undefined,
              })
            }
            className="text-[10px] text-zinc-400 hover:text-white px-1.5 py-0.5 rounded border border-zinc-800 bg-[#09090b]"
          >
            Reset
          </button>
        )}
      </div>

      <div>
        <label htmlFor={styleId} className="text-zinc-400 font-medium block mb-1">
          Rank number style
        </label>
        <select
          id={styleId}
          data-testid="rank-number-style-select"
          value={settings.style}
          onChange={(e) => onPatchConfig({ rankNumberStyle: e.target.value as RankNumberStyleId })}
          className="w-full bg-[#09090b] border border-zinc-800 rounded-lg px-2.5 py-1.5 text-zinc-100 focus:outline-none focus:border-zinc-500"
        >
          <option value="top3d">3D on top</option>
          <option value="off">Off</option>
        </select>
      </div>

      <div className="flex items-center justify-between gap-2 text-[11px] bg-[#09090b]/60 border border-zinc-800/80 rounded-lg px-2.5 py-2">
        <div className="flex flex-col">
          <span className="text-zinc-300 font-medium">Rank number colour</span>
          {textCfg.isPremium && (
            <span className="text-[10px] text-zinc-500">
              Text style: {activeTextStyleLabel}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <input
            type="color"
            aria-label="Rank number colour override"
            data-testid="rank-override-color-picker"
            value={textCfg.rankColor}
            onChange={(e) => onPatchConfig({ textRankColor: e.target.value })}
            className="w-7 h-6 rounded border border-zinc-800 bg-[#09090b] cursor-pointer p-0.5"
          />
          <button
            type="button"
            data-testid="rank-override-color-reset"
            disabled={!textCfg.hasCustomRankColor}
            onClick={() => onPatchConfig({ textRankColor: undefined })}
            className={`text-[10px] px-1.5 py-0.5 rounded border ${
              textCfg.hasCustomRankColor
                ? 'border-zinc-700 text-zinc-200 hover:text-white bg-zinc-900 cursor-pointer'
                : 'border-zinc-800/60 text-zinc-600 bg-transparent cursor-default'
            }`}
          >
            Reset
          </button>
        </div>
      </div>

      <div>
        <label htmlFor={modeId} className="text-zinc-400 font-medium block mb-1">
          Rank Colour Mode
        </label>
        <select
          id={modeId}
          data-testid="rank-color-mode-select"
          value={settings.colorMode}
          onChange={(e) => onPatchConfig({ rankColorMode: e.target.value as RankColorModeId })}
          className="w-full bg-[#09090b] border border-zinc-800 rounded-lg px-2.5 py-1.5 text-zinc-100 focus:outline-none focus:border-zinc-500"
        >
          <option value="autoByRank">Auto by rank (#1 Gold, #2 Silver, #3 Bronze)</option>
          <option value="contrastAware">Contrast-aware auto (Sky adaptive)</option>
          <option value="matchPillar">Match pillar colour</option>
          <option value="singleColor">Single colour</option>
        </select>
      </div>

      {settings.colorMode === 'singleColor' && (
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="text-zinc-300 font-medium">All Ranks Colour</span>
          <input
            type="color"
            aria-label="Single rank colour"
            data-testid="rank-single-color-picker"
            value={settings.singleColor}
            onChange={(e) => onPatchConfig({ rankSingleColor: e.target.value })}
            className="w-8 h-7 rounded border border-zinc-800 bg-[#09090b] cursor-pointer p-0.5"
          />
        </div>
      )}

      {settings.colorMode === 'autoByRank' && (
        <div className="grid grid-cols-4 gap-1.5 bg-[#09090b] border border-zinc-800 rounded-lg p-2">
          {(
            [
              { key: 'first', label: '#1', val: settings.firstColor },
              { key: 'second', label: '#2', val: settings.secondColor },
              { key: 'third', label: '#3', val: settings.thirdColor },
              { key: 'others', label: '#4+', val: settings.othersColor },
            ] as const
          ).map((item) => (
            <label
              key={item.key}
              className="flex flex-col items-center gap-1 text-[10px] text-zinc-400 cursor-pointer"
            >
              <span className="font-semibold text-zinc-300">{item.label}</span>
              <input
                type="color"
                aria-label={`Rank ${item.label} colour`}
                data-testid={`rank-color-${item.key}`}
                value={item.val}
                onChange={(e) =>
                  onPatchConfig({
                    rankCustomColors: {
                      ...config.rankCustomColors,
                      [item.key]: e.target.value,
                    },
                  })
                }
                className="w-full h-6 rounded border border-zinc-800 bg-[#09090b] cursor-pointer p-0.5"
              />
            </label>
          ))}
        </div>
      )}

      <div className="grid grid-cols-[1fr_auto] gap-3 items-center">
        <div>
          <div className="flex items-center justify-between text-[11px] mb-1">
            <label htmlFor={outThickId} className="text-zinc-300 font-medium">
              Outline Thickness
            </label>
            <span className="text-zinc-200 font-semibold tabular-nums" data-testid="rank-outline-val">
              {Math.round(settings.outlineThickness * 100)}%
            </span>
          </div>
          <input
            id={outThickId}
            data-testid="rank-outline-slider"
            type="range"
            min={0}
            max={20}
            step={1}
            value={Math.round(settings.outlineThickness * 100)}
            onChange={(e) =>
              onPatchConfig({ rankOutlineThickness: parseInt(e.target.value, 10) / 100 })
            }
            className="w-full accent-[#dc2626] cursor-pointer"
          />
        </div>

        <label className="flex flex-col items-center gap-1 text-[10px] text-zinc-400">
          <span>Outline</span>
          <input
            type="color"
            aria-label="Rank outline colour"
            data-testid="rank-outline-color-picker"
            value={settings.outlineColor}
            onChange={(e) => onPatchConfig({ rankOutlineColor: e.target.value })}
            className="w-8 h-7 rounded border border-zinc-800 bg-[#09090b] cursor-pointer p-0.5"
          />
        </label>
      </div>

      <div>
        <div className="flex items-center justify-between text-[11px] mb-1">
          <label htmlFor={sizeFracId} className="text-zinc-300 font-medium">
            Rank number size
          </label>
          <span className="text-zinc-200 font-semibold tabular-nums" data-testid="rank-size-val">
            {settings.sizeFrac.toFixed(2)}× W
          </span>
        </div>
        <input
          id={sizeFracId}
          data-testid="rank-number-size-slider"
          type="range"
          min={0.15}
          max={0.5}
          step={0.01}
          value={settings.sizeFrac}
          onChange={(e) => onPatchConfig({ rankNumberSizeFrac: parseFloat(e.target.value) })}
          className="w-full accent-[#dc2626] cursor-pointer"
        />
        <div className="flex justify-between text-[9px] text-zinc-500 tabular-nums mt-0.5">
          <span>0.15× W</span>
          <span>0.50× W</span>
        </div>
      </div>

      <div>
        <div className="flex items-center justify-between text-[11px] mb-1">
          <label htmlFor={glowId} className="text-zinc-300 font-medium">
            Rank Glow Strength
          </label>
          <span className="text-zinc-200 font-semibold tabular-nums" data-testid="rank-glow-val">
            {settings.glowStrength}%
          </span>
        </div>
        <input
          id={glowId}
          data-testid="rank-glow-slider"
          type="range"
          min={0}
          max={100}
          step={5}
          value={settings.glowStrength}
          onChange={(e) => onPatchConfig({ rankGlowStrength: parseInt(e.target.value, 10) })}
          className="w-full accent-[#dc2626] cursor-pointer"
        />
      </div>
    </div>
  );
};
