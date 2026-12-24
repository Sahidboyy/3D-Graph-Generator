import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ChevronDown, CloudSun, Upload } from 'lucide-react';
import type { SkyModeId, VideoTemplateConfig } from '../types/template';
import { resolveEffectiveLook } from '../engine/lookStyles';
import {
  DEFAULT_SKY_BRIGHTNESS,
  SKY_MODES,
  evaluateSkyReadability,
  resolveEffectiveSky,
  type SkyModeDef,
} from '../engine/skyModes';

interface SkyModeSectionProps {
  config: VideoTemplateConfig;
  onPatchConfig: (patch: Partial<VideoTemplateConfig>) => void;
}

function SkyThumbSvg({ def }: { def: SkyModeDef }) {
  const uid = useId().replace(/:/g, '');
  return (
    <svg
      viewBox="0 0 44 28"
      width={44}
      height={28}
      className="rounded border border-zinc-700/80 shrink-0 block overflow-hidden"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`skygrad-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={def.zenith} />
          <stop offset="55%" stopColor={def.mid} />
          <stop offset="100%" stopColor={def.horizon} />
        </linearGradient>
      </defs>
      <rect x="0" y="0" width="44" height="28" fill={`url(#skygrad-${uid})`} />
      {def.starIntensity > 0 && (
        <g fill="#ffffff" opacity="0.9">
          <circle cx="8" cy="6" r="0.8" />
          <circle cx="17" cy="4" r="0.6" />
          <circle cx="29" cy="7" r="0.9" />
          <circle cx="38" cy="5" r="0.7" />
          <circle cx="12" cy="14" r="0.6" />
          <circle cx="23" cy="12" r="0.7" />
        </g>
      )}
      {def.moonIntensity > 0 && <circle cx="33" cy="9" r="3.2" fill="#f8fafc" />}
      {def.planetIntensity > 0 && (
        <g>
          <ellipse
            cx="31"
            cy="12"
            rx="7"
            ry="2"
            fill="none"
            stroke="#93c5fd"
            strokeWidth="1"
            transform="rotate(-16 31 12)"
          />
          <circle cx="31" cy="12" r="3.6" fill="#60a5fa" />
        </g>
      )}
      {def.defaultCloudAmount > 10 && def.cloudStyle === 'cirrus' && (
        <g stroke={def.cloudLit} strokeLinecap="round" opacity="0.8">
          <line x1="5" y1="10" x2="21" y2="8.5" strokeWidth="1.2" />
          <line x1="20" y1="13" x2="38" y2="11.5" strokeWidth="1.1" />
          <line x1="8" y1="16" x2="24" y2="15" strokeWidth="0.9" opacity="0.65" />
        </g>
      )}
      {def.defaultCloudAmount > 10 && def.cloudStyle === 'altocumulus' && (
        <g fill={def.cloudLit} opacity="0.82">
          <ellipse cx="9" cy="11" rx="4.5" ry="1.8" />
          <ellipse cx="21" cy="9.5" rx="5" ry="1.9" />
          <ellipse cx="34" cy="12" rx="4.5" ry="1.7" />
          <ellipse cx="14" cy="17.5" rx="6" ry="2.2" />
          <ellipse cx="30" cy="18.5" rx="5.5" ry="2.1" />
        </g>
      )}
      {def.defaultCloudAmount > 10 && def.cloudStyle === 'hazy' && (
        <g fill={def.cloudLit} opacity="0.52">
          <rect x="0" y="19" width="44" height="9" />
          <ellipse cx="18" cy="16" rx="14" ry="2.1" opacity="0.6" />
        </g>
      )}
      {def.defaultCloudAmount > 10 &&
        def.cloudStyle !== 'cirrus' &&
        def.cloudStyle !== 'altocumulus' &&
        def.cloudStyle !== 'hazy' && (
          <g fill={def.cloudLit} opacity={def.cloudStyle === 'dramatic' ? '0.92' : '0.8'}>
            <ellipse cx="13" cy={def.cloudStyle === 'dramatic' ? 16 : 18} rx="8" ry={def.cloudStyle === 'dramatic' ? 4.2 : 3.2} />
            <ellipse cx="29" cy={def.cloudStyle === 'dramatic' ? 17.5 : 20} rx="9.5" ry={def.cloudStyle === 'dramatic' ? 4.0 : 3} />
          </g>
        )}
    </svg>
  );
}

export const SkyModeSection: React.FC<SkyModeSectionProps> = ({
  config,
  onPatchConfig,
}) => {
  const look = resolveEffectiveLook(config);
  const sky = useMemo(() => resolveEffectiveSky(config, look.floorDef), [config, look.floorDef]);
  const readability = useMemo(
    () => evaluateSkyReadability(sky, look.floorStyle, look.pillarStyle),
    [sky, look.floorStyle, look.pillarStyle]
  );

  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const brightId = useId();
  const cloudId = useId();
  const [uploadError, setUploadError] = useState('');

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const handleSelectSky = (id: SkyModeId) => {
    const def = SKY_MODES.find((s) => s.id === id);
    onPatchConfig({
      skyMode: id,
      cloudAmount: def ? def.defaultCloudAmount : sky.cloudAmountPct,
    });
    setOpen(false);
  };

  const handleUploadCustomSky = (file: File) => {
    setUploadError('');
    const isHdr = file.name.toLowerCase().endsWith('.hdr');
    if (!isHdr && !file.type.startsWith('image/')) {
      setUploadError('Please upload an equirectangular image (PNG/JPG/WebP) or .hdr file.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onPatchConfig({
          skyMode: 'customImage',
          skyCustomImageUrl: reader.result,
        });
      }
    };
    reader.onerror = () => setUploadError('Could not read uploaded sky file.');
    reader.readAsDataURL(file);
  };

  return (
    <div
      ref={containerRef}
      className="border-t border-zinc-800 pt-3 flex flex-col gap-3"
      data-testid="sky-mode-section"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-zinc-200 font-semibold">
          <CloudSun className="w-3.5 h-3.5 text-[#dc2626]" />
          <span>Sky &amp; Atmosphere</span>
        </div>
        {config.skyMode && (
          <button
            type="button"
            data-testid="reset-sky-btn"
            onClick={() =>
              onPatchConfig({
                skyMode: undefined,
                skyBrightness: DEFAULT_SKY_BRIGHTNESS,
                cloudAmount: undefined,
                cloudDrift: true,
              })
            }
            className="text-[10px] text-zinc-400 hover:text-white px-1.5 py-0.5 rounded border border-zinc-800 bg-[#09090b]"
          >
            Auto
          </button>
        )}
      </div>

      {/* Sky Mode Thumbnail Dropdown */}
      <div className="relative">
        <span className="text-zinc-400 font-medium block mb-1.5">Sky</span>
        <button
          type="button"
          id="tpl-sky-mode"
          data-testid="sky-mode-trigger"
          aria-haspopup="listbox"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="w-full flex items-center justify-between gap-2.5 bg-[#09090b] hover:bg-zinc-900/90 border border-zinc-800 rounded-lg px-2.5 py-2 text-left transition-colors"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <SkyThumbSvg def={sky.def} />
            <div className="min-w-0">
              <div className="text-xs font-medium text-zinc-100 truncate">
                {sky.def.label}
              </div>
              <div className="text-[10px] text-zinc-400 truncate">{sky.def.subtitle}</div>
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform ${
              open ? 'rotate-180' : ''
            }`}
          />
        </button>

        {open && (
          <div
            role="listbox"
            aria-label="Sky Mode"
            data-testid="sky-mode-listbox"
            className="absolute z-40 left-0 right-0 mt-1 max-h-80 overflow-y-auto bg-[#121215] border border-zinc-700 rounded-xl shadow-2xl p-1 flex flex-col gap-0.5"
          >
            {(() => {
              const daylightModes = SKY_MODES.filter((s) => s.group === 'daylight');
              const otherModes = SKY_MODES.filter((s) => s.group !== 'daylight');
              const renderOption = (s: SkyModeDef) => {
                const selected = s.id === sky.mode;
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onClick={() => handleSelectSky(s.id)}
                    className={`w-full flex items-center gap-2.5 px-2 py-1.5 rounded-lg text-left transition-colors ${
                      selected
                        ? 'bg-[#dc2626]/20 text-white border border-[#dc2626]/50'
                        : 'hover:bg-zinc-800/80 text-zinc-200 border border-transparent'
                    }`}
                  >
                    <SkyThumbSvg def={s} />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium truncate">{s.label}</div>
                      <div className="text-[10px] text-zinc-400 truncate">{s.subtitle}</div>
                    </div>
                  </button>
                );
              };
              return (
                <>
                  <div className="px-2 pt-1 pb-0.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    Daylight ({daylightModes.length})
                  </div>
                  {daylightModes.map(renderOption)}
                  <div className="px-2 pt-2 pb-0.5 mt-1 border-t border-zinc-800 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    Sunset, Night &amp; Studio
                  </div>
                  {otherModes.map(renderOption)}
                </>
              );
            })()}
          </div>
        )}
      </div>

      {/* Custom Colour Gradient Pickers */}
      {sky.mode === 'customGradient' && (
        <div className="grid grid-cols-2 gap-2.5 bg-[#09090b] border border-zinc-800 rounded-lg p-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-zinc-300">Top Zenith</span>
            <input
              aria-label="Sky custom top color"
              data-testid="sky-custom-top-color"
              type="color"
              value={config.skyCustomTopColor || sky.def.zenith}
              onChange={(e) => onPatchConfig({ skyCustomTopColor: e.target.value })}
              className="w-7 h-7 rounded border border-zinc-700 bg-transparent cursor-pointer"
            />
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-zinc-300">Horizon</span>
            <input
              aria-label="Sky custom bottom color"
              data-testid="sky-custom-bottom-color"
              type="color"
              value={config.skyCustomBottomColor || sky.def.horizon}
              onChange={(e) => onPatchConfig({ skyCustomBottomColor: e.target.value })}
              className="w-7 h-7 rounded border border-zinc-700 bg-transparent cursor-pointer"
            />
          </div>
        </div>
      )}

      {/* Custom Image / HDRI Upload */}
      {sky.mode === 'customImage' && (
        <div className="flex flex-col gap-1.5 bg-[#09090b] border border-zinc-800 rounded-lg p-2.5">
          <label className="bg-[#18181c] hover:bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 flex items-center justify-center gap-2 cursor-pointer text-zinc-200 font-medium">
            <Upload className="w-3.5 h-3.5" />
            <span>{config.skyCustomImageUrl ? 'Replace Sky / HDRI File' : 'Upload Sky Image / .HDR'}</span>
            <input
              data-testid="sky-custom-file-input"
              type="file"
              accept="image/*,.hdr"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleUploadCustomSky(file);
              }}
            />
          </label>
          {uploadError && <span className="text-[10px] text-red-400">{uploadError}</span>}
        </div>
      )}

      {/* Sky Brightness Slider */}
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between text-[11px]">
          <label htmlFor={brightId} className="text-zinc-300 font-medium">
            Sky Brightness
          </label>
          <span className="text-zinc-200 font-semibold tabular-nums" data-testid="sky-brightness-value">
            {sky.brightnessPct}%
          </span>
        </div>
        <input
          id={brightId}
          data-testid="sky-brightness-slider"
          type="range"
          min={30}
          max={180}
          step={5}
          value={sky.brightnessPct}
          onChange={(e) => onPatchConfig({ skyBrightness: Number(e.target.value) })}
          className="w-full accent-[#dc2626] cursor-pointer"
        />
      </div>

      {/* Cloud Amount Slider */}
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between text-[11px]">
          <label htmlFor={cloudId} className="text-zinc-300 font-medium">
            Cloud Amount
          </label>
          <span className="text-zinc-200 font-semibold tabular-nums" data-testid="cloud-amount-value">
            {sky.cloudAmountPct}%
          </span>
        </div>
        <input
          id={cloudId}
          data-testid="cloud-amount-slider"
          type="range"
          min={0}
          max={100}
          step={5}
          value={sky.cloudAmountPct}
          onChange={(e) => onPatchConfig({ cloudAmount: Number(e.target.value) })}
          className="w-full accent-[#dc2626] cursor-pointer"
        />
      </div>

      {/* Deterministic Slow Cloud Drift Toggle */}
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <label htmlFor="tpl-cloud-drift" className="text-zinc-300 cursor-pointer">
          Slow cloud drift
        </label>
        <input
          id="tpl-cloud-drift"
          data-testid="cloud-drift-toggle"
          type="checkbox"
          checked={sky.cloudDrift}
          onChange={(e) => onPatchConfig({ cloudDrift: e.target.checked })}
          className="w-3.5 h-3.5 accent-[#dc2626] cursor-pointer"
        />
      </div>

      {/* Readability Warning */}
      {readability.level === 'warning' && (
        <div
          data-testid="sky-readability-warning"
          className="rounded-lg border border-amber-700/60 bg-amber-950/35 px-2.5 py-1.5 flex items-center gap-1.5 text-[11px] text-amber-200"
        >
          <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span>{readability.message}</span>
        </div>
      )}
    </div>
  );
};
