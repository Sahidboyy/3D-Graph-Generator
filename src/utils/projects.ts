import { PRESETS } from '../data/presets';
import {
  DEFAULT_CAMERA_CONTROL,
  type AspectMode,
  type CameraControlSettings,
  type VideoTemplateConfig,
} from '../types/template';
import {
  resolveEffectiveLook,
  resolvePillarColorPairs,
} from '../engine/lookStyles';
import {
  applyStudioDefaultToProject,
  type StudioDefaultProfile,
} from './projectDefaults';
import { computeTimeline, validateTemplateConfig } from './timeline';

export interface StudioProject {
  id: string;
  name: string;
  config: VideoTemplateConfig;
  aspectMode: AspectMode;
  cameraControl: CameraControlSettings;
  musicVolume: number; // 0..100
  pinned: boolean;
  lastEditedAt: number;
}

export interface ProjectsStorageState {
  projects: StudioProject[];
  activeProjectId: string;
  seededPresetIds?: string[];
}

export const INITIAL_PROJECT_PRESETS: ReadonlyArray<{ key: string; name: string }> = [
  { key: 'populousCountries', name: '20 Countries' },
  { key: 'mostSpokenLanguages', name: 'Most Spoken Languages' },
  { key: 'topPcGames2026', name: 'Top 50 PC Games' },
  { key: 'topMobileGames2026', name: 'Top 50 Mobile Games' },
  { key: 'richestFootballers', name: 'Footballers' },
  { key: 'richestWorld', name: "World's Richest" },
  { key: 'youtubers', name: 'YouTube Stars' },
  { key: 'richestEver', name: 'Richest Ever' },
  { key: 'worldCup', name: 'World Cup' },
  { key: 'socialGiants', name: 'Social Giants' },
  { key: 'skyscrapers', name: 'Skyscrapers' },
  { key: 'usStatesGdp2025', name: 'US States by GDP (2025)' },
  { key: 'topFootballClubs2026', name: 'Top 30 Football Clubs (2026)' },
  { key: 'richestCountries2026', name: 'Top 50 Richest Countries' },
  { key: 'mostValuableFootballers2026', name: 'Most Valuable Footballers (2026)' },
  { key: 'highestPaidFootballers2026', name: 'Top 30 Highest Paid Footballers' },
  { key: 'topFootballTransfers2026', name: 'Top 30 Football Transfers' },
  { key: 'techGiants2026', name: 'Top 50 Tech Giants (2026)' },
  { key: 'mostPlayedRobloxGames', name: 'Most Played Roblox Games' },
];

export const PROJECTS_STORAGE_KEY = 'monolith_studio_projects_v1';

function cloneValue<T>(val: T): T {
  return JSON.parse(JSON.stringify(val)) as T;
}

export function createInitialProjects(now = Date.now()): StudioProject[] {
  return INITIAL_PROJECT_PRESETS.map((entry, idx) => {
    const preset = PRESETS[entry.key];
    return {
      id: `preset-${entry.key}`,
      name: entry.name,
      config: cloneValue(preset),
      aspectMode: '16:9',
      cameraControl: { ...DEFAULT_CAMERA_CONTROL },
      musicVolume: 100,
      pinned: false,
      lastEditedAt: now - idx * 60_000,
    };
  });
}

