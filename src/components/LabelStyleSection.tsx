import React, { useId } from 'react';
import { Type } from 'lucide-react';
import type {
  InfoCardCorner,
  PillarLabelLayoutId,
  VideoTemplateConfig,
} from '../types/template';
import {
  DEFAULT_INFO_CARD_CORNER,
  DEFAULT_INFO_CARD_ENABLED,
  DEFAULT_PILLAR_LABEL_LAYOUT,
  DEFAULT_SHOW_VERIFIED_BADGE,
  INFO_CARD_CORNER_OPTIONS,
  normalizeInfoCardCorner,
  normalizePillarLabelLayout,
  PILLAR_LABEL_LAYOUT_OPTIONS,
} from '../engine/pillarLabels';

interface LabelStyleSectionProps {
  config: VideoTemplateConfig;
  onPatchConfig: (patch: Partial<VideoTemplateConfig>) => void;
}

export const LabelStyleSection: React.FC<LabelStyleSectionProps> = ({
  config,
  onPatchConfig,
}) => {
  const layoutId = useId();
  const infoToggleId = useId();
  const verifiedToggleId = useId();

  const labelLayout: PillarLabelLayoutId = normalizePillarLabelLayout(
    config.pillarLabelLayout
  );
  const infoCardEnabled = Boolean(config.infoCardEnabled ?? DEFAULT_INFO_CARD_ENABLED);
  const infoCardCorner: InfoCardCorner = normalizeInfoCardCorner(config.infoCardCorner);
  const showVerifiedBadge = Boolean(config.showVerifiedBadge ?? DEFAULT_SHOW_VERIFIED_BADGE);

  const isDirty =
    labelLayout !== DEFAULT_PILLAR_LABEL_LAYOUT ||
    infoCardEnabled !== DEFAULT_INFO_CARD_ENABLED ||
    infoCardCorner !== DEFAULT_INFO_CARD_CORNER ||
    showVerifiedBadge !== DEFAULT_SHOW_VERIFIED_BADGE;

  return (
    <div
      className="border-t border-zinc-800 pt-3 flex flex-col gap-3"
      data-testid="label-style-section"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-zinc-200 font-semibold">
          <Type className="w-3.5 h-3.5 text-[#ffd21f]" />
          <span>Pillar Labels &amp; Info Card</span>
        </div>
        {isDirty && (
          <button
            type="button"
            data-testid="reset-label-style-btn"
            onClick={() =>
              onPatchConfig({
                pillarLabelLayout: DEFAULT_PILLAR_LABEL_LAYOUT,
                infoCardEnabled: DEFAULT_INFO_CARD_ENABLED,
                infoCardCorner: DEFAULT_INFO_CARD_CORNER,
                showVerifiedBadge: DEFAULT_SHOW_VERIFIED_BADGE,
              })
            }
            className="text-[10px] text-zinc-400 hover:text-white px-1.5 py-0.5 rounded border border-zinc-800 bg-[#09090b]"
          >
            Reset
          </button>
        )}
      </div>

      <div>
        <label htmlFor={layoutId} className="text-zinc-400 font-medium block mb-1">
          Label layout
        </label>
        <select
          id={layoutId}
          data-testid="pillar-label-layout-select"
          value={labelLayout}
          onChange={(e) =>
            onPatchConfig({ pillarLabelLayout: e.target.value as PillarLabelLayoutId })
          }
          className="w-full bg-[#09090b] border border-zinc-800 rounded-lg px-2.5 py-1.5 text-zinc-100 focus:outline-none focus:border-zinc-500"
        >
          {PILLAR_LABEL_LAYOUT_OPTIONS.map((opt) => (
            <option key={opt.id} value={opt.id}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>

      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={verifiedToggleId}
          className="text-zinc-300 font-medium cursor-pointer"
        >
          Verified badge
        </label>
        <input
          id={verifiedToggleId}
          data-testid="verified-badge-toggle"
          type="checkbox"
          checked={showVerifiedBadge}
          onChange={(e) => onPatchConfig({ showVerifiedBadge: e.target.checked })}
          className="w-4 h-4 accent-sky-500 cursor-pointer"
        />
      </div>

      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={infoToggleId}
          className="text-zinc-300 font-medium cursor-pointer"
        >
          Info card
        </label>
        <input
          id={infoToggleId}
          data-testid="info-card-toggle"
          type="checkbox"
          checked={infoCardEnabled}
          onChange={(e) => onPatchConfig({ infoCardEnabled: e.target.checked })}
          className="w-4 h-4 accent-[#dc2626] cursor-pointer"
        />
      </div>

      {infoCardEnabled && (
        <div>
          <span className="text-zinc-400 font-medium block mb-1.5">Card corner</span>
          <div
            role="group"
            aria-label="Info card corner"
            className="grid grid-cols-2 gap-1 bg-[#09090b] p-1 rounded-lg border border-zinc-800"
          >
            {INFO_CARD_CORNER_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                data-testid={`info-card-corner-${opt.id}`}
                aria-pressed={infoCardCorner === opt.id}
                onClick={() => onPatchConfig({ infoCardCorner: opt.id })}
                className={`py-1.5 px-2 rounded-md text-[11px] font-medium transition-colors ${
                  infoCardCorner === opt.id
                    ? 'bg-[#dc2626] text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {opt.shortLabel}
              </button>
            ))}
          </div>
          <p className="text-[10px] text-zinc-500 mt-1.5">
            Slides in for 3.5 s from each item&apos;s info text in the Data tab.
          </p>
        </div>
      )}
    </div>
  );
};
