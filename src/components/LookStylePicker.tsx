import React, { useEffect, useId, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  Palette,
  RotateCcw,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import type {
  FloorStyleId,
  PillarColorMode,
  PillarStyleId,
  VideoTemplateConfig,
} from '../types/template';
import {
  FLOOR_STYLES,
  LOOK_PRESETS,
  PILLAR_STYLES,
  buildRandomLookPatch,
  buildResetLookPatch,
  deriveSecondaryGradientHex,
  evaluateLookReadability,
  resolveEffectiveLook,
  type FloorStyleDef,
  type PillarStyleDef,
} from '../engine/lookStyles';

interface LookStylePickerProps {
  config: VideoTemplateConfig;
  onPatchConfig: (patch: Partial<VideoTemplateConfig>) => void;
}

function FloorThumbSvg({ def }: { def: FloorStyleDef }) {
  return (
    <svg
      viewBox="0 0 44 28"
      width={44}
      height={28}
      className="rounded border border-zinc-700/80 shrink-0 block overflow-hidden"
      aria-hidden="true"
    >
      {/* Sky top band */}
      <rect x="0" y="0" width="44" height="14" fill={def.skyMid} />
      <rect x="0" y="9" width="44" height="5" fill={def.skyHorizon} opacity="0.82" />
      {def.horizonCityline && (
        <path
          d="M0 14 L0 9 L5 9 L5 11 L9 11 L9 6 L14 6 L14 10 L19 10 L19 7 L24 7 L24 12 L29 12 L29 8 L35 8 L35 11 L40 11 L40 9 L44 9 L44 14 Z"
          fill="#1e293b"
          opacity="0.85"
        />
      )}

      {/* Ground bottom band */}
      <rect x="0" y="14" width="44" height="14" fill={def.baseHex} />

      {def.id === 'glossyTiles' && (
        <g stroke={def.accentHex} strokeWidth="0.8" opacity="0.85">
          <line x1="0" y1="19" x2="44" y2="19" />
          <line x1="0" y1="24" x2="44" y2="24" />
          <line x1="11" y1="14" x2="6" y2="28" />
          <line x1="22" y1="14" x2="22" y2="28" />
          <line x1="33" y1="14" x2="38" y2="28" />
        </g>
      )}

      {def.id === 'darkMirror' && (
        <g stroke="#38bdf8" strokeWidth="0.7" opacity="0.9">
          <line x1="0" y1="19" x2="44" y2="19" />
          <line x1="0" y1="24" x2="44" y2="24" />
          <line x1="12" y1="14" x2="4" y2="28" />
          <line x1="22" y1="14" x2="22" y2="28" />
          <line x1="32" y1="14" x2="40" y2="28" />
        </g>
      )}

      {def.id === 'wetConcrete' && (
        <g>
          <ellipse cx="14" cy="22" rx="7" ry="2.2" fill="#94a3b8" opacity="0.55" />
          <ellipse cx="31" cy="19" rx="6" ry="1.8" fill="#cbd5e1" opacity="0.45" />
        </g>
      )}

      {def.id === 'checkerboard' && (
        <g fill={def.secondaryHex}>
          <rect x="0" y="14" width="11" height="7" />
          <rect x="22" y="14" width="11" height="7" />
          <rect x="11" y="21" width="11" height="7" />
          <rect x="33" y="21" width="11" height="7" />
        </g>
      )}

      {def.id === 'sandDunes' && (
        <g fill="none" stroke={def.secondaryHex} strokeWidth="1.2" opacity="0.75">
          <path d="M0 18 Q11 16 22 18 T44 18" />
          <path d="M0 23 Q11 21 22 23 T44 23" />
        </g>
      )}

      {def.id === 'water' && (
        <g fill="none" stroke="#bae6fd" strokeWidth="0.9" opacity="0.8">
          <path d="M2 18 Q12 16.5 22 18 T42 18" />
          <path d="M0 23 Q11 21.5 22 23 T44 23" />
        </g>
      )}

      {def.id === 'grassField' && (
        <g>
          <rect x="11" y="14" width="11" height="14" fill={def.secondaryHex} opacity="0.7" />
          <rect x="33" y="14" width="11" height="14" fill={def.secondaryHex} opacity="0.7" />
          <line x1="0" y1="21" x2="44" y2="21" stroke="#f8fafc" strokeWidth="0.9" opacity="0.85" />
        </g>
      )}

      {def.id === 'cityRooftop' && (
        <g>
          <line x1="4" y1="22" x2="40" y2="22" stroke="#facc15" strokeWidth="1" strokeDasharray="4 3" />
          <line x1="0" y1="16" x2="44" y2="16" stroke="#e2e8f0" strokeWidth="0.7" opacity="0.6" />
        </g>
      )}

      {def.id === 'snowIce' && (
        <g stroke={def.accentHex} strokeWidth="0.8" fill="none" opacity="0.75">
          <path d="M6 16 L15 20 L12 26" />
          <path d="M28 15 L33 21 L40 24" />
        </g>
      )}

      {def.id === 'studioCyc' && (
        <rect x="0" y="12" width="44" height="5" fill={def.fogColor} opacity="0.65" />
      )}
    </svg>
  );
}

function PillarThumbSvg({ def, accent }: { def: PillarStyleDef; accent: string }) {
  const uid = useId().replace(/:/g, '');
  return (
    <svg
      viewBox="0 0 44 28"
      width={44}
      height={28}
      className="rounded border border-zinc-700/80 shrink-0 block overflow-hidden bg-[#0c1220]"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`pgrad-${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={def.id === 'boldTiles' || def.id === 'candyBlocks' ? accent : def.swatchPrimary} />
          <stop offset="100%" stopColor={def.swatchSecondary} />
        </linearGradient>
      </defs>

      {/* Left lit face & darker right depth side */}
      <polygon
        points="11,5 25,5 25,27 11,27"
        fill={`url(#pgrad-${uid})`}
        opacity={def.id === 'holographic' ? 0.84 : 1}
      />
      <polygon
        points="25,5 32,8 32,27 25,27"
        fill={def.swatchSecondary}
        opacity={def.id === 'holographic' ? 0.7 : 0.92}
      />

      {def.id === 'boldTiles' && (
        <g stroke="rgba(255,255,255,0.45)" strokeWidth="0.8">
          <line x1="11" y1="12" x2="25" y2="12" />
          <line x1="11" y1="19" x2="25" y2="19" />
          <line x1="18" y1="5" x2="18" y2="27" />
        </g>
      )}

      {def.id === 'glassSkyscraper' && (
        <g>
          <polygon points="12,6 19,6 13,26 12,26" fill="#ffffff" opacity="0.26" />
          <g stroke="#334155" strokeWidth="0.9">
            <line x1="11" y1="11" x2="25" y2="11" />
            <line x1="11" y1="17" x2="25" y2="17" />
            <line x1="11" y1="23" x2="25" y2="23" />
            <line x1="18" y1="5" x2="18" y2="27" />
          </g>
        </g>
      )}

      {def.id === 'goldBars' && (
        <g>
          <polygon points="12,6 16,6 14,26 12,26" fill="#fef9c3" opacity="0.48" />
          <rect x="13" y="9" width="10" height="15" fill="none" stroke="#92400e" strokeWidth="0.8" />
          <line x1="11" y1="16" x2="25" y2="16" stroke="#b45309" strokeWidth="0.9" />
        </g>
      )}

      {def.id === 'neonWireframe' && (
        <g fill="none" stroke={accent} strokeWidth="1.2">
          <rect x="11.5" y="5.5" width="13.5" height="21.5" />
          <polyline points="25,5.5 31.5,8.5 31.5,27 25,27" />
        </g>
      )}

      {def.id === 'brick' && (
        <g stroke="#e2d5c8" strokeWidth="0.7" opacity="0.85">
          <line x1="11" y1="10" x2="25" y2="10" />
          <line x1="11" y1="15" x2="25" y2="15" />
          <line x1="11" y1="20" x2="25" y2="20" />
          <line x1="11" y1="25" x2="25" y2="25" />
          <line x1="18" y1="5" x2="18" y2="10" />
          <line x1="15" y1="10" x2="15" y2="15" />
          <line x1="21" y1="10" x2="21" y2="15" />
          <line x1="18" y1="15" x2="18" y2="20" />
        </g>
      )}

      {def.id === 'stoneMonolith' && (
        <g>
          <rect x="12" y="6" width="12" height="20" fill="none" stroke="#475569" strokeWidth="0.8" />
          <line x1="11" y1="16" x2="25" y2="16" stroke="#0f172a" strokeWidth="0.9" />
        </g>
      )}

      {def.id === 'concreteBrutalist' && (
        <g>
          <line x1="11" y1="15" x2="25" y2="15" stroke="#64748b" strokeWidth="0.9" />
          <circle cx="14" cy="9" r="0.8" fill="#475569" />
          <circle cx="22" cy="9" r="0.8" fill="#475569" />
          <circle cx="14" cy="20" r="0.8" fill="#475569" />
          <circle cx="22" cy="20" r="0.8" fill="#475569" />
        </g>
      )}

      {def.id === 'candyBlocks' && (
        <g>
          <rect x="13" y="2.5" width="4" height="2.6" rx="0.8" fill={accent} />
          <rect x="19" y="2.5" width="4" height="2.6" rx="0.8" fill={accent} />
          <line x1="13" y1="7" x2="13" y2="25" stroke="#ffffff" strokeWidth="1.2" opacity="0.45" />
        </g>
      )}

      {def.id === 'paperCut' && (
        <g stroke="rgba(15,23,42,0.22)" strokeWidth="0.9" fill="none">
          <path d="M11 11 Q18 9 25 11" />
          <path d="M11 17 Q18 15 25 17" />
          <path d="M11 23 Q18 21 25 23" />
        </g>
      )}

      {def.id === 'holographic' && (
        <g>
          <rect x="11" y="5" width="14" height="22" fill="none" stroke="#67e8f9" strokeWidth="1" />
          <line x1="11" y1="10" x2="25" y2="10" stroke="#a5f3fc" strokeWidth="0.6" opacity="0.7" />
          <line x1="11" y1="15" x2="25" y2="15" stroke="#c4b5fd" strokeWidth="0.6" opacity="0.7" />
          <line x1="11" y1="20" x2="25" y2="20" stroke="#a5f3fc" strokeWidth="0.6" opacity="0.7" />
        </g>
      )}
    </svg>
  );
}

export const LookStylePicker: React.FC<LookStylePickerProps> = ({
  config,
  onPatchConfig,
}) => {
  const look = resolveEffectiveLook(config);
  const currentFloor = look.floorDef;
  const currentPillar = look.pillarDef;

  const [openMenu, setOpenMenu] = useState<'floor' | 'pillar' | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const reflectionId = useId();
  const accentId = useId();
  const secondaryId = useId();

  useEffect(() => {
    if (!openMenu) return;
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenu]);

  const readability = evaluateLookReadability(
    look.floorStyle,
    look.pillarStyle,
    look.pillarColorMode,
    look.pillarAccentColor,
    look.floorReflection
  );

  const handleSelectFloor = (id: FloorStyleId) => {
    const def = FLOOR_STYLES.find((f) => f.id === id);
    onPatchConfig({
      floorStyle: id,
      floorReflection: def ? def.defaultReflection : look.floorReflection,
    });
    setOpenMenu(null);
  };

  const handleSelectPillar = (id: PillarStyleId) => {
    onPatchConfig({ pillarStyle: id });
    setOpenMenu(null);
  };

  const handleColorModeChange = (mode: PillarColorMode) => {
    onPatchConfig({
      pillarColorMode: mode,
      pillarAccentColor: look.pillarAccentColor,
      pillarSecondaryColor: look.pillarSecondaryColor,
    });
  };

  return (
    <div
      ref={containerRef}
      className="border-t border-zinc-800 pt-3 flex flex-col gap-3"
      data-testid="look-style-picker"
    >
      {/* Header + Quick Presets */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-zinc-200 font-semibold">
          <Sparkles className="w-3.5 h-3.5 text-[#dc2626]" />
          <span>Scene Look &amp; Materials</span>
        </div>
        {!look.usesCustomLook && (
          <span className="text-[10px] text-amber-300 font-medium">
            Active theme overrides custom look
          </span>
        )}
      </div>

      {/* 3 Ready-Made Look Presets */}
      <div>
        <span className="text-[11px] text-zinc-400 font-medium block mb-1.5">
          Look Presets
        </span>
        <div className="grid grid-cols-3 gap-1.5">
          {LOOK_PRESETS.map((preset) => {
            const isActive =
              look.floorStyle === preset.floorStyle &&
              look.pillarStyle === preset.pillarStyle &&
              look.usesCustomLook;
            return (
              <button
                key={preset.id}
                type="button"
                data-testid={`look-preset-${preset.id}`}
                onClick={() =>
                  onPatchConfig({
                    theme: 'boldTiles',
                    floorStyle: preset.floorStyle,
                    pillarStyle: preset.pillarStyle,
                    floorReflection: preset.floorReflection,
                    pillarColorMode: preset.pillarColorMode,
                    ...(preset.pillarAccentColor
                      ? {
                          pillarAccentColor: preset.pillarAccentColor,
                          pillarSecondaryColor: deriveSecondaryGradientHex(
                            preset.pillarAccentColor
                          ),
                        }
                      : {}),
                  })
                }
                title={preset.subtitle}
                className={`px-2 py-1.5 rounded-lg border text-[11px] font-medium text-center transition-colors ${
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
      </div>

      {/* Floor Style Thumbnail Dropdown */}
      <div className="relative">
        <span className="text-zinc-400 font-medium block mb-1.5">Floor Style</span>
        <button
          type="button"
          id="tpl-floor-style"
          data-testid="floor-style-trigger"
          aria-haspopup="listbox"
          aria-expanded={openMenu === 'floor'}
          onClick={() => setOpenMenu((m) => (m === 'floor' ? null : 'floor'))}
          className="w-full flex items-center justify-between gap-2.5 bg-[#09090b] hover:bg-zinc-900/90 border border-zinc-800 rounded-lg px-2.5 py-2 text-left transition-colors"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <FloorThumbSvg def={currentFloor} />
            <div className="min-w-0">
              <div className="text-xs font-medium text-zinc-100 truncate">
                {currentFloor.label}
              </div>
              <div className="text-[10px] text-zinc-400 truncate">
                {currentFloor.subtitle}
              </div>
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform ${
              openMenu === 'floor' ? 'rotate-180' : ''
            }`}
          />
        </button>

        {openMenu === 'floor' && (
          <div
            role="listbox"
            aria-label="Floor Style"
            data-testid="floor-style-listbox"
            className="absolute left-0 right-0 z-30 mt-1 max-h-64 overflow-y-auto rounded-lg border border-zinc-700 bg-[#121215] p-1 shadow-xl"
          >
            {FLOOR_STYLES.map((f) => {
              const selected = f.id === look.floorStyle;
              return (
                <button
                  key={f.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  data-testid={`floor-option-${f.id}`}
                  onClick={() => handleSelectFloor(f.id)}
                  className={`w-full flex items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors ${
                    selected
                      ? 'bg-[#dc2626]/20 text-white'
                      : 'text-zinc-300 hover:bg-zinc-800/80 hover:text-white'
                  }`}
                >
                  <FloorThumbSvg def={f} />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium leading-tight truncate">
                      {f.label}
                    </div>
                    <div className="text-[10px] text-zinc-400 leading-tight truncate">
                      {f.subtitle}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Floor Reflection Strength Slider (0-60%) */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <label htmlFor={reflectionId} className="text-zinc-400 font-medium">
            Floor Reflection
          </label>
          <span className="text-zinc-200 font-semibold tabular-nums">
            {look.floorReflection}%
          </span>
        </div>
        <input
          id={reflectionId}
          data-testid="floor-reflection-slider"
          type="range"
          min={0}
          max={60}
          step={1}
          value={look.floorReflection}
          onChange={(e) =>
            onPatchConfig({ floorReflection: Number(e.target.value) })
          }
          className="w-full accent-[#dc2626] cursor-pointer"
        />
      </div>

      {/* Pillar Style Thumbnail Dropdown */}
      <div className="relative">
        <span className="text-zinc-400 font-medium block mb-1.5">Pillar Style</span>
        <button
          type="button"
          id="tpl-pillar-style"
          data-testid="pillar-style-trigger"
          aria-haspopup="listbox"
          aria-expanded={openMenu === 'pillar'}
          onClick={() => setOpenMenu((m) => (m === 'pillar' ? null : 'pillar'))}
          className="w-full flex items-center justify-between gap-2.5 bg-[#09090b] hover:bg-zinc-900/90 border border-zinc-800 rounded-lg px-2.5 py-2 text-left transition-colors"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <PillarThumbSvg def={currentPillar} accent={look.pillarAccentColor} />
            <div className="min-w-0">
              <div className="text-xs font-medium text-zinc-100 truncate">
                {currentPillar.label}
              </div>
              <div className="text-[10px] text-zinc-400 truncate">
                {currentPillar.subtitle}
              </div>
            </div>
          </div>
          <ChevronDown
            className={`w-4 h-4 text-zinc-400 shrink-0 transition-transform ${
              openMenu === 'pillar' ? 'rotate-180' : ''
            }`}
          />
        </button>

        {openMenu === 'pillar' && (
          <div
            role="listbox"
            aria-label="Pillar Style"
            data-testid="pillar-style-listbox"
            className="absolute left-0 right-0 z-30 mt-1 max-h-64 overflow-y-auto rounded-lg border border-zinc-700 bg-[#121215] p-1 shadow-xl"
          >
            {PILLAR_STYLES.map((p) => {
              const selected = p.id === look.pillarStyle;
              return (
                <button
                  key={p.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  data-testid={`pillar-option-${p.id}`}
                  onClick={() => handleSelectPillar(p.id)}
                  className={`w-full flex items-center gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors ${
                    selected
                      ? 'bg-[#dc2626]/20 text-white'
                      : 'text-zinc-300 hover:bg-zinc-800/80 hover:text-white'
                  }`}
                >
                  <PillarThumbSvg def={p} accent={look.pillarAccentColor} />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium leading-tight truncate">
                      {p.label}
                    </div>
                    <div className="text-[10px] text-zinc-400 leading-tight truncate">
                      {p.subtitle}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Pillar Colour Mode */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center gap-1.5 text-zinc-400 font-medium">
          <Palette className="w-3.5 h-3.5 text-zinc-400" />
          <span>Pillar Colour Mode</span>
        </div>
        <div className="grid grid-cols-3 gap-1 bg-[#09090b] border border-zinc-800 rounded-lg p-1">
          {(
            [
              { id: 'perItem', label: 'Per-Item' },
              { id: 'singleAccent', label: 'Single Accent' },
              { id: 'twoToneGradient', label: 'Two-Tone' },
            ] as const
          ).map((mode) => {
            const active = look.pillarColorMode === mode.id;
            return (
              <button
                key={mode.id}
                type="button"
                data-testid={`color-mode-${mode.id}`}
                onClick={() => handleColorModeChange(mode.id)}
                className={`py-1.5 px-1.5 rounded-md text-[11px] font-medium transition-colors ${
                  active
                    ? 'bg-[#dc2626] text-white'
                    : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/60'
                }`}
              >
                {mode.label}
              </button>
            );
          })}
        </div>

        {/* Accent & Optional Bottom Gradient Colour Pickers */}
        <div className="flex items-center justify-between gap-2 bg-[#09090b] border border-zinc-800 rounded-lg px-2.5 py-1.5">
          <label htmlFor={accentId} className="text-[11px] text-zinc-300 font-medium">
            {look.pillarColorMode === 'twoToneGradient' ? 'Top Accent' : 'Accent Colour'}
          </label>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-mono text-zinc-400 uppercase">
              {look.pillarAccentColor}
            </span>
            <input
              id={accentId}
              data-testid="pillar-accent-color-picker"
              type="color"
              value={look.pillarAccentColor}
              onChange={(e) => {
                const nextHex = e.target.value;
                onPatchConfig({
                  pillarAccentColor: nextHex,
                  ...(look.pillarColorMode === 'perItem'
                    ? {}
                    : { pillarSecondaryColor: deriveSecondaryGradientHex(nextHex) }),
                });
              }}
              className="w-7 h-6 rounded border border-zinc-700 bg-transparent cursor-pointer"
            />
          </div>
        </div>

        {look.pillarColorMode === 'twoToneGradient' && (
          <div className="flex items-center justify-between gap-2 bg-[#09090b] border border-zinc-800 rounded-lg px-2.5 py-1.5">
            <label htmlFor={secondaryId} className="text-[11px] text-zinc-300 font-medium">
              Bottom Tone
            </label>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono text-zinc-400 uppercase">
                {look.pillarSecondaryColor}
              </span>
              <input
                id={secondaryId}
                data-testid="pillar-secondary-color-picker"
                type="color"
                value={look.pillarSecondaryColor}
                onChange={(e) =>
                  onPatchConfig({ pillarSecondaryColor: e.target.value })
                }
                className="w-7 h-6 rounded border border-zinc-700 bg-transparent cursor-pointer"
              />
            </div>
          </div>
        )}
      </div>

      {/* Readability Warning + 1-Click Auto-Adjust */}
      {readability.level === 'warning' && (
        <div
          role="alert"
          data-testid="look-readability-warning"
          className="rounded-lg border border-amber-700/70 bg-amber-950/35 px-2.5 py-2 flex flex-col gap-1.5"
        >
          <div className="flex items-start gap-2 text-[11px] text-amber-200 leading-snug">
            <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
            <span>{readability.message}</span>
          </div>
          {readability.autoFixPatch && readability.autoFixLabel && (
            <button
              type="button"
              data-testid="look-readability-autofix"
              onClick={() => onPatchConfig(readability.autoFixPatch!)}
              className="self-start rounded-md bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/50 px-2 py-1 text-[11px] font-medium text-amber-100 transition-colors"
            >
              {readability.autoFixLabel}
            </button>
          )}
        </div>
      )}

      {/* Randomise Look & Reset to Default */}
      <div className="grid grid-cols-2 gap-2 pt-0.5">
        <button
          type="button"
          data-testid="randomise-look-btn"
          onClick={() =>
            onPatchConfig(buildRandomLookPatch(look.floorStyle, look.pillarStyle))
          }
          className="flex items-center justify-center gap-1.5 bg-[#18181c] hover:bg-zinc-800 border border-zinc-800 text-zinc-200 hover:text-white rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition-colors"
        >
          <Shuffle className="w-3.5 h-3.5 text-[#dc2626]" />
          <span>Randomise look</span>
        </button>
        <button
          type="button"
          data-testid="reset-look-btn"
          onClick={() => onPatchConfig(buildResetLookPatch())}
          className="flex items-center justify-center gap-1.5 bg-[#09090b] hover:bg-zinc-900 border border-zinc-800 text-zinc-300 hover:text-white rounded-lg px-2.5 py-1.5 text-[11px] font-medium transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5 text-zinc-400" />
          <span>Reset to default</span>
        </button>
      </div>
    </div>
  );
};