export function createBlankProject(
  existing: StudioProject[],
  now = Date.now(),
  defaultProfile?: StudioDefaultProfile | null
): StudioProject {
  const existingNames = new Set(existing.map((p) => p.name.trim().toLowerCase()));
  let name = 'Untitled Project';
  let counter = 2;
  while (existingNames.has(name.toLowerCase())) {
    name = `Untitled Project ${counter}`;
    counter += 1;
  }

  const baseProject: StudioProject = {
    id: `proj-${now}-${Math.random().toString(36).slice(2, 7)}`,
    name,
    config: {
      title: name.toUpperCase(),
      watermark: 'Pixel AniStudio',
      theme: 'boldTiles',
      cameraLayout: 'linear',
      scaleCurve: 'realComparison',
      heightMultiplier: 1.0,
      widthMultiplier: 1.0,
      realDataLookVisibleStepFactor: 0,
      secondsPerItem: 2,
      unitPrefix: '',
      unitSuffix: 'POINTS',
      ctaPrompt: 'WHICH ONE IS YOUR FAVORITE?',
      scaleIntro: {
        enabled: false,
        smallValue: '1',
        smallLabel: 'UNIT',
        smallDimLength: '1 m',
        smallDimWidth: '1 m',
        largeValue: '1,000',
        largeLabel: 'THOUSAND',
        largeDimLength: '5 m',
        largeDimHeight: '3 m',
      },
      items: [
        { name: 'Item One', country: 'USA', value: 25, accentColor: '#2563eb' },
        { name: 'Item Two', country: 'UK', value: 42, accentColor: '#16a34a' },
        { name: 'Item Three', country: 'Germany', value: 64, accentColor: '#eab308' },
        { name: 'Item Four', country: 'Japan', value: 85, accentColor: '#0891b2' },
        {
          name: 'Item Five',
          country: 'Brazil',
          value: 110,
          accentColor: '#dc2626',
          callout: 'TOP RANKED ENTRY',
        },
      ],
      spotlight: {
        name: 'Item Five',
        fact: 'Top ranked item in comparison',
        meta: '2026',
        statLabel: 'Score',
        statStart: 0,
        statEnd: 110,
        statSuffix: 'POINTS',
      },
    },
    aspectMode: '16:9',
    cameraControl: { ...DEFAULT_CAMERA_CONTROL },
    musicVolume: 100,
    pinned: false,
    lastEditedAt: now,
  };

  return defaultProfile ? applyStudioDefaultToProject(baseProject, defaultProfile, now) : baseProject;
}

export function duplicateProject(
  projects: StudioProject[],
  sourceId: string,
  now = Date.now()
): { projects: StudioProject[]; duplicated: StudioProject | null } {
  const idx = projects.findIndex((p) => p.id === sourceId);
  if (idx === -1) return { projects, duplicated: null };
  const src = projects[idx];
  const existingNames = new Set(projects.map((p) => p.name.trim().toLowerCase()));
  let candidate = `${src.name} Copy`;
  let counter = 2;
  while (existingNames.has(candidate.toLowerCase())) {
    candidate = `${src.name} Copy ${counter}`;
    counter += 1;
  }

  const copy: StudioProject = {
    id: `proj-${now}-${Math.random().toString(36).slice(2, 7)}`,
    name: candidate,
    config: cloneValue(src.config),
    aspectMode: src.aspectMode,
    cameraControl: { ...src.cameraControl },
    musicVolume: src.musicVolume,
    pinned: false,
    lastEditedAt: now,
  };
  const next = [...projects.slice(0, idx + 1), copy, ...projects.slice(idx + 1)];
  return { projects: next, duplicated: copy };
}

export function renameProject(
  projects: StudioProject[],
  id: string,
  rawName: string,
  now = Date.now()
): StudioProject[] {
  const trimmed = rawName.trim();
  if (!trimmed) return projects;
  return projects.map((p) =>
    p.id === id ? { ...p, name: trimmed, lastEditedAt: now } : p
  );
}

export function togglePinProject(projects: StudioProject[], id: string): StudioProject[] {
  return projects.map((p) => (p.id === id ? { ...p, pinned: !p.pinned } : p));
}

export function deleteProject(
  projects: StudioProject[],
  id: string,
  activeId: string
): ProjectsStorageState {
  if (projects.length <= 1) {
    return { projects, activeProjectId: activeId };
  }
  const idx = projects.findIndex((p) => p.id === id);
  if (idx === -1) return { projects, activeProjectId: activeId };
  const next = projects.filter((p) => p.id !== id);
  let nextActive = activeId;
  if (activeId === id) {
    const fallbackIdx = Math.min(idx, next.length - 1);
    nextActive = next[fallbackIdx].id;
  }
  return { projects: next, activeProjectId: nextActive };
}

