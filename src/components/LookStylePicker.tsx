import React, { useEffect, useId, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  Layers,
  Palette,
  RotateCcw,
  Shuffle,
  Sparkles,
} from 'lucide-react';
import type {
  FloorStyleId,
  PillarColorMode,
  PillarGraniteVariant,
  PillarMarbleVariant,
  PillarMetalVariant,
  PillarReliefTextureId,
  PillarSolidFinish,
  PillarStyleId,
  VideoTemplateConfig,
} from '../types/template';
import {
  DEFAULT_PILLAR_RELIEF_DEPTH,
  DEFAULT_PILLAR_RELIEF_TEXTURE,
  FLOOR_STYLES,
  GRANITE_VARIANT_OPTIONS,
  LOOK_PRESETS,
  MARBLE_VARIANT_OPTIONS,
  METAL_VARIANT_OPTIONS,
  PILLAR_RELIEF_TEXTURE_OPTIONS,
  PILLAR_STYLE_CATEGORIES,
  PILLAR_STYLES,
  SOLID_FINISH_OPTIONS,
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
  const primaryStop =
    def.id === 'boldTiles' ||
    def.id === 'solidColor' ||
    def.id === 'glossyPlain' ||
    def.id === 'graniteSpeckle'
      ? accent
      : def.swatchPrimary;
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
          <stop offset="0%" stopColor={primaryStop} />
          <stop offset="100%" stopColor={def.swatchSecondary} />
        </linearGradient>
      </defs>

      {/* Left lit face & darker right depth side */}
      <polygon
        points="11,5 25,5 25,27 11,27"
        fill={`url(#pgrad-${uid})`}
        opacity={def.id === 'frostedGlass' ? 0.85 : def.id === 'pureGlass' ? 0.36 : 1}
      />
      <polygon
        points="25,5 32,8 32,27 25,27"
        fill={def.swatchSecondary}
        opacity={def.id === 'frostedGlass' ? 0.72 : def.id === 'pureGlass' ? 0.28 : 0.92}
      />

      {def.id === 'graniteSpeckle' && (
        <g>
          <circle cx="13.5" cy="9" r="0.8" fill="rgba(255,255,255,0.55)" />
          <circle cx="18.2" cy="7.8" r="0.65" fill="rgba(15,23,42,0.52)" />
          <circle cx="22.1" cy="11.2" r="0.75" fill="rgba(255,255,255,0.45)" />
          <circle cx="15.1" cy="14.5" r="0.7" fill="rgba(15,23,42,0.48)" />
          <circle cx="20.4" cy="16.8" r="0.85" fill="rgba(255,255,255,0.48)" />
          <circle cx="13.2" cy="20.4" r="0.75" fill="rgba(15,23,42,0.55)" />
          <circle cx="18.9" cy="22.2" r="0.7" fill="rgba(255,255,255,0.42)" />
          <circle cx="23.0" cy="24.5" r="0.75" fill="rgba(15,23,42,0.5)" />
        </g>
      )}

      {def.id === 'glossyPlain' && (
        <polygon points="12.2,5.5 16.4,5.5 13.8,26.5 12,26.5" fill="#ffffff" opacity="0.34" />
      )}

      {def.id === 'brushedSteel' && (
        <g>
          <rect x="11" y="5" width="14" height="3.2" fill={accent} opacity="0.92" />
          <g stroke="rgba(255,255,255,0.28)" strokeWidth="0.6">
            <line x1="11" y1="11" x2="25" y2="11" />
            <line x1="11" y1="14.5" x2="25" y2="14.5" />
            <line x1="11" y1="18" x2="25" y2="18" />
            <line x1="11" y1="21.5" x2="25" y2="21.5" />
          </g>
        </g>
      )}

      {def.id === 'moneyStack' && (
        <g>
          <g stroke="#14532d" strokeWidth="0.65" opacity="0.72">
            <line x1="11" y1="8.5" x2="25" y2="8.5" />
            <line x1="11" y1="12" x2="25" y2="12" />
            <line x1="11" y1="20" x2="25" y2="20" />
            <line x1="11" y1="23.5" x2="25" y2="23.5" />
          </g>
          <rect x="11" y="14.5" width="14" height="3.2" fill="#f3e8c4" stroke="#166534" strokeWidth="0.4" />
        </g>
      )}

      {def.id === 'grayTiles' && (
        <g stroke="#475569" strokeWidth="0.85">
          <line x1="11" y1="12" x2="25" y2="12" />
          <line x1="11" y1="19" x2="25" y2="19" />
          <line x1="18" y1="5" x2="18" y2="27" />
        </g>
      )}

      {def.id === 'solidColor' && (
        <polygon points="12.2,6 15.8,6 13.6,26 12.2,26" fill="#ffffff" opacity="0.22" />
      )}

      {def.id === 'polishedMetal' && (
        <g>
          <polygon points="12,5 17,5 14,27 11.5,27" fill="#ffffff" opacity="0.52" />
          <polygon points="20,5 22.5,5 19.5,27 17.5,27" fill="#ffffff" opacity="0.24" />
        </g>
      )}

      {def.id === 'marble' && (
        <g stroke="#64748b" strokeWidth="0.85" fill="none" opacity="0.72">
          <path d="M11 9 Q16 11 19 15 T25 22" />
          <path d="M11 19 Q17 17 24 12" />
        </g>
      )}

      {def.id === 'carbonFibre' && (
        <g stroke="#334155" strokeWidth="0.9">
          <line x1="11" y1="9" x2="15" y2="5" />
          <line x1="11" y1="15" x2="21" y2="5" />
          <line x1="11" y1="21" x2="25" y2="7" />
          <line x1="12" y1="27" x2="25" y2="14" />
          <line x1="18" y1="27" x2="25" y2="20" />
        </g>
      )}

      {def.id === 'concrete' && (
        <g>
          <line x1="11" y1="15" x2="25" y2="15" stroke="#64748b" strokeWidth="0.85" />
          <circle cx="14" cy="9" r="0.75" fill="#475569" />
          <circle cx="21" cy="10" r="0.75" fill="#475569" />
          <circle cx="15" cy="21" r="0.75" fill="#475569" />
          <circle cx="22" cy="23" r="0.75" fill="#475569" />
        </g>
      )}

      {def.id === 'frostedGlass' && (
        <g>
          <rect x="11.4" y="5.4" width="13.2" height="21.2" fill="none" stroke="#e0f2fe" strokeWidth="1" opacity="0.9" />
          <polygon points="12.5,6 17.5,6 13,26 12.2,26" fill="#ffffff" opacity="0.34" />
        </g>
      )}

      {def.id === 'neonGrid' && (
        <g fill="none" stroke={accent} strokeWidth="1.05">
          <rect x="11.5" y="5.5" width="13.5" height="21.5" />
          <line x1="11.5" y1="12.5" x2="25" y2="12.5" strokeOpacity="0.75" />
          <line x1="11.5" y1="19.5" x2="25" y2="19.5" strokeOpacity="0.75" />
          <line x1="18.2" y1="5.5" x2="18.2" y2="27" strokeOpacity="0.75" />
          <polyline points="25,5.5 31.5,8.5 31.5,27 25,27" />
        </g>
      )}

      {def.id === 'boldTiles' && (
        <g stroke="rgba(255,255,255,0.48)" strokeWidth="0.8">
          <line x1="11" y1="12" x2="25" y2="12" />
          <line x1="11" y1="19" x2="25" y2="19" />
          <line x1="18" y1="5" x2="18" y2="27" />
        </g>
      )}

      {def.id === 'goldPolished' && (
        <g>
          <polygon points="12,5 16.5,5 13.5,27 11.4,27" fill="#fef3c7" opacity="0.62" />
          <polygon points="19.5,5 22,5 19,27 17.2,27" fill="#fde68a" opacity="0.32" />
        </g>
      )}

      {def.id === 'goldHammered' && (
        <g fill="#78350f" opacity="0.28">
          <circle cx="14" cy="9" r="2.1" />
          <circle cx="20.5" cy="8.5" r="2.2" />
          <circle cx="17" cy="14" r="2.3" />
          <circle cx="13.5" cy="19.5" r="2" />
          <circle cx="21.5" cy="18.5" r="2.1" />
          <circle cx="16.5" cy="24" r="2" />
          <circle cx="22.5" cy="24.5" r="1.6" />
          <circle cx="14.5" cy="8.4" r="0.9" fill="#fef08a" opacity="0.6" />
          <circle cx="17.6" cy="13.3" r="0.9" fill="#fef08a" opacity="0.55" />
          <circle cx="22" cy="17.8" r="0.8" fill="#fef08a" opacity="0.5" />
        </g>
      )}

      {def.id === 'silverBrushed' && (
        <g stroke="#ffffff" strokeWidth="0.55" opacity="0.42">
          <line x1="11" y1="8.5" x2="25" y2="8.5" />
          <line x1="11" y1="11.5" x2="25" y2="11.5" opacity="0.6" />
          <line x1="11" y1="14.5" x2="25" y2="14.5" />
          <line x1="11" y1="17.5" x2="25" y2="17.5" opacity="0.5" />
          <line x1="11" y1="20.5" x2="25" y2="20.5" />
          <line x1="11" y1="23.5" x2="25" y2="23.5" opacity="0.6" />
        </g>
      )}

      {def.id === 'chromeMirror' && (
        <g>
          <rect x="11" y="5" width="14" height="6" fill="#e0f2fe" opacity="0.55" />
          <rect x="11" y="11" width="14" height="3.5" fill="#1e293b" opacity="0.55" />
          <rect x="11" y="14.5" width="14" height="12.5" fill="#cbd5e1" opacity="0.35" />
          <polygon points="12.2,5 15.8,5 12.8,27 11.2,27" fill="#ffffff" opacity="0.72" />
        </g>
      )}

      {def.id === 'corrugatedIron' && (
        <g>
          <line x1="13" y1="5" x2="13" y2="27" stroke="#0f172a" strokeWidth="1.2" opacity="0.38" />
          <line x1="16.5" y1="5" x2="16.5" y2="27" stroke="#0f172a" strokeWidth="1.2" opacity="0.38" />
          <line x1="20" y1="5" x2="20" y2="27" stroke="#0f172a" strokeWidth="1.2" opacity="0.38" />
          <line x1="23.5" y1="5" x2="23.5" y2="27" stroke="#0f172a" strokeWidth="1.2" opacity="0.38" />
          <line x1="14.2" y1="5" x2="14.2" y2="27" stroke="#ffffff" strokeWidth="0.6" opacity="0.35" />
          <line x1="17.7" y1="5" x2="17.7" y2="27" stroke="#ffffff" strokeWidth="0.6" opacity="0.35" />
          <line x1="21.2" y1="5" x2="21.2" y2="27" stroke="#ffffff" strokeWidth="0.6" opacity="0.35" />
        </g>
      )}

      {def.id === 'romanMarble' && (
        <g>
          <line x1="13.2" y1="5" x2="13.2" y2="27" stroke="#94a3b8" strokeWidth="1.1" opacity="0.45" />
          <line x1="16.2" y1="5" x2="16.2" y2="27" stroke="#94a3b8" strokeWidth="1.1" opacity="0.45" />
          <line x1="19.2" y1="5" x2="19.2" y2="27" stroke="#94a3b8" strokeWidth="1.1" opacity="0.45" />
          <line x1="22.2" y1="5" x2="22.2" y2="27" stroke="#94a3b8" strokeWidth="1.1" opacity="0.45" />
          <path d="M11 11 Q16 14 25 9" stroke="#94a3b8" strokeWidth="0.6" fill="none" opacity="0.45" />
        </g>
      )}

      {def.id === 'castleStone' && (
        <g stroke="#292524" strokeWidth="0.7" opacity="0.72">
          <line x1="11" y1="10" x2="25" y2="10" />
          <line x1="11" y1="16" x2="25" y2="16" />
          <line x1="11" y1="22" x2="25" y2="22" />
          <line x1="17" y1="5" x2="17" y2="10" />
          <line x1="14.5" y1="10" x2="14.5" y2="16" />
          <line x1="21" y1="10" x2="21" y2="16" />
          <line x1="18.5" y1="16" x2="18.5" y2="22" />
          <line x1="15" y1="22" x2="15" y2="27" />
        </g>
      )}

      {def.id === 'cobblestone' && (
        <g stroke="#334155" strokeWidth="0.75" fill="none" opacity="0.78">
          <rect x="11.6" y="6" width="5.2" height="4.2" rx="1.2" />
          <rect x="17.8" y="6" width="6.2" height="4.2" rx="1.2" />
          <rect x="11.6" y="11.4" width="7.2" height="4.4" rx="1.2" />
          <rect x="19.8" y="11.4" width="4.4" height="4.4" rx="1.2" />
          <rect x="11.6" y="17" width="4.8" height="4.2" rx="1.2" />
          <rect x="17.4" y="17" width="6.6" height="4.2" rx="1.2" />
          <rect x="11.6" y="22.4" width="6.8" height="3.8" rx="1.2" />
          <rect x="19.4" y="22.4" width="4.8" height="3.8" rx="1.2" />
        </g>
      )}

      {def.id === 'terracotta' && (
        <g stroke="#7c2d12" strokeWidth="0.8" opacity="0.65">
          <line x1="11" y1="12.5" x2="25" y2="12.5" />
          <line x1="11" y1="20" x2="25" y2="20" />
          <line x1="18" y1="5" x2="18" y2="27" />
        </g>
      )}

      {def.id === 'travertine' && (
        <g stroke="#a8a29e" strokeWidth="0.65" opacity="0.6">
          <line x1="11" y1="8.5" x2="25" y2="8.5" />
          <line x1="13" y1="12.5" x2="22" y2="12.5" />
          <line x1="11" y1="16" x2="25" y2="16" />
          <line x1="12" y1="20.5" x2="24" y2="20.5" />
          <line x1="14" y1="24" x2="21" y2="24" />
        </g>
      )}

      {def.id === 'mossyStone' && (
        <g>
          <g stroke="#292524" strokeWidth="0.7" opacity="0.68">
            <line x1="11" y1="11.5" x2="25" y2="11.5" />
            <line x1="11" y1="19" x2="25" y2="19" />
            <line x1="18.5" y1="5" x2="18.5" y2="11.5" />
            <line x1="15" y1="11.5" x2="15" y2="19" />
            <line x1="20" y1="19" x2="20" y2="27" />
          </g>
          <ellipse cx="14.5" cy="11.5" rx="3" ry="1.3" fill="#4d7c0f" opacity="0.78" />
          <ellipse cx="21.5" cy="19" rx="2.8" ry="1.2" fill="#65a30d" opacity="0.72" />
          <circle cx="12.5" cy="23.5" r="1.4" fill="#3f6212" opacity="0.7" />
        </g>
      )}

      {def.id === 'marbleMosaic' && (
        <g>
          <rect x="12" y="6" width="5.5" height="5.5" fill="#e2e8f0" opacity="0.75" />
          <rect x="18.5" y="6" width="5.5" height="5.5" fill="#64748b" opacity="0.65" />
          <rect x="12" y="13" width="5.5" height="5.5" fill="#475569" opacity="0.65" />
          <rect x="18.5" y="13" width="5.5" height="5.5" fill="#cbd5e1" opacity="0.75" />
          <rect x="12" y="20" width="5.5" height="5.5" fill="#f1f5f9" opacity="0.75" />
          <rect x="18.5" y="20" width="5.5" height="5.5" fill="#334155" opacity="0.65" />
        </g>
      )}

      {def.id === 'obsidian' && (
        <g>
          <polygon points="12,6 18,5 15,15 11,13" fill="#475569" opacity="0.45" />
          <polygon points="19,8 25,11 22,22 16,18" fill="#334155" opacity="0.4" />
          <line x1="12" y1="6" x2="15" y2="15" stroke="#94a3b8" strokeWidth="0.55" opacity="0.55" />
          <line x1="19" y1="8" x2="22" y2="22" stroke="#cbd5e1" strokeWidth="0.5" opacity="0.38" />
        </g>
      )}

      {def.id === 'oakWood' && (
        <g stroke="#78350f" strokeWidth="0.65" opacity="0.58">
          <line x1="15.6" y1="5" x2="15.6" y2="27" />
          <line x1="20.3" y1="5" x2="20.3" y2="27" />
          <line x1="13" y1="5" x2="13" y2="27" strokeOpacity="0.45" />
          <line x1="18" y1="5" x2="18" y2="27" strokeOpacity="0.45" />
          <line x1="22.8" y1="5" x2="22.8" y2="27" strokeOpacity="0.45" />
          <ellipse cx="18" cy="14" rx="1" ry="1.8" fill="none" strokeWidth="0.55" />
        </g>
      )}

      {def.id === 'walnutWood' && (
        <g stroke="#3e2723" strokeWidth="0.7" opacity="0.62">
          <path d="M13 5 Q14 14 12.8 27" fill="none" />
          <path d="M17.2 5 Q16.2 13 18.2 27" fill="none" />
          <path d="M21.8 5 Q23 15 21.2 27" fill="none" />
          <ellipse cx="17.2" cy="19" rx="1.2" ry="2.2" fill="none" strokeWidth="0.55" />
        </g>
      )}

      {def.id === 'darkPlanks' && (
        <g>
          <line x1="15.5" y1="5" x2="15.5" y2="27" stroke="#0c0a09" strokeWidth="0.85" opacity="0.78" />
          <line x1="20.5" y1="5" x2="20.5" y2="27" stroke="#0c0a09" strokeWidth="0.85" opacity="0.78" />
          <line x1="13" y1="5" x2="13" y2="27" stroke="#78350f" strokeWidth="0.4" opacity="0.35" />
          <line x1="18" y1="5" x2="18" y2="27" stroke="#78350f" strokeWidth="0.4" opacity="0.35" />
        </g>
      )}

      {def.id === 'parquetWood' && (
        <g stroke="#78350f" strokeWidth="0.6" opacity="0.62" fill="none">
          <path d="M11 10 L18 6 L25 10" />
          <path d="M11 15 L18 11 L25 15" />
          <path d="M11 20 L18 16 L25 20" />
          <path d="M11 25 L18 21 L25 25" />
          <line x1="18" y1="5" x2="18" y2="27" strokeWidth="0.5" />
        </g>
      )}

      {def.id === 'leather' && (
        <g fill="#451a03" opacity="0.35">
          <circle cx="13.5" cy="8.5" r="0.7" />
          <circle cx="17.5" cy="10" r="0.7" />
          <circle cx="22" cy="8" r="0.7" />
          <circle cx="14.5" cy="14" r="0.75" />
          <circle cx="19.5" cy="15.5" r="0.7" />
          <circle cx="23" cy="13.5" r="0.65" />
          <circle cx="13" cy="20.5" r="0.7" />
          <circle cx="18" cy="22" r="0.75" />
          <circle cx="22.5" cy="21" r="0.7" />
          <line x1="11.8" y1="6.5" x2="24.2" y2="6.5" stroke="#d6d3d1" strokeWidth="0.45" strokeDasharray="1.4 1.2" opacity="0.55" />
        </g>
      )}

      {def.id === 'amethystGeode' && (
        <g>
          <polygon points="12,13 15,7 18,12 15,17" fill="#c084fc" opacity="0.78" />
          <polygon points="17,11 21,6 24,13 20,16" fill="#e9d5ff" opacity="0.68" />
          <polygon points="12,21 16,15 20,22 15,26" fill="#a855f7" opacity="0.82" />
          <polygon points="18,22 22,16 25,23 21,26" fill="#d8b4fe" opacity="0.62" />
        </g>
      )}

      {def.id === 'pureGlass' && (
        <g>
          <rect x="11.3" y="5.3" width="13.4" height="21.4" fill="none" stroke="#1e293b" strokeWidth="0.9" opacity="0.85" />
          <polyline points="25,5.3 31.7,8.2 31.7,26.7 25,26.7" fill="none" stroke="#1e293b" strokeWidth="0.8" opacity="0.75" />
          <polygon points="12.5,6 16.5,6 12.8,26 11.8,26" fill="#ffffff" opacity="0.68" />
          <polygon points="19.5,6 21,6 18,26 16.8,26" fill="#bae6fd" opacity="0.42" />
        </g>
      )}

      {def.id === 'pixelCobble' && (
        <g shapeRendering="crispEdges">
          <rect x="11" y="5" width="4.6" height="4.4" fill="#9ca3af" />
          <rect x="15.6" y="5" width="4.8" height="4.4" fill="#6b7280" />
          <rect x="20.4" y="5" width="4.6" height="4.4" fill="#8b929e" />
          <rect x="11" y="9.4" width="6.5" height="4.4" fill="#52525b" />
          <rect x="17.5" y="9.4" width="7.5" height="4.4" fill="#9ca3af" />
          <rect x="11" y="13.8" width="4.6" height="4.4" fill="#737373" />
          <rect x="15.6" y="13.8" width="5.2" height="4.4" fill="#a3a3a3" />
          <rect x="20.8" y="13.8" width="4.2" height="4.4" fill="#52525b" />
          <rect x="11" y="18.2" width="7.2" height="4.4" fill="#9ca3af" />
          <rect x="18.2" y="18.2" width="6.8" height="4.4" fill="#6b7280" />
          <rect x="11" y="22.6" width="5" height="4.4" fill="#6b7280" />
          <rect x="16" y="22.6" width="4.6" height="4.4" fill="#a1a1aa" />
          <rect x="20.6" y="22.6" width="4.4" height="4.4" fill="#52525b" />
        </g>
      )}

      {def.id === 'pixelWood' && (
        <g shapeRendering="crispEdges">
          <rect x="11" y="5" width="14" height="5.5" fill="#b4814b" />
          <rect x="11" y="9.8" width="14" height="1" fill="#6d4723" />
          <rect x="11" y="10.8" width="14" height="5.2" fill="#9e6d3a" />
          <rect x="11" y="15.3" width="14" height="1" fill="#6d4723" />
          <rect x="11" y="16.3" width="14" height="5.3" fill="#be8c54" />
          <rect x="11" y="20.9" width="14" height="1" fill="#6d4723" />
          <rect x="11" y="21.9" width="14" height="5.1" fill="#a67441" />
          <rect x="17" y="5" width="1" height="4.8" fill="#6d4723" />
          <rect x="14" y="10.8" width="1" height="4.5" fill="#6d4723" />
          <rect x="21" y="16.3" width="1" height="4.6" fill="#6d4723" />
          <rect x="15.5" y="21.9" width="1" height="5.1" fill="#6d4723" />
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
  const [edgeDetailsOpen, setEdgeDetailsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const reflectionId = useId();
  const roughnessId = useId();
  const metalnessId = useId();
  const texScaleId = useId();
  const microDetailId = useId();
  const reliefTexId = useId();
  const reliefDepthId = useId();
  const accentId = useId();
  const secondaryId = useId();
  const bevelToggleId = useId();
  const bevelSizeId = useId();
  const wearToggleId = useId();
  const wearStrengthId = useId();
  const grimeToggleId = useId();
  const grimeStrengthId = useId();
  const grimeHeightId = useId();
  const topCapToggleId = useId();
  const topCapStrengthId = useId();

  const edgeBevelOn = Boolean(config.pillarEdgeBevelEnabled);
  const edgeBevelSize = config.pillarEdgeBevelSize ?? 0.8;
  const edgeWearOn = Boolean(config.pillarEdgeWearEnabled);
  const edgeWearStrength = config.pillarEdgeWearStrength ?? 45;
  const baseGrimeOn = Boolean(config.pillarBaseGrimeEnabled);
  const baseGrimeStrength = config.pillarBaseGrimeStrength ?? 45;
  const baseGrimeHeight = config.pillarBaseGrimeHeight ?? 18;
  const topCapOn = Boolean(config.pillarTopCapDetailEnabled);
  const topCapStrength = config.pillarTopCapDetailStrength ?? 55;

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
    look.floorReflection,
    look.pillarMarbleVariant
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
                    pillarRoughnessOffset: 0,
                    pillarMetalnessOffset: 0,
                    pillarTextureScale: 1.0,
                    pillarReliefTexture: DEFAULT_PILLAR_RELIEF_TEXTURE,
                    pillarReliefDepth: DEFAULT_PILLAR_RELIEF_DEPTH,
                    ...(preset.pillarMetalVariant
                      ? { pillarMetalVariant: preset.pillarMetalVariant }
                      : {}),
                    ...(preset.pillarMarbleVariant
                      ? { pillarMarbleVariant: preset.pillarMarbleVariant }
                      : {}),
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

      {/* Pillar Material Thumbnail Dropdown */}
      <div className="relative">
        <span className="text-zinc-400 font-medium block mb-1.5">Pillar Material</span>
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
            aria-label="Pillar Material"
            data-testid="pillar-style-listbox"
            className="absolute left-0 right-0 z-30 mt-1 max-h-80 overflow-y-auto rounded-lg border border-zinc-700 bg-[#121215] p-1 shadow-xl"
          >
            {PILLAR_STYLE_CATEGORIES.map((cat) => {
              const items = PILLAR_STYLES.filter((p) => p.category === cat.id);
              if (items.length === 0) return null;
              return (
                <div key={cat.id} className="mb-1.5 last:mb-0">
                  <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 sticky top-0 bg-[#121215]/95 backdrop-blur-sm border-b border-zinc-800/80 mb-0.5">
                    {cat.label}
                  </div>
                  {items.map((p) => {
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
              );
            })}
          </div>
        )}
      </div>

      {/* Material Sub-options (Granite / Finish / Metal / Marble / Brushed Accent Band) */}
      {look.pillarStyle === 'graniteSpeckle' && (
        <div>
          <span className="text-[11px] text-zinc-400 font-medium block mb-1">Granite Grain</span>
          <div className="grid grid-cols-2 gap-1 bg-[#09090b] border border-zinc-800 rounded-lg p-1">
            {GRANITE_VARIANT_OPTIONS.map((opt) => {
              const active = look.pillarGraniteVariant === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`granite-variant-${opt.id}`}
                  onClick={() => onPatchConfig({ pillarGraniteVariant: opt.id as PillarGraniteVariant })}
                  className={`py-1 px-1.5 rounded-md text-[11px] font-medium transition-colors ${
                    active
                      ? 'bg-[#dc2626] text-white'
                      : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/60'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {look.pillarStyle === 'brushedSteel' && (
        <label className="flex items-center justify-between gap-2 bg-[#09090b] border border-zinc-800 rounded-lg px-2.5 py-1.5 cursor-pointer">
          <span className="text-[11px] text-zinc-300 font-medium">Coloured top accent band</span>
          <input
            type="checkbox"
            data-testid="brushed-top-band-toggle"
            checked={look.pillarBrushedTopBand}
            onChange={(e) => onPatchConfig({ pillarBrushedTopBand: e.target.checked })}
            className="accent-[#dc2626] cursor-pointer"
          />
        </label>
      )}

      {look.pillarStyle === 'solidColor' && (
        <div>
          <span className="text-[11px] text-zinc-400 font-medium block mb-1">Surface Finish</span>
          <div className="grid grid-cols-3 gap-1 bg-[#09090b] border border-zinc-800 rounded-lg p-1">
            {SOLID_FINISH_OPTIONS.map((opt) => {
              const active = look.pillarSolidFinish === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`solid-finish-${opt.id}`}
                  onClick={() => onPatchConfig({ pillarSolidFinish: opt.id as PillarSolidFinish })}
                  className={`py-1 px-1.5 rounded-md text-[11px] font-medium transition-colors ${
                    active
                      ? 'bg-[#dc2626] text-white'
                      : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/60'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {look.pillarStyle === 'polishedMetal' && (
        <div>
          <span className="text-[11px] text-zinc-400 font-medium block mb-1">Metal Alloy</span>
          <div className="grid grid-cols-5 gap-1 bg-[#09090b] border border-zinc-800 rounded-lg p-1">
            {METAL_VARIANT_OPTIONS.map((opt) => {
              const active = look.pillarMetalVariant === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`metal-variant-${opt.id}`}
                  onClick={() => onPatchConfig({ pillarMetalVariant: opt.id as PillarMetalVariant })}
                  className={`py-1 px-1 rounded-md text-[10px] font-medium transition-colors truncate ${
                    active
                      ? 'bg-[#dc2626] text-white'
                      : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/60'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {look.pillarStyle === 'marble' && (
        <div>
          <span className="text-[11px] text-zinc-400 font-medium block mb-1">Marble Slab</span>
          <div className="grid grid-cols-2 gap-1 bg-[#09090b] border border-zinc-800 rounded-lg p-1">
            {MARBLE_VARIANT_OPTIONS.map((opt) => {
              const active = look.pillarMarbleVariant === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  data-testid={`marble-variant-${opt.id}`}
                  onClick={() => onPatchConfig({ pillarMarbleVariant: opt.id as PillarMarbleVariant })}
                  className={`py-1 px-1.5 rounded-md text-[11px] font-medium transition-colors ${
                    active
                      ? 'bg-[#dc2626] text-white'
                      : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800/60'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Collapsible Edge details */}
      <div
        className="rounded-lg border border-zinc-800 bg-[#09090b] overflow-hidden"
        data-testid="pillar-edge-details-section"
      >
        <button
          type="button"
          aria-expanded={edgeDetailsOpen}
          data-testid="pillar-edge-details-toggle"
          onClick={() => setEdgeDetailsOpen((prev) => !prev)}
          className="w-full flex items-center justify-between gap-2 px-2.5 py-2 text-left text-[11px] font-semibold text-zinc-200 hover:bg-zinc-900/80 transition-colors"
        >
          <span className="flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-sky-400" />
            <span>Edge details</span>
          </span>
          <ChevronDown
            className={`w-3.5 h-3.5 text-zinc-400 shrink-0 transition-transform ${
              edgeDetailsOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {edgeDetailsOpen && (
          <div className="border-t border-zinc-800/80 p-2.5 flex flex-col gap-2.5">
            {/* 1. Edge bevel */}
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <label
                  htmlFor={bevelToggleId}
                  className="flex items-center gap-1.5 text-zinc-300 cursor-pointer select-none"
                >
                  <input
                    id={bevelToggleId}
                    data-testid="edge-bevel-checkbox"
                    type="checkbox"
                    checked={edgeBevelOn}
                    onChange={(e) =>
                      onPatchConfig({
                        pillarEdgeBevelEnabled: e.target.checked,
                        ...(config.pillarEdgeBevelSize === undefined
                          ? { pillarEdgeBevelSize: 0.8 }
                          : {}),
                      })
                    }
                    className="accent-sky-400 w-3.5 h-3.5"
                  />
                  <span>Edge bevel</span>
                </label>
                <span className="text-zinc-200 tabular-nums font-medium">
                  {edgeBevelSize.toFixed(1)}%
                </span>
              </div>
              <input
                id={bevelSizeId}
                data-testid="edge-bevel-slider"
                aria-label="Edge bevel size"
                type="range"
                min={0.3}
                max={2.0}
                step={0.1}
                disabled={!edgeBevelOn}
                value={edgeBevelSize}
                onChange={(e) =>
                  onPatchConfig({ pillarEdgeBevelSize: parseFloat(e.target.value) })
                }
                className="w-full accent-sky-400 disabled:opacity-40"
              />
            </div>

            {/* 2. Edge wear */}
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <label
                  htmlFor={wearToggleId}
                  className="flex items-center gap-1.5 text-zinc-300 cursor-pointer select-none"
                >
                  <input
                    id={wearToggleId}
                    data-testid="edge-wear-checkbox"
                    type="checkbox"
                    checked={edgeWearOn}
                    onChange={(e) =>
                      onPatchConfig({
                        pillarEdgeWearEnabled: e.target.checked,
                        ...(config.pillarEdgeWearStrength === undefined
                          ? { pillarEdgeWearStrength: 45 }
                          : {}),
                      })
                    }
                    className="accent-sky-400 w-3.5 h-3.5"
                  />
                  <span>Edge wear</span>
                </label>
                <span className="text-zinc-200 tabular-nums font-medium">
                  {Math.round(edgeWearStrength)}%
                </span>
              </div>
              <input
                id={wearStrengthId}
                data-testid="edge-wear-slider"
                aria-label="Edge wear strength"
                type="range"
                min={0}
                max={100}
                step={5}
                disabled={!edgeWearOn}
                value={edgeWearStrength}
                onChange={(e) =>
                  onPatchConfig({ pillarEdgeWearStrength: parseFloat(e.target.value) })
                }
                className="w-full accent-sky-400 disabled:opacity-40"
              />
            </div>

            {/* 3. Base grime */}
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <label
                  htmlFor={grimeToggleId}
                  className="flex items-center gap-1.5 text-zinc-300 cursor-pointer select-none"
                >
                  <input
                    id={grimeToggleId}
                    data-testid="base-grime-checkbox"
                    type="checkbox"
                    checked={baseGrimeOn}
                    onChange={(e) =>
                      onPatchConfig({
                        pillarBaseGrimeEnabled: e.target.checked,
                        ...(config.pillarBaseGrimeStrength === undefined
                          ? { pillarBaseGrimeStrength: 45 }
                          : {}),
                        ...(config.pillarBaseGrimeHeight === undefined
                          ? { pillarBaseGrimeHeight: 18 }
                          : {}),
                      })
                    }
                    className="accent-sky-400 w-3.5 h-3.5"
                  />
                  <span>Base grime</span>
                </label>
                <span className="text-zinc-200 tabular-nums font-medium">
                  {Math.round(baseGrimeStrength)}%
                </span>
              </div>
              <input
                id={grimeStrengthId}
                data-testid="base-grime-strength-slider"
                aria-label="Base grime strength"
                type="range"
                min={0}
                max={100}
                step={5}
                disabled={!baseGrimeOn}
                value={baseGrimeStrength}
                onChange={(e) =>
                  onPatchConfig({ pillarBaseGrimeStrength: parseFloat(e.target.value) })
                }
                className="w-full accent-sky-400 disabled:opacity-40"
              />
              <div className="flex items-center justify-between text-[10px]">
                <label htmlFor={grimeHeightId} className="text-zinc-400">
                  Fade height
                </label>
                <span className="text-zinc-300 tabular-nums">{Math.round(baseGrimeHeight)}%</span>
              </div>
              <input
                id={grimeHeightId}
                data-testid="base-grime-height-slider"
                type="range"
                min={5}
                max={50}
                step={1}
                disabled={!baseGrimeOn}
                value={baseGrimeHeight}
                onChange={(e) =>
                  onPatchConfig({ pillarBaseGrimeHeight: parseFloat(e.target.value) })
                }
                className="w-full accent-sky-400 disabled:opacity-40"
              />
            </div>

            {/* 4. Top cap detail */}
            <div className="flex flex-col gap-1">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <label
                  htmlFor={topCapToggleId}
                  className="flex items-center gap-1.5 text-zinc-300 cursor-pointer select-none"
                >
                  <input
                    id={topCapToggleId}
                    data-testid="top-cap-detail-checkbox"
                    type="checkbox"
                    checked={topCapOn}
                    onChange={(e) =>
                      onPatchConfig({
                        pillarTopCapDetailEnabled: e.target.checked,
                        ...(config.pillarTopCapDetailStrength === undefined
                          ? { pillarTopCapDetailStrength: 55 }
                          : {}),
                      })
                    }
                    className="accent-sky-400 w-3.5 h-3.5"
                  />
                  <span>Top cap detail</span>
                </label>
                <span className="text-zinc-200 tabular-nums font-medium">
                  {Math.round(topCapStrength)}%
                </span>
              </div>
              <input
                id={topCapStrengthId}
                data-testid="top-cap-detail-slider"
                aria-label="Top cap detail strength"
                type="range"
                min={0}
                max={100}
                step={5}
                disabled={!topCapOn}
                value={topCapStrength}
                onChange={(e) =>
                  onPatchConfig({ pillarTopCapDetailStrength: parseFloat(e.target.value) })
                }
                className="w-full accent-sky-400 disabled:opacity-40"
              />
            </div>
          </div>
        )}
      </div>

      {/* Material Tuning Sliders: Roughness offset, Metalness offset, Texture scale */}
      <div className="flex flex-col gap-2 bg-[#09090b] border border-zinc-800 rounded-lg p-2.5">
        <div>
          <div className="flex items-center justify-between mb-0.5 text-[11px]">
            <label htmlFor={roughnessId} className="text-zinc-400 font-medium">
              Roughness Offset
            </label>
            <span className="text-zinc-200 font-semibold tabular-nums">
              {look.pillarRoughnessOffset >= 0 ? `+${look.pillarRoughnessOffset.toFixed(2)}` : look.pillarRoughnessOffset.toFixed(2)}
            </span>
          </div>
          <input
            id={roughnessId}
            data-testid="pillar-roughness-slider"
            type="range"
            min={-0.4}
            max={0.4}
            step={0.02}
            value={look.pillarRoughnessOffset}
            onChange={(e) => onPatchConfig({ pillarRoughnessOffset: Number(e.target.value) })}
            className="w-full accent-[#dc2626] cursor-pointer"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-0.5 text-[11px]">
            <label htmlFor={metalnessId} className="text-zinc-400 font-medium">
              Metalness Offset
            </label>
            <span className="text-zinc-200 font-semibold tabular-nums">
              {look.pillarMetalnessOffset >= 0 ? `+${look.pillarMetalnessOffset.toFixed(2)}` : look.pillarMetalnessOffset.toFixed(2)}
            </span>
          </div>
          <input
            id={metalnessId}
            data-testid="pillar-metalness-slider"
            type="range"
            min={-0.5}
            max={0.5}
            step={0.02}
            value={look.pillarMetalnessOffset}
            onChange={(e) => onPatchConfig({ pillarMetalnessOffset: Number(e.target.value) })}
            className="w-full accent-[#dc2626] cursor-pointer"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-0.5 text-[11px]">
            <label htmlFor={texScaleId} className="text-zinc-400 font-medium">
              Texture Scale
            </label>
            <span className="text-zinc-200 font-semibold tabular-nums">
              {look.pillarTextureScale.toFixed(2)}×
            </span>
          </div>
          <input
            id={texScaleId}
            data-testid="pillar-tex-scale-slider"
            type="range"
            min={0.4}
            max={2.5}
            step={0.05}
            value={look.pillarTextureScale}
            onChange={(e) => onPatchConfig({ pillarTextureScale: Number(e.target.value) })}
            className="w-full accent-[#dc2626] cursor-pointer"
          />
        </div>

        <div>
          <div className="flex items-center justify-between mb-0.5 text-[11px]">
            <label htmlFor={microDetailId} className="text-zinc-400 font-medium">
              Micro Detail
            </label>
            <span className="text-zinc-200 font-semibold tabular-nums" data-testid="pillar-micro-detail-value">
              {Math.round(look.pillarMicroDetail)}%
            </span>
          </div>
          <input
            id={microDetailId}
            data-testid="pillar-micro-detail-slider"
            type="range"
            min={0}
            max={100}
            step={1}
            value={look.pillarMicroDetail}
            onChange={(e) => onPatchConfig({ pillarMicroDetail: Number(e.target.value) })}
            className="w-full accent-sky-400 cursor-pointer"
          />
        </div>

        <div className="pt-1 border-t border-zinc-800/80 flex flex-col gap-2">
          <div>
            <div className="flex items-center justify-between mb-1 text-[11px]">
              <label htmlFor={reliefTexId} className="text-zinc-400 font-medium">
                3D Texture (High Mode)
              </label>
            </div>
            <select
              id={reliefTexId}
              data-testid="pillar-relief-texture-select"
              value={look.pillarReliefTexture}
              onChange={(e) =>
                onPatchConfig({ pillarReliefTexture: e.target.value as PillarReliefTextureId })
              }
              className="w-full bg-[#121215] border border-zinc-700/80 rounded-md px-2 py-1 text-[11px] text-zinc-100 focus:outline-none focus:border-zinc-500 cursor-pointer"
            >
              {PILLAR_RELIEF_TEXTURE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {look.pillarReliefTexture !== 'off' && (
            <div>
              <div className="flex items-center justify-between mb-0.5 text-[11px]">
                <label htmlFor={reliefDepthId} className="text-zinc-400 font-medium">
                  3D Relief Depth
                </label>
                <span className="text-zinc-200 font-semibold tabular-nums" data-testid="pillar-relief-depth-value">
                  {Math.round(look.pillarReliefDepth)}%
                </span>
              </div>
              <input
                id={reliefDepthId}
                data-testid="pillar-relief-depth-slider"
                type="range"
                min={0}
                max={200}
                step={5}
                value={look.pillarReliefDepth}
                onChange={(e) => onPatchConfig({ pillarReliefDepth: Number(e.target.value) })}
                className="w-full accent-[#dc2626] cursor-pointer"
              />
            </div>
          )}
        </div>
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
