import React, { useId } from 'react';
import { Type } from 'lucide-react';
import type {
  InfoCardCorner,
  PillarLabelLayoutId,
  TextBackgroundStyleId,
  TextStyleId,
  VideoTemplateConfig,
} from '../types/template';
import {
  DEFAULT_INFO_CARD_CORNER,
  DEFAULT_INFO_CARD_ENABLED,
  DEFAULT_PILLAR_LABEL_LAYOUT,
  DEFAULT_SHOW_VERIFIED_BADGE,
  DEFAULT_TEXT_BACKGROUND_STYLE,
  DEFAULT_TEXT_STYLE,
  INFO_CARD_CORNER_OPTIONS,
  normalizeInfoCardCorner,
  normalizePillarLabelLayout,
  PILLAR_LABEL_LAYOUT_OPTIONS,
  resolveTextBackgroundSettings,
  resolveTextStyleSettings,
  TEXT_BACKGROUND_OPTIONS,
  TEXT_STYLE_OPTIONS,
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
  const premiumToggleId = useId();
  const textStyleId = useId();
  const matchPillarId = useId();
  const metalnessId = useId();
  const roughnessId = useId();
  const bevelId = useId();
  const shadowId = useId();
  const outlineThickId = useId();
  const textBgStyleId = useId();
  const textBgOpacityId = useId();
  const textBgPaddingId = useId();
  const textBgRadiusId = useId();
  const infoToggleId = useId();
  const verifiedToggleId = useId();

  const labelLayout: PillarLabelLayoutId = normalizePillarLabelLayout(
    config.pillarLabelLayout
  );
  const infoCardEnabled = Boolean(config.infoCardEnabled ?? DEFAULT_INFO_CARD_ENABLED);
  const infoCardCorner: InfoCardCorner = normalizeInfoCardCorner(config.infoCardCorner);
  const showVerifiedBadge = Boolean(config.showVerifiedBadge ?? DEFAULT_SHOW_VERIFIED_BADGE);
  const textCfg = resolveTextStyleSettings(config);
  const textBgCfg = resolveTextBackgroundSettings(config);

  const hasTextCustomizations =
    textCfg.style !== DEFAULT_TEXT_STYLE ||
    config.textPremiumEnabled !== undefined ||
    textCfg.matchPillarColor ||
    textCfg.hasCustomValueColor ||
    textCfg.hasCustomNameColor ||
    textCfg.hasCustomUnitColor ||
    textCfg.hasCustomRankColor ||
    textCfg.hasCustomOutlineColor ||
    config.textMetalness !== undefined ||
    config.textRoughness !== undefined ||
    config.textBevelSize !== undefined ||
    config.textShadowStrength !== undefined ||
    config.textOutlineThickness !== undefined ||
    textBgCfg.style !== DEFAULT_TEXT_BACKGROUND_STYLE ||
    textBgCfg.hasCustomColor ||
    textBgCfg.hasCustomBorderColor ||
    config.textBackgroundOpacity !== undefined ||
    config.textBackgroundPadding !== undefined ||
    config.textBackgroundRadius !== undefined;

  const isDirty =
    labelLayout !== DEFAULT_PILLAR_LABEL_LAYOUT ||
    infoCardEnabled !== DEFAULT_INFO_CARD_ENABLED ||
    infoCardCorner !== DEFAULT_INFO_CARD_CORNER ||
    showVerifiedBadge !== DEFAULT_SHOW_VERIFIED_BADGE ||
    hasTextCustomizations;

  const handleTogglePremium = (checked: boolean) => {
    if (checked) {
      onPatchConfig({
        textPremiumEnabled: true,
        textStyle: textCfg.lastPremiumStyle,
        textMetalness: undefined,
        textRoughness: undefined,
        textBevelSize: undefined,
        textShadowStrength: undefined,
        textOutlineThickness: undefined,
      });
    } else {
      onPatchConfig({
        textPremiumEnabled: false,
        textStyle: 'classic',
        textLastPremiumStyle: textCfg.isPremium
          ? (textCfg.style as Exclude<TextStyleId, 'classic'>)
          : textCfg.lastPremiumStyle,
        textMetalness: undefined,
        textRoughness: undefined,
        textBevelSize: undefined,
        textShadowStrength: undefined,
        textOutlineThickness: undefined,
      });
    }
  };

  const handleSelectTextStyle = (next: TextStyleId) => {
    if (next === 'classic') {
      onPatchConfig({
        textStyle: 'classic',
        textPremiumEnabled: false,
        textLastPremiumStyle: textCfg.isPremium
          ? (textCfg.style as Exclude<TextStyleId, 'classic'>)
          : textCfg.lastPremiumStyle,
        textMetalness: undefined,
        textRoughness: undefined,
        textBevelSize: undefined,
        textShadowStrength: undefined,
        textOutlineThickness: undefined,
      });
    } else {
      onPatchConfig({
        textStyle: next,
        textPremiumEnabled: true,
        textLastPremiumStyle: next,
        textMetalness: undefined,
        textRoughness: undefined,
        textBevelSize: undefined,
        textShadowStrength: undefined,
        textOutlineThickness: undefined,
      });
    }
  };

  const colorPickers: readonly {
    key: 'textValueColor' | 'textNameColor' | 'textUnitColor' | 'textRankColor' | 'textOutlineColor';
    label: string;
    value: string;
    isCustom: boolean;
    testId: string;
  }[] = [
    {
      key: 'textValueColor',
      label: 'Value number colour',
      value: textCfg.valueColor,
      isCustom: textCfg.hasCustomValueColor,
      testId: 'text-value-color',
    },
    {
      key: 'textNameColor',
      label: 'Name colour',
      value: textCfg.nameColor,
      isCustom: textCfg.hasCustomNameColor,
      testId: 'text-name-color',
    },
    {
      key: 'textUnitColor',
      label: 'Unit text colour',
      value: textCfg.unitColor,
      isCustom: textCfg.hasCustomUnitColor,
      testId: 'text-unit-color',
    },
    {
      key: 'textRankColor',
      label: 'Rank number colour',
      value: textCfg.rankColor,
      isCustom: textCfg.hasCustomRankColor,
      testId: 'text-rank-color',
    },
    {
      key: 'textOutlineColor',
      label: 'Outline / edge colour',
      value: textCfg.outlineColor,
      isCustom: textCfg.hasCustomOutlineColor,
      testId: 'text-outline-color',
    },
  ];

  const sliders: readonly {
    id: string;
    key:
      | 'textMetalness'
      | 'textRoughness'
      | 'textBevelSize'
      | 'textShadowStrength'
      | 'textOutlineThickness';
    label: string;
    value: number;
    min: number;
    max: number;
    testId: string;
    zeroNote?: string;
  }[] = [
    {
      id: metalnessId,
      key: 'textMetalness',
      label: 'Metalness',
      value: textCfg.metalness,
      min: 0,
      max: 100,
      testId: 'text-metalness-slider',
    },
    {
      id: roughnessId,
      key: 'textRoughness',
      label: 'Roughness',
      value: textCfg.roughness,
      min: 4,
      max: 100,
      testId: 'text-roughness-slider',
    },
    {
      id: bevelId,
      key: 'textBevelSize',
      label: 'Bevel size',
      value: textCfg.bevelSize,
      min: 0,
      max: 100,
      testId: 'text-bevel-slider',
    },
    {
      id: shadowId,
      key: 'textShadowStrength',
      label: 'Shadow strength',
      value: textCfg.shadowStrength,
      min: 0,
      max: 100,
      testId: 'text-shadow-slider',
    },
    {
      id: outlineThickId,
      key: 'textOutlineThickness',
      label: 'Outline thickness',
      value: textCfg.outlineThickness,
      min: 0,
      max: 100,
      testId: 'text-outline-thickness-slider',
      zeroNote: '0% removes outline',
    },
  ];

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
                textStyle: DEFAULT_TEXT_STYLE,
                textPremiumEnabled: undefined,
                textValueColor: undefined,
                textNameColor: undefined,
                textUnitColor: undefined,
                textRankColor: undefined,
                textOutlineColor: undefined,
                textMatchPillarColor: undefined,
                textMetalness: undefined,
                textRoughness: undefined,
                textBevelSize: undefined,
                textShadowStrength: undefined,
                textOutlineThickness: undefined,
                textBackgroundStyle: DEFAULT_TEXT_BACKGROUND_STYLE,
                textBackgroundColor: undefined,
                textBackgroundBorderColor: undefined,
                textBackgroundOpacity: undefined,
                textBackgroundPadding: undefined,
                textBackgroundRadius: undefined,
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

      <div className="border border-zinc-800/80 rounded-lg p-2.5 bg-[#09090b]/60 flex flex-col gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor={premiumToggleId}
            className="text-zinc-200 font-medium cursor-pointer"
          >
            Premium text
          </label>
          <input
            id={premiumToggleId}
            data-testid="premium-text-toggle"
            type="checkbox"
            checked={textCfg.isPremium}
            onChange={(e) => handleTogglePremium(e.target.checked)}
            className="w-4 h-4 accent-[#d4af37] cursor-pointer"
          />
        </div>

        <div>
          <label htmlFor={textStyleId} className="text-zinc-400 font-medium block mb-1">
            Text style
          </label>
          <select
            id={textStyleId}
            data-testid="text-style-select"
            value={textCfg.style}
            onChange={(e) => handleSelectTextStyle(e.target.value as TextStyleId)}
            className="w-full bg-[#09090b] border border-zinc-800 rounded-lg px-2.5 py-1.5 text-zinc-100 focus:outline-none focus:border-zinc-500"
          >
            {TEXT_STYLE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor={matchPillarId}
            className="text-zinc-300 text-[11px] font-medium cursor-pointer"
          >
            Match pillar colour
          </label>
          <input
            id={matchPillarId}
            data-testid="text-match-pillar-toggle"
            type="checkbox"
            checked={textCfg.matchPillarColor}
            onChange={(e) => onPatchConfig({ textMatchPillarColor: e.target.checked })}
            className="w-4 h-4 accent-[#d4af37] cursor-pointer"
          />
        </div>

        <div className="flex flex-col gap-1.5 border-t border-zinc-800/70 pt-2">
          {colorPickers.map((cp) => (
            <div key={cp.key} className="flex items-center justify-between gap-2 text-[11px]">
              <span className="text-zinc-300">{cp.label}</span>
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  aria-label={cp.label}
                  data-testid={`${cp.testId}-picker`}
                  value={cp.value}
                  onChange={(e) => onPatchConfig({ [cp.key]: e.target.value })}
                  className="w-7 h-6 rounded border border-zinc-800 bg-[#09090b] cursor-pointer p-0.5"
                />
                <button
                  type="button"
                  data-testid={`${cp.testId}-reset`}
                  disabled={!cp.isCustom}
                  onClick={() => onPatchConfig({ [cp.key]: undefined })}
                  className={`text-[10px] px-1.5 py-0.5 rounded border ${
                    cp.isCustom
                      ? 'border-zinc-700 text-zinc-200 hover:text-white bg-zinc-900 cursor-pointer'
                      : 'border-zinc-800/60 text-zinc-600 bg-transparent cursor-default'
                  }`}
                >
                  Reset
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-2 border-t border-zinc-800/70 pt-2">
          {sliders.map((sl) => {
            const pct = Math.round(sl.value * 100);
            return (
              <div key={sl.key}>
                <div className="flex items-center justify-between text-[11px] mb-0.5">
                  <label htmlFor={sl.id} className="text-zinc-300 font-medium">
                    {sl.label}
                  </label>
                  <span className="text-zinc-200 font-semibold tabular-nums">
                    {pct}%
                  </span>
                </div>
                <input
                  id={sl.id}
                  data-testid={sl.testId}
                  type="range"
                  min={sl.min}
                  max={sl.max}
                  step={1}
                  value={pct}
                  onChange={(e) =>
                    onPatchConfig({ [sl.key]: parseInt(e.target.value, 10) / 100 })
                  }
                  className="w-full accent-[#d4af37] cursor-pointer"
                />
                {sl.zeroNote && pct === 0 && (
                  <p className="text-[10px] text-zinc-500 mt-0.5">{sl.zeroNote}</p>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div
        className="border border-zinc-800/80 rounded-lg p-2.5 bg-[#09090b]/60 flex flex-col gap-2.5"
        data-testid="text-background-controls"
      >
        <div>
          <label htmlFor={textBgStyleId} className="text-zinc-400 font-medium block mb-1">
            Text background
          </label>
          <select
            id={textBgStyleId}
            data-testid="text-background-style-select"
            value={textBgCfg.style}
            onChange={(e) =>
              onPatchConfig({
                textBackgroundStyle: e.target.value as TextBackgroundStyleId,
                textBackgroundOpacity: undefined,
                textBackgroundPadding: undefined,
                textBackgroundRadius: undefined,
              })
            }
            className="w-full bg-[#09090b] border border-zinc-800 rounded-lg px-2.5 py-1.5 text-zinc-100 focus:outline-none focus:border-zinc-500"
          >
            {TEXT_BACKGROUND_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {textBgCfg.enabled && (
          <>
            <div className="flex flex-col gap-1.5 border-t border-zinc-800/70 pt-2">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="text-zinc-300">Background colour</span>
                <div className="flex items-center gap-1.5">
                  <input
                    type="color"
                    aria-label="Text background colour"
                    data-testid="text-bg-color-picker"
                    value={textBgCfg.color}
                    onChange={(e) => onPatchConfig({ textBackgroundColor: e.target.value })}
                    className="w-7 h-6 rounded border border-zinc-800 bg-[#09090b] cursor-pointer p-0.5"
                  />
                  <button
                    type="button"
                    data-testid="text-bg-color-reset"
                    disabled={!textBgCfg.hasCustomColor}
                    onClick={() => onPatchConfig({ textBackgroundColor: undefined })}
                    className={`text-[10px] px-1.5 py-0.5 rounded border ${
                      textBgCfg.hasCustomColor
                        ? 'border-zinc-700 text-zinc-200 hover:text-white bg-zinc-900 cursor-pointer'
                        : 'border-zinc-800/60 text-zinc-600 bg-transparent cursor-default'
                    }`}
                  >
                    Reset
                  </button>
                </div>
              </div>

              {(textBgCfg.style === 'boxed' ||
                textBgCfg.style === 'translucent' ||
                textBgCfg.style === 'banner') && (
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-zinc-300">
                    {textBgCfg.style === 'banner' ? 'Accent lines' : 'Border colour'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="color"
                      aria-label="Text background border colour"
                      data-testid="text-bg-border-color-picker"
                      value={textBgCfg.borderColor}
                      onChange={(e) => onPatchConfig({ textBackgroundBorderColor: e.target.value })}
                      className="w-7 h-6 rounded border border-zinc-800 bg-[#09090b] cursor-pointer p-0.5"
                    />
                    <button
                      type="button"
                      data-testid="text-bg-border-color-reset"
                      disabled={!textBgCfg.hasCustomBorderColor}
                      onClick={() => onPatchConfig({ textBackgroundBorderColor: undefined })}
                      className={`text-[10px] px-1.5 py-0.5 rounded border ${
                        textBgCfg.hasCustomBorderColor
                          ? 'border-zinc-700 text-zinc-200 hover:text-white bg-zinc-900 cursor-pointer'
                          : 'border-zinc-800/60 text-zinc-600 bg-transparent cursor-default'
                      }`}
                    >
                      Reset
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-2 border-t border-zinc-800/70 pt-2">
              <div>
                <div className="flex items-center justify-between text-[11px] mb-0.5">
                  <label htmlFor={textBgOpacityId} className="text-zinc-300 font-medium">
                    Opacity
                  </label>
                  <span className="text-zinc-200 font-semibold tabular-nums">
                    {Math.round(textBgCfg.opacity * 100)}%
                  </span>
                </div>
                <input
                  id={textBgOpacityId}
                  data-testid="text-bg-opacity-slider"
                  type="range"
                  min={10}
                  max={100}
                  step={1}
                  value={Math.round(textBgCfg.opacity * 100)}
                  onChange={(e) =>
                    onPatchConfig({ textBackgroundOpacity: parseInt(e.target.value, 10) / 100 })
                  }
                  className="w-full accent-[#d4af37] cursor-pointer"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-[11px] mb-0.5">
                  <label htmlFor={textBgPaddingId} className="text-zinc-300 font-medium">
                    Padding
                  </label>
                  <span className="text-zinc-200 font-semibold tabular-nums">
                    {Math.round(textBgCfg.padding * 100)}%
                  </span>
                </div>
                <input
                  id={textBgPaddingId}
                  data-testid="text-bg-padding-slider"
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={Math.round(textBgCfg.padding * 100)}
                  onChange={(e) =>
                    onPatchConfig({ textBackgroundPadding: parseInt(e.target.value, 10) / 100 })
                  }
                  className="w-full accent-[#d4af37] cursor-pointer"
                />
              </div>

              {textBgCfg.style !== 'banner' && textBgCfg.style !== 'gradient' && (
                <div>
                  <div className="flex items-center justify-between text-[11px] mb-0.5">
                    <label htmlFor={textBgRadiusId} className="text-zinc-300 font-medium">
                      Corner radius
                    </label>
                    <span className="text-zinc-200 font-semibold tabular-nums">
                      {Math.round(textBgCfg.radius * 100)}%
                    </span>
                  </div>
                  <input
                    id={textBgRadiusId}
                    data-testid="text-bg-radius-slider"
                    type="range"
                    min={0}
                    max={100}
                    step={1}
                    value={Math.round(textBgCfg.radius * 100)}
                    onChange={(e) =>
                      onPatchConfig({ textBackgroundRadius: parseInt(e.target.value, 10) / 100 })
                    }
                    className="w-full accent-[#d4af37] cursor-pointer"
                  />
                </div>
              )}
            </div>
          </>
        )}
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
