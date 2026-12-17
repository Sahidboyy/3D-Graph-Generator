import React, { useId } from 'react';
import { Flag } from 'lucide-react';
import type { FlagStyleId, VideoTemplateConfig } from '../types/template';

interface FlagStyleSectionProps {
  config: VideoTemplateConfig;
  onPatchConfig: (patch: Partial<VideoTemplateConfig>) => void;
}

export const FlagStyleSection: React.FC<FlagStyleSectionProps> = ({
  config,
  onPatchConfig,
}) => {
  const sizeScale = Math.min(3.0, Math.max(0.5, config.flagSizeScale ?? 1.0));
  const flagStyle: FlagStyleId = config.flagStyle === 'flatBanner' ? 'flatBanner' : 'wavingCloth';
  const sizeId = useId();

  return (
    <div
      className="border-t border-zinc-800 pt-3 flex flex-col gap-3"
      data-testid="flag-style-section"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-zinc-200 font-semibold">
          <Flag className="w-3.5 h-3.5 text-[#dc2626]" />
          <span>Top Rooftop Flag</span>
        </div>
        {(Math.abs(sizeScale - 1.0) > 0.05 || flagStyle !== 'wavingCloth') && (
          <button
            type="button"
            data-testid="reset-flag-style-btn"
            onClick={() => onPatchConfig({ flagSizeScale: 1.0, flagStyle: 'wavingCloth' })}
            className="text-[10px] text-zinc-400 hover:text-white px-1.5 py-0.5 rounded border border-zinc-800 bg-[#09090b]"
          >
            Reset
          </button>
        )}
      </div>

      <div>
        <div className="flex items-center justify-between text-[11px] mb-1">
          <label htmlFor={sizeId} className="text-zinc-300 font-medium">
            Flag Size
          </label>
          <span className="text-zinc-200 font-semibold tabular-nums" data-testid="flag-size-val">
            {sizeScale.toFixed(1)}x
          </span>
        </div>
        <input
          id={sizeId}
          data-testid="flag-size-slider"
          type="range"
          min={0.5}
          max={3.0}
          step={0.1}
          value={sizeScale}
          onChange={(e) => onPatchConfig({ flagSizeScale: parseFloat(e.target.value) })}
          className="w-full accent-[#dc2626] cursor-pointer"
        />
      </div>

      <div>
        <span className="text-zinc-400 font-medium block mb-1.5">Flag Style</span>
        <div
          role="group"
          aria-label="Rooftop flag style"
          className="grid grid-cols-2 gap-1 bg-[#09090b] p-1 rounded-lg border border-zinc-800"
        >
          {(
            [
              { id: 'wavingCloth', label: 'Waving Cloth' },
              { id: 'flatBanner', label: 'Flat Banner' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              data-testid={`flag-style-${opt.id}`}
              aria-pressed={flagStyle === opt.id}
              onClick={() => onPatchConfig({ flagStyle: opt.id })}
              className={`py-1.5 px-2 rounded-md text-[11px] font-medium transition-colors ${
                flagStyle === opt.id
                  ? 'bg-[#dc2626] text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
