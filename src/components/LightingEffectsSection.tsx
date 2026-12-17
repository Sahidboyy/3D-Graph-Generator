import React, { useId } from 'react';
import { AlertTriangle, Lightbulb, RotateCcw, Sun } from 'lucide-react';
import type { VideoTemplateConfig } from '../types/template';
import {
  DEFAULT_SCENE_LIGHTING_PRESET,
  SCENE_LIGHTING_PRESETS,
  SCENE_LIGHTING_PRESET_MAP,
  buildSceneLightingPresetPatch,
  evaluateLightingStyleHint,
  resolveSceneLightingSliders,
} from '../engine/lightingEffects';
import { resolveEffectiveLook } from '../engine/lookStyles';

interface LightingEffectsSectionProps {
  config: VideoTemplateConfig;
  onPatchConfig: (patch: Partial<VideoTemplateConfig>) => void;
}

interface LightingSliderRowProps {
  label: string;
  testId: string;
  value: number;
  min: number;
  max: number;
  step: number;
  formatValue: (v: number) => string;
  onChange: (nextVal: number) => void;
}

const LightingSliderRow: React.FC<LightingSliderRowProps> = ({
  label,
  testId,
  value,
  min,
  max,
  step,
  formatValue,
  onChange,
}) => {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <label htmlFor={id} className="text-zinc-300 font-medium">
          {label}
        </label>
        <span
          data-testid={`${testId}-value`}
          className="text-zinc-200 font-semibold tabular-nums"
        >
          {formatValue(value)}
        </span>
      </div>
      <input
        id={id}
        data-testid={testId}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[#dc2626] cursor-pointer"
      />
    </div>
  );
};