export function reorderProjects(
  projects: StudioProject[],
  fromId: string,
  toId: string
): StudioProject[] {
  if (fromId === toId) return projects;
  const fromIdx = projects.findIndex((p) => p.id === fromId);
  const toIdx = projects.findIndex((p) => p.id === toId);
  if (fromIdx === -1 || toIdx === -1) return projects;
  const next = [...projects];
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);
  return next;
}

export function getOrderedFilteredProjects(
  projects: StudioProject[],
  searchQuery: string
): StudioProject[] {
  const q = searchQuery.trim().toLowerCase();
  const filtered = q
    ? projects.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.config.title.toLowerCase().includes(q)
      )
    : projects;

  const pinned = filtered.filter((p) => p.pinned);
  const unpinned = filtered.filter((p) => !p.pinned);
  return [...pinned, ...unpinned];
}

export function formatRelativeEdited(timestamp: number, now = Date.now()): string {
  const diffSec = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (diffSec < 45) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d ago`;
  return new Date(timestamp).toLocaleDateString();
}

export function formatDurationCompact(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

export function formatTimeRemaining(elapsedSec: number, progressPct: number): string {
  if (progressPct <= 1 || elapsedSec < 0.5) return 'Calculating...';
  if (progressPct >= 100) return 'Finishing...';
  const totalEst = (elapsedSec * 100) / progressPct;
  const rem = Math.max(1, Math.round(totalEst - elapsedSec));
  if (rem < 60) return `${rem}s left`;
  const m = Math.floor(rem / 60);
  const s = rem % 60;
  return `${m}m ${s}s left`;
}

export function getProjectDurationSeconds(project: StudioProject): number {
  return computeTimeline(project.config).totalDuration;
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildProjectThumbnailSvgDataUrl(project: StudioProject): string {
  const look = resolveEffectiveLook(project.config);
  const topItems = [...project.config.items]
    .sort((a, b) => b.value - a.value)
    .slice(0, 4);
  const maxV = Math.max(1, topItems[0]?.value ?? 1);
  const colorPairs = resolvePillarColorPairs(
    topItems,
    look.pillarColorMode,
    look.pillarAccentColor,
    look.pillarSecondaryColor
  );
  const bars = topItems
    .slice()
    .reverse()
    .map((it, idx) => {
      const h = Math.max(12, Math.round((it.value / maxV) * 34));
      const x = 16 + idx * 14;
      const y = 48 - h;
      const srcIdx = topItems.length - 1 - idx;
      const fallbackColor = colorPairs[srcIdx]?.primaryHex || it.accentColor || '#dc2626';
      const color =
        look.usesCustomLook && look.pillarStyle === 'polishedMetal' && look.pillarMetalVariant === 'gold'
          ? '#eab308'
          : look.usesCustomLook && look.pillarStyle === 'neonGrid'
            ? '#0c1220'
            : look.usesCustomLook && look.pillarStyle === 'moneyStack'
              ? '#4d7c59'
              : fallbackColor;
      const strokeAttr =
        look.usesCustomLook && look.pillarStyle === 'neonGrid'
          ? ` stroke="${escapeXml(fallbackColor)}" stroke-width="1"`
          : '';
      return `<rect x="${x}" y="${y}" width="10" height="${h}" rx="1.5" fill="${escapeXml(color)}"${strokeAttr} />`;
    })
    .join('');

  const themeBg = look.usesCustomLook
    ? look.floorDef.skyMid
    : project.config.theme === 'cyber'
      ? '#090d16'
      : project.config.theme === 'gold' || project.config.theme === 'trophy'
        ? '#14110b'
        : project.config.theme === 'cash'
          ? '#0b1410'
          : '#111622';
  const floorBand = look.usesCustomLook ? look.floorDef.baseHex : '#18181b';

  const topLabel = escapeXml((topItems[0]?.name || project.name).slice(0, 11).toUpperCase());
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 54" width="96" height="54">
    <rect width="96" height="54" fill="${escapeXml(themeBg)}"/>
    <rect x="0" y="45" width="96" height="9" fill="${escapeXml(floorBand)}"/>
    ${bars}
    <rect x="4" y="5" width="44" height="11" rx="2" fill="#dc2626"/>
    <text x="8" y="13" font-family="Inter,system-ui,sans-serif" font-size="6.5" font-weight="700" fill="#ffffff">${topLabel}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

const LEGACY_PRESET_KEYS = [
  'populousCountries',
  'richestFootballers',
  'richestWorld',
  'youtubers',
  'richestEver',
  'worldCup',
  'socialGiants',
  'skyscrapers',
];

export function loadProjectsState(storage?: Pick<Storage, 'getItem'>): ProjectsStorageState {
  const fallbackProjects = createInitialProjects();
  const allPresetKeys = INITIAL_PROJECT_PRESETS.map((p) => p.key);
  const fallback: ProjectsStorageState = {
    projects: fallbackProjects,
    activeProjectId: fallbackProjects[0].id,
    seededPresetIds: allPresetKeys,
  };

  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    const raw = store?.getItem(PROJECTS_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as {
      projects?: unknown[];
      activeProjectId?: unknown;
      seededPresetIds?: unknown;
    };
    if (!Array.isArray(parsed.projects) || parsed.projects.length === 0) {
      return fallback;
    }

    const validProjects: StudioProject[] = [];
    for (const entry of parsed.projects) {
      if (!entry || typeof entry !== 'object') continue;
      const rec = entry as Record<string, unknown>;
      const checked = validateTemplateConfig(rec.config);
      if (!checked.ok || typeof rec.id !== 'string' || typeof rec.name !== 'string') continue;
      const cam =
        rec.cameraControl && typeof rec.cameraControl === 'object'
          ? (rec.cameraControl as Partial<CameraControlSettings>)
          : {};
      const migratedCfg: VideoTemplateConfig = {
        ...checked.data,
        items: checked.data.items.map((it) => {
          const isIsraelName = /^israel$/i.test(it.name.trim());
          const isIsraelCountry = /^israel$/i.test(it.country.trim());
          let nextUrl = it.imageUrl;
          if (
            nextUrl &&
            (nextUrl.startsWith('/assets/clubs/') || nextUrl.startsWith('/assets/tech/')) &&
            nextUrl.endsWith('.svg')
          ) {
            nextUrl = nextUrl.replace(/\.svg$/, '.png');
          }
          if (nextUrl === '/assets/flags/il.svg') {
            nextUrl = '/assets/flags/ps.svg';
          }
          let nextTrend = it.rankTrend;
          let nextSubBadge = it.subBadge;
          if (
            rec.id === 'preset-mostValuableFootballers2026' &&
            nextSubBadge &&
            (nextSubBadge.includes('▲') || nextSubBadge.includes('▼'))
          ) {
            if (!nextTrend) {
              nextTrend = nextSubBadge.includes('▲') ? 'up' : 'down';
            }
            nextSubBadge = nextSubBadge.replace(/\s*·\s*[▲▼]\s*$/, '').replace(/\s*[▲▼]\s*$/, '').trim();
          }
          if (
            !isIsraelName &&
            !isIsraelCountry &&
            nextUrl === it.imageUrl &&
            nextTrend === it.rankTrend &&
            nextSubBadge === it.subBadge
          ) {
            return it;
          }
          return {
            ...it,
            ...(isIsraelName ? { name: 'Palestine' } : {}),
            ...(isIsraelCountry ? { country: 'Palestine' } : {}),
            ...(nextUrl !== undefined ? { imageUrl: nextUrl } : {}),
            ...(nextTrend !== undefined ? { rankTrend: nextTrend } : {}),
            ...(nextSubBadge !== undefined ? { subBadge: nextSubBadge } : {}),
          };
        }),
        spotlight: (() => {
          const sp = checked.data.spotlight;
          const isIsraelSp = /^israel$/i.test(sp.name.trim());
          let spUrl = sp.imageUrl;
          if (
            spUrl &&
            (spUrl.startsWith('/assets/clubs/') || spUrl.startsWith('/assets/tech/')) &&
            spUrl.endsWith('.svg')
          ) {
            spUrl = spUrl.replace(/\.svg$/, '.png');
          }
          if (spUrl === '/assets/flags/il.svg') {
            spUrl = '/assets/flags/ps.svg';
          }
          if (!isIsraelSp && spUrl === sp.imageUrl) {
            return sp;
          }
          return {
            ...sp,
            ...(isIsraelSp ? { name: 'Palestine' } : {}),
            ...(spUrl !== undefined ? { imageUrl: spUrl } : {}),
          };
        })(),
      };
      validProjects.push({
        id: rec.id,
        name: rec.name.trim() || 'Untitled Project',
        config: migratedCfg,
        aspectMode: rec.aspectMode === '9:16' ? '9:16' : '16:9',
        cameraControl: {
          mode: cam.mode === 'manual' ? 'manual' : 'auto',
          zoom: typeof cam.zoom === 'number' ? cam.zoom : DEFAULT_CAMERA_CONTROL.zoom,
          horizontalAngle:
            typeof cam.horizontalAngle === 'number'
              ? cam.horizontalAngle
              : DEFAULT_CAMERA_CONTROL.horizontalAngle,
          verticalAngle:
            typeof cam.verticalAngle === 'number'
              ? cam.verticalAngle
              : DEFAULT_CAMERA_CONTROL.verticalAngle,
          targetIndex:
            typeof cam.targetIndex === 'number'
              ? cam.targetIndex
              : DEFAULT_CAMERA_CONTROL.targetIndex,
        },
        musicVolume:
          typeof rec.musicVolume === 'number'
            ? Math.max(0, Math.min(100, rec.musicVolume))
            : 100,
        pinned: Boolean(rec.pinned),
        lastEditedAt: typeof rec.lastEditedAt === 'number' ? rec.lastEditedAt : Date.now(),
      });
    }

    if (validProjects.length === 0) return fallback;

    const alreadySeeded = new Set(
      Array.isArray(parsed.seededPresetIds)
        ? parsed.seededPresetIds.filter((k): k is string => typeof k === 'string')
        : LEGACY_PRESET_KEYS
    );

    const now = Date.now();
    for (const presetEntry of INITIAL_PROJECT_PRESETS) {
      if (alreadySeeded.has(presetEntry.key)) continue;
      const id = `preset-${presetEntry.key}`;
      if (!validProjects.some((p) => p.id === id)) {
        const presetCfg = PRESETS[presetEntry.key];
        if (presetCfg) {
          const insertIdx = Math.min(1, validProjects.length);
          validProjects.splice(insertIdx, 0, {
            id,
            name: presetEntry.name,
            config: cloneValue(presetCfg),
            aspectMode: '16:9',
            cameraControl: { ...DEFAULT_CAMERA_CONTROL },
            musicVolume: 100,
            pinned: false,
            lastEditedAt: now,
          });
        }
      }
      alreadySeeded.add(presetEntry.key);
    }

    const activeOk =
      typeof parsed.activeProjectId === 'string' &&
      validProjects.some((p) => p.id === parsed.activeProjectId);
    return {
      projects: validProjects,
      activeProjectId: activeOk ? (parsed.activeProjectId as string) : validProjects[0].id,
      seededPresetIds: Array.from(alreadySeeded),
    };
  } catch {
    return fallback;
  }
}

export function saveProjectsState(
  state: ProjectsStorageState,
  storage?: Pick<Storage, 'setItem'>
): boolean {
  try {
    const store = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
    if (!store) return false;
    store.setItem(PROJECTS_STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
