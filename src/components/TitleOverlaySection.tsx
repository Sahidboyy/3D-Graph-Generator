import React, { useId } from 'react';
import { Type } from 'lucide-react';
import type { TitlePositionId, VideoTemplateConfig } from '../types/template';
import { DEFAULT_TITLE_OVERLAY, resolveTitleOverlaySettings } from '../engine/titleOverlay';

interface TitleOverlaySectionProps {
  config: VideoTemplateConfig;
  onPatchConfig: (patch: Partial<VideoTemplateConfig>) => void;
}

export const TitleOverlaySection: React.FC<TitleOverlaySectionProps> = ({
  config,
  onPatchConfig,
}) => {
  const settings = resolveTitleOverlaySettings(config);
  const durId = useId();
  const sizeId = useId();
  const subId = useId();
  const colorId = useId();

  const isDirty =
    Math.abs(settings.introDuration - DEFAULT_TITLE_OVERLAY.introDuration) > 0.05 ||
    settings.showPersistentPill !== DEFAULT_TITLE_OVERLAY.showPersistentPill ||
    settings.position !== DEFAULT_TITLE_OVERLAY.position ||
    Math.abs(settings.sizeScale - DEFAULT_TITLE_OVERLAY.sizeScale) > 0.04 ||
    settings.textColor.toLowerCase() !== DEFAULT_TITLE_OVERLAY.textColor ||
    settings.subtitle !== DEFAULT_TITLE_OVERLAY.subtitle;

  return (
    <div
      className="border-t border-zinc-800 pt-3 flex flex-col gap-3"
      data-testid="title-overlay-section"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-zinc-200 font-semibold">
          <Type className="w-3.5 h-3.5 text-[#dc2626]" />
          <span>Title Card & Pill</span>
        </div>
        {isDirty && (
          <button
            type="button"
            data-testid="reset-title-overlay-btn"
            onClick={() =>
              onPatchConfig({
                titleIntroDuration: DEFAULT_TITLE_OVERLAY.introDuration,
                showPersistentTitlePill: DEFAULT_TITLE_OVERLAY.showPersistentPill,
                titlePosition: DEFAULT_TITLE_OVERLAY.position,
                titleSizeScale: DEFAULT_TITLE_OVERLAY.sizeScale,
                titleTextColor: DEFAULT_TITLE_OVERLAY.textColor,
                titleSubtitle: '',
              })
            }
            className="text-[10px] text-zinc-400 hover:text-white px-1.5 py-0.5 rounded border border-zinc-800 bg-[#09090b]"
          >
            Reset
          </button>
        )}
      </div>

      <div>
        <label htmlFor={subId} className="text-zinc-400 font-medium block mb-1">
          Subtitle (optional)
        </label>
        <input
          id={subId}
          data-testid="title-subtitle-input"
          value={config.titleSubtitle ?? ''}
          onChange={(e) => onPatchConfig({ titleSubtitle: e.target.value })}
          placeholder="e.g. 2026 GLOBAL RANKING"
          className="w-full bg-[#09090b] border border-zinc-800 rounded-lg px-2.5 py-1.5 text-zinc-100 focus:outline-none focus:border-zinc-500"
        />
      </div>

      <div>
        <div className="flex items-center justify-between text-[11px] mb-1">
          <label htmlFor={durId} className="text-zinc-300 font-medium">
            Intro Card Duration
          </label>
          <span className="text-zinc-200 font-semibold tabular-nums" data-testid="title-intro-dur-val">
            {settings.introDuration.toFixed(1)}s
          </span>
        </div>
        <input
          id={durId}
          data-testid="title-intro-dur-slider"
          type="range"
          min={0}
          max={6}
          step={0.2}
          value={settings.introDuration}
          onChange={(e) => onPatchConfig({ titleIntroDuration: parseFloat(e.target.value) })}
          className="w-full accent-[#dc2626] cursor-pointer"
        />
      </div>

      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="text-zinc-300 font-medium">Show Persistent Title Pill</span>
        <input
          type="checkbox"
          aria-label="Show persistent title pill"
          data-testid="title-persistent-toggle"
          checked={settings.showPersistentPill}
          onChange={(e) => onPatchConfig({ showPersistentTitlePill: e.target.checked })}
          className="w-4 h-4 accent-[#dc2626] cursor-pointer"
        />
      </div>

      <div>
        <span className="text-zinc-400 font-medium block mb-1.5">Pill Position</span>
        <div
          role="group"
          aria-label="Title pill position"
          className="grid grid-cols-3 gap-1 bg-[#09090b] p-1 rounded-lg border border-zinc-800"
        >
          {(
            [
              { id: 'topLeft', label: 'Left' },
              { id: 'topCenter', label: 'Centre' },
              { id: 'topRight', label: 'Right' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              data-testid={`title-pos-${opt.id}`}
              aria-pressed={settings.position === opt.id}
              onClick={() => onPatchConfig({ titlePosition: opt.id as TitlePositionId })}
              className={`py-1 px-2 rounded-md text-[11px] font-medium transition-colors ${
                settings.position === opt.id
                  ? 'bg-[#dc2626] text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-[1fr_auto] gap-3 items-center">
        <div>
          <div className="flex items-center justify-between text-[11px] mb-1">
            <label htmlFor={sizeId} className="text-zinc-300 font-medium">
              Title Size
            </label>
            <span className="text-zinc-200 font-semibold tabular-nums" data-testid="title-size-val">
              {Math.round(settings.sizeScale * 100)}%
            </span>
          </div>
          <input
            id={sizeId}
            data-testid="title-size-slider"
            type="range"
            min={0.6}
            max={1.6}
            step={0.05}
            value={settings.sizeScale}
            onChange={(e) => onPatchConfig({ titleSizeScale: parseFloat(e.target.value) })}
            className="w-full accent-[#dc2626] cursor-pointer"
          />
        </div>

        <label className="flex flex-col items-center gap-1 text-[10px] text-zinc-400" htmlFor={colorId}>
          <span>Colour</span>
          <input
            id={colorId}
            data-testid="title-color-picker"
            type="color"
            value={settings.textColor}
            onChange={(e) => onPatchConfig({ titleTextColor: e.target.value })}
            className="w-8 h-8 rounded border border-zinc-800 bg-[#09090b] cursor-pointer p-0.5"
          />
        </label>
      </div>
    </div>
  );
};