export const LightingEffectsSection: React.FC<LightingEffectsSectionProps> = ({
  config,
  onPatchConfig,
}) => {
  const sliders = resolveSceneLightingSliders(config);
  const look = resolveEffectiveLook(config);
  const defaultSliders = SCENE_LIGHTING_PRESET_MAP[DEFAULT_SCENE_LIGHTING_PRESET].sliders;

  const isAtGoldenHourDefault =
    sliders.lightingPreset === defaultSliders.lightingPreset &&
    Math.abs(sliders.sunAzimuth - defaultSliders.sunAzimuth) < 0.01 &&
    Math.abs(sliders.sunElevation - defaultSliders.sunElevation) < 0.01 &&
    Math.abs(sliders.sunIntensity - defaultSliders.sunIntensity) < 0.01 &&
    Math.abs(sliders.lightingWarmth - defaultSliders.lightingWarmth) < 0.01 &&
    Math.abs(sliders.shadowStrength - defaultSliders.shadowStrength) < 0.005 &&
    Math.abs(sliders.shadowSoftness - defaultSliders.shadowSoftness) < 0.01 &&
    Math.abs(sliders.hazeDensity - defaultSliders.hazeDensity) < 0.0005 &&
    Math.abs(sliders.exposure - defaultSliders.exposure) < 0.005 &&
    Math.abs(sliders.sunRaysStrength - defaultSliders.sunRaysStrength) < 0.005 &&
    Math.abs(sliders.bloomIntensity - defaultSliders.bloomIntensity) < 0.5;

  const approxShadowPct = Math.round((sliders.shadowStrength / 0.65) * 100);
  const hint = evaluateLightingStyleHint(
    approxShadowPct,
    sliders.bloomIntensity,
    look.floorStyle,
    look.pillarStyle,
    look.pillarColorMode,
    look.pillarAccentColor
  );

  return (
    <div
      className="border-t border-zinc-800 pt-3 flex flex-col gap-3"
      data-testid="lighting-effects-section"
    >
      {/* Section Header + Reset */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-zinc-200 font-semibold">
          <Sun className="w-3.5 h-3.5 text-[#dc2626]" />
          <span>Lighting &amp; Effects</span>
        </div>

        <button
          type="button"
          data-testid="reset-lighting-btn"
          disabled={isAtGoldenHourDefault}
          onClick={() => onPatchConfig(buildSceneLightingPresetPatch('goldenHour'))}
          className="px-2 py-1 rounded-md border border-zinc-800 bg-[#09090b] hover:bg-zinc-900 text-[10px] font-medium text-zinc-300 hover:text-white disabled:opacity-40 disabled:pointer-events-none flex items-center gap-1 transition-colors"
        >
          <RotateCcw className="w-3 h-3" />
          <span>Reset</span>
        </button>
      </div>

      {/* Presets Row: Golden Hour, Midday, Sunset, Overcast */}
      <div className="grid grid-cols-4 gap-1.5">
        {SCENE_LIGHTING_PRESETS.map((preset) => {
          const isActive = sliders.lightingPreset === preset.id;
          return (
            <button
              key={preset.id}
              type="button"
              data-testid={`lighting-preset-${preset.id}`}
              title={preset.subtitle}
              onClick={() => onPatchConfig(buildSceneLightingPresetPatch(preset.id))}
              className={`px-1 py-1.5 rounded-lg border text-[10.5px] font-medium text-center transition-colors leading-tight ${
                isActive
                  ? 'border-[#dc2626] bg-[#dc2626]/15 text-white'
                  : 'border-zinc-800 bg-[#09090b] text-zinc-300 hover:bg-zinc-900 hover:text-white'
              }`}
            >
              {preset.label}
            </button>
          );
        })}
      </div>

      {/* Sliders */}
      <div className="flex flex-col gap-2.5">
        <LightingSliderRow
          label="Sun Azimuth"
          testId="sun-azimuth-slider"
          value={sliders.sunAzimuth}
          min={0}
          max={360}
          step={2}
          formatValue={(v) => `${Math.round(v)}°`}
          onChange={(sunAzimuth) => onPatchConfig({ sunAzimuth })}
        />

        <LightingSliderRow
          label="Sun Elevation"
          testId="sun-elevation-slider"
          value={sliders.sunElevation}
          min={10}
          max={80}
          step={1}
          formatValue={(v) => `${Math.round(v)}°`}
          onChange={(sunElevation) => onPatchConfig({ sunElevation })}
        />

        <LightingSliderRow
          label="Sun Intensity"
          testId="sun-intensity-slider"
          value={sliders.sunIntensity}
          min={0}
          max={6}
          step={0.1}
          formatValue={(v) => v.toFixed(1)}
          onChange={(sunIntensity) => onPatchConfig({ sunIntensity })}
        />

        <LightingSliderRow
          label="Warmth"
          testId="lighting-warmth-slider"
          value={sliders.lightingWarmth}
          min={-100}
          max={100}
          step={5}
          formatValue={(v) => (v > 0 ? `+${Math.round(v)}` : `${Math.round(v)}`)}
          onChange={(lightingWarmth) => onPatchConfig({ lightingWarmth })}
        />

        <LightingSliderRow
          label="Shadow Strength"
          testId="shadow-strength-slider"
          value={sliders.shadowStrength}
          min={0}
          max={1}
          step={0.05}
          formatValue={(v) => v.toFixed(2)}
          onChange={(shadowStrength) => onPatchConfig({ shadowStrength })}
        />

        <LightingSliderRow
          label="Shadow Softness"
          testId="shadow-softness-slider"
          value={sliders.shadowSoftness}
          min={0}
          max={8}
          step={0.2}
          formatValue={(v) => v.toFixed(1)}
          onChange={(shadowSoftness) => onPatchConfig({ shadowSoftness })}
        />

        <LightingSliderRow
          label="Haze / Fog"
          testId="haze-density-slider"
          value={sliders.hazeDensity}
          min={0}
          max={0.03}
          step={0.001}
          formatValue={(v) => v.toFixed(3)}
          onChange={(hazeDensity) => onPatchConfig({ hazeDensity })}
        />

        <LightingSliderRow
          label="Exposure"
          testId="exposure-slider"
          value={sliders.exposure}
          min={0.6}
          max={1.6}
          step={0.02}
          formatValue={(v) => v.toFixed(2)}
          onChange={(exposure) => onPatchConfig({ exposure })}
        />

        <LightingSliderRow
          label="Sun Rays"
          testId="sun-rays-slider"
          value={sliders.sunRaysStrength}
          min={0}
          max={0.4}
          step={0.02}
          formatValue={(v) => v.toFixed(2)}
          onChange={(sunRaysStrength) => onPatchConfig({ sunRaysStrength })}
        />

        <LightingSliderRow
          label="Bloom Intensity"
          testId="bloom-intensity-slider"
          value={sliders.bloomIntensity}
          min={0}
          max={150}
          step={5}
          formatValue={(v) => `${Math.round(v)}%`}
          onChange={(bloomIntensity) => onPatchConfig({ bloomIntensity })}
        />
      </div>

      {/* One-line Lighting + Style Hint / Warning */}
      {hint.level !== 'ok' && hint.message && (
        <div
          data-testid="lighting-style-hint"
          className={`rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px] border ${
            hint.level === 'warning'
              ? 'border-amber-700/60 bg-amber-950/35 text-amber-200'
              : 'border-sky-800/50 bg-sky-950/30 text-sky-200'
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            {hint.level === 'warning' ? (
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            ) : (
              <Lightbulb className="w-3.5 h-3.5 text-sky-400 shrink-0" />
            )}
            <span className="truncate" title={hint.message}>
              {hint.message}
            </span>
          </div>
          {hint.suggestedPatch && hint.suggestedActionLabel && (
            <button
              type="button"
              data-testid="lighting-hint-apply-btn"
              onClick={() => onPatchConfig(hint.suggestedPatch!)}
              className={`px-2 py-0.5 rounded text-[10px] font-semibold shrink-0 whitespace-nowrap border transition-colors ${
                hint.level === 'warning'
                  ? 'bg-amber-900/50 hover:bg-amber-800/70 border-amber-600/60 text-amber-100'
                  : 'bg-sky-900/50 hover:bg-sky-800/70 border-sky-600/60 text-sky-100'
              }`}
            >
              {hint.suggestedActionLabel}
            </button>
          )}
        </div>
      )}
    </div>
  );
};
