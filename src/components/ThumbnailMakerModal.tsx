import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  HelpCircle,
  Image as ImageIcon,
  Layers,
  Loader2,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { PRESETS } from '../data/presets';
import {
  generateThumbnailDataUrl,
  generateThumbnailPngBlob,
  renderVideoThumbnailToCanvas,
} from '../engine/thumbnailRenderer';
import type { VideoTemplateConfig } from '../types/template';
import type { StudioProject } from '../utils/projects';
import {
  buildDefaultThumbnailOptions,
  deriveDefaultCalloutText,
  formatCompactThumbnailValue,
  getSortedContenderIndices,
  MAX_LADDER_COUNT,
  MIN_LADDER_COUNT,
  parseHeadlineWordsForLayout,
  resolveDistinctThumbnailColors,
  type ThumbnailLayoutStyle,
  type ThumbnailOptions,
} from '../utils/thumbnailAnalyzer';
import {
  isThumbnailPromptStyle,
  resolveSuggestedPromptHeadline,
  THUMBNAIL_PROMPT_MAP,
  THUMBNAIL_PROMPT_PRESETS,
  type ThumbnailPromptPreset,
} from '../utils/thumbnailPrompts';
import {
  deriveMegaDuelDefaults,
  MEGA_DUEL_DEFAULT_COLORS,
  MEGA_DUEL_ICON_OPTIONS,
  MEGA_DUEL_MAX_TILT_DEG,
  MEGA_DUEL_MIN_TILT_DEG,
  sanitizeOneWordHeadline,
  type MegaDuelIconId,
} from '../utils/megaDuel';

interface VideoEntry {
  id: string;
  label: string;
  config: VideoTemplateConfig;
}

interface ThumbnailMakerModalProps {
  isOpen: boolean;
  currentConfig: VideoTemplateConfig;
  projects?: StudioProject[];
  activeProjectId?: string;
  imageCache: Map<string, HTMLImageElement>;
  onClose: () => void;
}

const LAYOUT_CHOICES: Array<{ id: ThumbnailLayoutStyle; label: string }> = [
  { id: 'megaDuel', label: 'Mega Duel' },
  { id: 'ladder', label: 'Ladder' },
  { id: 'isNo1Real', label: 'Is #1 Real?' },
  { id: 'top2Duel', label: 'Top 2 Duel' },
  { id: 'bigWinner', label: 'Big Winner' },
  { id: 'mysteryNo1', label: 'Mystery #1' },
];

const LADDER_COUNTS = [4, 5, 6, 7, 8, 9, 10];

const QUICK_PILLAR_COLORS = [
  '#1d4ed8',
  '#dc2626',
  '#16a34a',
  '#eab308',
  '#0284c7',
  '#7c3aed',
  '#ea580c',
  '#0f766e',
];

export const ThumbnailMakerModal: React.FC<ThumbnailMakerModalProps> = ({
  isOpen,
  currentConfig,
  projects,
  activeProjectId,
  imageCache,
  onClose,
}) => {
  const videoList = useMemo<VideoEntry[]>(() => {
    if (projects && projects.length > 0) {
      return projects.map((p) => ({
        id: p.id,
        label: p.name,
        config: p.id === activeProjectId ? currentConfig : p.config,
      }));
    }

    const presetEntries: Array<[string, string]> = [
      ['populousCountries', '20 Countries'],
      ['mostSpokenLanguages', 'Most Spoken Languages'],
      ['topPcGames2026', 'Top 50 PC Games'],
      ['topMobileGames2026', 'Top 50 Mobile Games'],
      ['richestFootballers', 'Footballers'],
      ['richestWorld', "World's Richest"],
      ['youtubers', 'YouTube Stars'],
      ['richestEver', 'Richest Ever'],
      ['worldCup', 'World Cup'],
      ['socialGiants', 'Social Giants'],
      ['skyscrapers', 'Skyscrapers'],
      ['usStatesGdp2025', 'US States by GDP (2025)'],
      ['topFootballClubs2026', 'Top 30 Football Clubs (2026)'],
      ['richestCountries2026', 'Top 50 Richest Countries'],
      ['mostValuableFootballers2026', 'Most Valuable Footballers (2026)'],
      ['highestPaidFootballers2026', 'Top 30 Highest Paid Footballers'],
      ['topFootballTransfers2026', 'Top 30 Football Transfers'],
    ];

    return presetEntries.map(([key, label]) => ({
      id: key,
      label,
      config: PRESETS[key],
    }));
  }, [projects, activeProjectId, currentConfig]);

  const initialSelectedId = useMemo(() => {
    if (activeProjectId && videoList.some((v) => v.id === activeProjectId)) {
      return activeProjectId;
    }
    const match = videoList.find((v) => v.config.title === currentConfig.title);
    return match ? match.id : videoList[0].id;
  }, [videoList, activeProjectId, currentConfig.title]);

  const [selectedId, setSelectedId] = useState<string>(initialSelectedId);
  const selectedVideo = useMemo(
    () => videoList.find((v) => v.id === selectedId) ?? videoList[0],
    [videoList, selectedId]
  );

  const [options, setOptions] = useState<ThumbnailOptions>(() =>
    buildDefaultThumbnailOptions(selectedVideo.config, 1280, 720)
  );
  const [isRendering, setIsRendering] = useState(false);
  const [isBatchGenerating, setIsBatchGenerating] = useState(false);
  const [generatedThumbs, setGeneratedThumbs] = useState<Record<string, string>>({});
  const [previewDataUrl, setPreviewDataUrl] = useState<string>('');
  const [downloadMsg, setDownloadMsg] = useState('');
  const [copiedPromptId, setCopiedPromptId] = useState<string>('');
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const renderTokenRef = useRef(0);

  useEffect(() => {
    if (!isOpen) return;
    const nextEntry =
      (activeProjectId && videoList.find((v) => v.id === activeProjectId)) ||
      videoList.find((v) => v.config.title === currentConfig.title) ||
      videoList[0];
    setSelectedId(nextEntry.id);
    setOptions(buildDefaultThumbnailOptions(nextEntry.config, 1280, 720));
    setDownloadMsg('');
  }, [isOpen, activeProjectId, currentConfig.title, videoList]);

  const sortedItemIndices = useMemo(
    () => getSortedContenderIndices(selectedVideo.config.items, selectedVideo.config.items.length),
    [selectedVideo.config.items]
  );

  const defaultPalette = useMemo(
    () => resolveDistinctThumbnailColors(selectedVideo.config.items, sortedItemIndices),
    [selectedVideo.config.items, sortedItemIndices]
  );

  const headlineWords = useMemo(
    () => parseHeadlineWordsForLayout(options.headline, options.style),
    [options.headline, options.style]
  );

  const megaDuelDefaults = useMemo(
    () => deriveMegaDuelDefaults(selectedVideo.config),
    [selectedVideo.config]
  );

  const renderPreview = useCallback(
    async (vid: VideoEntry, opts: ThumbnailOptions) => {
      const canvas = previewCanvasRef.current;
      if (!canvas) return;
      const token = ++renderTokenRef.current;
      setIsRendering(true);
      try {
        await renderVideoThumbnailToCanvas(
          canvas,
          vid.config,
          { ...opts, width: 1280, height: 720 },
          imageCache
        );
        if (renderTokenRef.current !== token) return;
        const thumbUrl = canvas.toDataURL('image/png');
        setPreviewDataUrl(thumbUrl);
        setGeneratedThumbs((prev) => ({ ...prev, [vid.id]: thumbUrl }));
      } finally {
        if (renderTokenRef.current === token) {
          setIsRendering(false);
        }
      }
    },
    [imageCache]
  );

  useEffect(() => {
    if (!isOpen) return;
    void renderPreview(selectedVideo, options);
  }, [isOpen, selectedVideo, options, renderPreview]);

  const handleSelectVideo = (vid: VideoEntry) => {
    setSelectedId(vid.id);
    setOptions(buildDefaultThumbnailOptions(vid.config, 1280, 720));
    setDownloadMsg('');
  };

  const handleLadderCountChange = (nextCount: number) => {
    const maxAvail = Math.min(MAX_LADDER_COUNT, selectedVideo.config.items.length);
    const minAvail = Math.min(MIN_LADDER_COUNT, maxAvail);
    const clamped = Math.max(minAvail, Math.min(maxAvail, nextCount));

    setOptions((prev) => {
      const nextIndices = [...prev.featuredIndices];
      for (const idx of sortedItemIndices) {
        if (nextIndices.length >= clamped) break;
        if (!nextIndices.includes(idx)) nextIndices.push(idx);
      }

      const nextColors = [...prev.pillarColors];
      for (let i = 0; i < MAX_LADDER_COUNT; i++) {
        if (!nextColors[i]) {
          nextColors[i] = defaultPalette[i] ?? QUICK_PILLAR_COLORS[i % QUICK_PILLAR_COLORS.length];
        }
      }

      return {
        ...prev,
        ladderCount: clamped,
        featuredIndices: nextIndices.slice(0, clamped),
        pillarColors: nextColors,
      };
    });
  };

  const handleGenerateAll = async () => {
    if (isBatchGenerating) return;
    setIsBatchGenerating(true);
    setDownloadMsg('Generating 3D thumbnails for all projects...');
    try {
      const nextMap: Record<string, string> = { ...generatedThumbs };
      for (const vid of videoList) {
        const opts =
          vid.id === selectedVideo.id
            ? { ...options, width: 480, height: 270 }
            : buildDefaultThumbnailOptions(vid.config, 480, 270);
        const url = await generateThumbnailDataUrl(vid.config, opts, imageCache);
        nextMap[vid.id] = url;
        setGeneratedThumbs({ ...nextMap });
      }
      setDownloadMsg(`Generated thumbnails for ${videoList.length} projects.`);
    } finally {
      setIsBatchGenerating(false);
    }
  };

  const handleDownloadPng = async (vid: VideoEntry) => {
    setIsRendering(true);
    try {
      const opts =
        vid.id === selectedVideo.id
          ? { ...options, width: 1280, height: 720 }
          : buildDefaultThumbnailOptions(vid.config, 1280, 720);
      const { blob, dataUrl } = await generateThumbnailPngBlob(vid.config, opts, imageCache);
      const sizeMb = (blob.size / (1024 * 1024)).toFixed(2);
      const slug = vid.config.title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '');
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `${slug}_thumbnail_1280x720.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setDownloadMsg(`Downloaded 1280x720 PNG (${sizeMb} MB) for ${vid.label}.`);
    } finally {
      setIsRendering(false);
    }
  };

  const handleSelectPromptScene = (preset: ThumbnailPromptPreset) => {
    const suggested = resolveSuggestedPromptHeadline(preset, selectedVideo.config);
    const totalItems = selectedVideo.config.items.length;
    let nextFeatured: number[];
    if (preset.id === 'davidVsGoliath' && sortedItemIndices.length >= 2) {
      nextFeatured = [
        sortedItemIndices[0],
        sortedItemIndices[sortedItemIndices.length - 1],
      ];
    } else {
      nextFeatured = sortedItemIndices.slice(0, Math.min(preset.pillarCount, totalItems));
    }
    const nextColors = Array.from({ length: Math.max(MAX_LADDER_COUNT, preset.pillarCount) }).map(
      (_, i) =>
        preset.defaultColors[i % preset.defaultColors.length] ??
        defaultPalette[i] ??
        QUICK_PILLAR_COLORS[i % QUICK_PILLAR_COLORS.length]
    );

    setOptions((prev) => ({
      ...prev,
      style: preset.id,
      headline: suggested.headline,
      highlightWord: suggested.highlightWord,
      bigNumber: '',
      featuredIndices: nextFeatured,
      pillarColors: nextColors,
    }));
    setDownloadMsg('');
  };

  const handleCopyPrompt = async (preset: ThumbnailPromptPreset) => {
    let copied = false;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(preset.prompt);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied && typeof document !== 'undefined') {
      try {
        const ta = document.createElement('textarea');
        ta.value = preset.prompt;
        ta.setAttribute('readonly', '');
        ta.className = 'fixed opacity-0 pointer-events-none';
        document.body.appendChild(ta);
        ta.select();
        copied = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        copied = false;
      }
    }

    if (copied) {
      setCopiedPromptId(preset.id);
      setDownloadMsg(`Copied prompt #${preset.number} (${preset.title}) to clipboard.`);
      setTimeout(() => {
        setCopiedPromptId((cur) => (cur === preset.id ? '' : cur));
      }, 2000);
    } else {
      setDownloadMsg(preset.prompt);
    }
  };

  if (!isOpen) return null;

  const isMegaDuel = options.style === 'megaDuel';
  const isNo1Real = options.style === 'isNo1Real';
  const isLadder = options.style === 'ladder' || isNo1Real;
  const activePromptPreset = isThumbnailPromptStyle(options.style)
    ? THUMBNAIL_PROMPT_MAP[options.style]
    : null;
  const isPromptScene = activePromptPreset !== null;
  const showHeadline = options.showHeadline !== false;
  const showRankNumbers = options.showRankNumbers !== false;
  const showItemIcons = options.showItemIcons !== false;
  const isBlankBaseMode = !showHeadline && !showRankNumbers && !showItemIcons;

  const slotCount = activePromptPreset
    ? Math.min(activePromptPreset.pillarCount, selectedVideo.config.items.length)
    : isMegaDuel
      ? Math.min(2, selectedVideo.config.items.length)
      : isLadder
        ? Math.max(
            Math.min(MIN_LADDER_COUNT, selectedVideo.config.items.length),
            Math.min(options.ladderCount, Math.min(MAX_LADDER_COUNT, selectedVideo.config.items.length))
          )
        : options.style === 'top2Duel'
          ? Math.min(2, selectedVideo.config.items.length)
          : Math.min(3, selectedVideo.config.items.length);

  const megaDuelHeadlineWord = options.megaDuelHeadlineWord ?? megaDuelDefaults.headlineWord;
  const megaDuelIcon: MegaDuelIconId = options.megaDuelIcon ?? megaDuelDefaults.icon;
  const megaDuelTiltEnabled = options.megaDuelTiltEnabled !== false;
  const megaDuelTiltDeg = options.megaDuelTiltDeg ?? megaDuelDefaults.tiltDeg;

  const handleSwapMegaDuel = () => {
    setOptions((prev) => {
      const i0 = prev.featuredIndices[0] ?? sortedItemIndices[0] ?? 0;
      const i1 = prev.featuredIndices[1] ?? sortedItemIndices[1] ?? i0;
      const nextIndices = [...prev.featuredIndices];
      nextIndices[0] = i1;
      nextIndices[1] = i0;

      const c0 = prev.pillarColors[0] ?? MEGA_DUEL_DEFAULT_COLORS[0];
      const c1 = prev.pillarColors[1] ?? MEGA_DUEL_DEFAULT_COLORS[1];
      const nextColors = [...prev.pillarColors];
      nextColors[0] = c1;
      nextColors[1] = c0;

      return {
        ...prev,
        featuredIndices: nextIndices,
        pillarColors: nextColors,
      };
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="thumbnail-maker-title"
      className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
    >
      <div className="bg-[#09090b] border border-zinc-800 rounded-lg w-full max-w-7xl max-h-[94vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-zinc-800 bg-[#121215]">
          <div className="flex items-baseline gap-3 min-w-0">
            <h2
              id="thumbnail-maker-title"
              className="text-base font-semibold tracking-tight text-white whitespace-nowrap"
            >
              Thumbnail Maker
            </h2>
            <span className="text-xs text-zinc-400 truncate">
              1280×720 PNG · 2× Supersampled 3D Bold Tiles
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleGenerateAll}
              disabled={isBatchGenerating}
              className="bg-[#18181c] hover:bg-zinc-800 border border-zinc-800 disabled:opacity-60 text-zinc-100 px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              {isBatchGenerating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Layers className="w-3.5 h-3.5 text-[#dc2626]" />
              )}
              <span>{isBatchGenerating ? 'Generating All...' : 'Generate All Projects'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close thumbnail maker"
              className="bg-[#18181c] hover:bg-zinc-800 border border-zinc-800 text-zinc-300 hover:text-white p-2 rounded-lg shrink-0 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Projects Sidebar */}
          <div className="lg:col-span-3 flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-xs px-0.5">
              <span className="font-semibold text-zinc-200">
                Projects ({videoList.length})
              </span>
            </div>

            <div className="flex flex-col gap-2">
              {videoList.map((vid) => {
                const isSelected = vid.id === selectedVideo.id;
                const thumbSrc = generatedThumbs[vid.id];
                return (
                  <div
                    key={vid.id}
                    className={`border rounded-lg p-2 flex items-center justify-between gap-2 transition-colors ${
                      isSelected
                        ? 'bg-[#18181c] border-[#dc2626]'
                        : 'bg-[#121215] border-zinc-800 hover:border-zinc-700'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectVideo(vid)}
                      className="flex items-center gap-2 min-w-0 flex-1 text-left"
                    >
                      <div className="w-14 aspect-video rounded bg-[#09090b] border border-zinc-800 overflow-hidden shrink-0 flex items-center justify-center">
                        {thumbSrc ? (
                          <img
                            src={thumbSrc}
                            alt={`${vid.label} thumbnail preview`}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <ImageIcon className="w-4 h-4 text-zinc-600" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-semibold text-zinc-100 truncate">
                          {vid.label}
                        </div>
                        <div className="text-[11px] text-zinc-400 truncate">
                          {vid.config.items.length} pillars
                        </div>
                      </div>
                    </button>

                    {thumbSrc && (
                      <button
                        type="button"
                        onClick={() => void handleDownloadPng(vid)}
                        aria-label={`Download PNG for ${vid.label}`}
                        className="bg-[#18181c] hover:bg-zinc-800 border border-zinc-800 text-zinc-200 p-1.5 rounded-lg shrink-0 transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Main Workspace */}
          <div className="lg:col-span-9 flex flex-col gap-4 min-w-0">
            {/* Main 1280x720 Preview + Small 320x180 Phone Preview */}
            <div className="flex flex-col xl:flex-row items-start gap-4">
              <div className="flex-1 min-w-0 w-full">
                <div className="flex items-center justify-between text-xs text-zinc-400 mb-1.5">
                  <span className="font-medium text-zinc-200">Main Preview (1280×720)</span>
                  <span>2× Supersampled</span>
                </div>
                <div className="relative rounded-lg overflow-hidden border border-zinc-800 bg-black aspect-video w-full flex items-center justify-center">
                  <canvas
                    ref={previewCanvasRef}
                    data-testid="thumbnail-preview-canvas"
                    width={1280}
                    height={720}
                    className="w-full h-full block object-contain"
                  />
                  {isRendering && (
                    <div className="absolute inset-0 bg-black/55 flex items-center justify-center gap-2 text-xs font-semibold text-white">
                      <Loader2 className="w-4 h-4 animate-spin text-[#dc2626]" />
                      <span>Rendering 3D Thumbnail...</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="shrink-0 flex flex-col gap-3">
                <div>
                  <div className="flex items-center justify-between text-xs text-zinc-400 mb-1.5">
                    <span className="font-medium text-zinc-200">Phone Preview</span>
                    <span>320×180</span>
                  </div>
                  <div
                    data-testid="thumbnail-phone-preview"
                    className="box-content w-[320px] h-[180px] rounded-lg overflow-hidden border border-zinc-800 bg-black flex items-center justify-center shrink-0"
                  >
                    {previewDataUrl ? (
                      <img
                        src={previewDataUrl}
                        width={320}
                        height={180}
                        alt="Phone size thumbnail preview"
                        className="w-[320px] h-[180px] object-cover block"
                      />
                    ) : (
                      <span className="text-xs text-zinc-500">Rendering...</span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setOptions(buildDefaultThumbnailOptions(selectedVideo.config, 1280, 720))
                    }
                    disabled={isRendering}
                    className="bg-[#18181c] hover:bg-zinc-800 border border-zinc-800 text-zinc-200 px-3 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reset</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDownloadPng(selectedVideo)}
                    disabled={isRendering}
                    className="flex-1 bg-[#dc2626] hover:bg-red-500 disabled:opacity-60 text-white px-4 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download PNG</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Controls Card */}
            <div className="bg-[#121215] border border-zinc-800 rounded-lg p-4 flex flex-col gap-4 text-xs">
              {/* Layout Selector + Headline / Highlight / Big Number */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
                <div className={isMegaDuel ? 'md:col-span-12' : 'md:col-span-6'}>
                  <span className="text-zinc-300 font-medium block mb-1.5">Layout</span>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-1 bg-[#09090b] p-1 rounded-lg border border-zinc-800">
                    {LAYOUT_CHOICES.map((layout) => (
                      <button
                        key={layout.id}
                        type="button"
                        aria-pressed={options.style === layout.id}
                        onClick={() => {
                          const topIdx = sortedItemIndices[0];
                          const topItem =
                            typeof topIdx === 'number' ? selectedVideo.config.items[topIdx] : undefined;
                          const suggested = topItem
                            ? formatCompactThumbnailValue(
                                topItem.value,
                                selectedVideo.config.unitPrefix,
                                selectedVideo.config.unitSuffix
                              )
                            : '';
                          const isNextLadderLike =
                            layout.id === 'ladder' || layout.id === 'isNo1Real';
                          setOptions((prev) => {
                            if (layout.id === 'megaDuel') {
                              const md = deriveMegaDuelDefaults(selectedVideo.config);
                              const nextColors = [...prev.pillarColors];
                              if (!nextColors[0]) nextColors[0] = MEGA_DUEL_DEFAULT_COLORS[0];
                              if (!nextColors[1]) nextColors[1] = MEGA_DUEL_DEFAULT_COLORS[1];
                              const nextFeatured = [...prev.featuredIndices];
                              if (typeof nextFeatured[0] !== 'number' && typeof sortedItemIndices[0] === 'number') {
                                nextFeatured[0] = sortedItemIndices[0];
                              }
                              if (typeof nextFeatured[1] !== 'number' && typeof sortedItemIndices[1] === 'number') {
                                nextFeatured[1] = sortedItemIndices[1];
                              }
                              return {
                                ...prev,
                                style: 'megaDuel',
                                bigNumber: '',
                                megaDuelIcon: prev.megaDuelIcon ?? md.icon,
                                megaDuelHeadlineWord: prev.megaDuelHeadlineWord ?? md.headlineWord,
                                megaDuelTiltEnabled: prev.megaDuelTiltEnabled ?? true,
                                megaDuelTiltDeg: prev.megaDuelTiltDeg ?? md.tiltDeg,
                                featuredIndices: nextFeatured,
                                pillarColors: nextColors,
                              };
                            }

                            let nextNum = prev.bigNumber;
                            if (isNextLadderLike && prev.bigNumber === suggested) {
                              nextNum = '';
                            } else if (!isNextLadderLike && prev.bigNumber.trim() === '') {
                              nextNum = suggested;
                            }
                            const nextCallout =
                              prev.calloutText.trim().length > 0
                                ? prev.calloutText
                                : deriveDefaultCalloutText(topItem?.name ?? '');
                            return {
                              ...prev,
                              style: layout.id,
                              bigNumber: nextNum,
                              calloutText: nextCallout,
                            };
                          });
                        }}
                        className={`px-1.5 py-2 rounded-md font-medium whitespace-nowrap text-center transition-colors ${
                          options.style === layout.id
                            ? 'bg-[#dc2626] text-white'
                            : 'text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        {layout.label}
                      </button>
                    ))}
                  </div>
                </div>

                {!isMegaDuel && (
                  <>
                    <div className="md:col-span-2">
                      <label
                        htmlFor="thumb-headline-input"
                        className="text-zinc-300 font-medium block mb-1.5"
                      >
                        {isNo1Real || isPromptScene ? 'Headline (1–4 words)' : 'Headline (2–4 words)'}
                      </label>
                      <input
                        id="thumb-headline-input"
                        value={options.headline}
                        onChange={(e) =>
                          setOptions((prev) => ({ ...prev, headline: e.target.value }))
                        }
                        placeholder={isNo1Real ? 'REALLY?' : 'MOST POPULOUS COUNTRIES'}
                        className="w-full bg-[#09090b] border border-zinc-800 rounded-lg px-2.5 py-2 text-zinc-100 focus:outline-none focus:border-zinc-500"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label
                        htmlFor="thumb-highlight-word"
                        className="text-zinc-300 font-medium block mb-1.5"
                      >
                        Highlight Word
                      </label>
                      <select
                        id="thumb-highlight-word"
                        value={
                          headlineWords.find(
                            (w) => w === options.highlightWord.trim().toUpperCase()
                          ) ?? headlineWords[headlineWords.length - 1]
                        }
                        onChange={(e) =>
                          setOptions((prev) => ({ ...prev, highlightWord: e.target.value }))
                        }
                        className="w-full bg-[#09090b] border border-zinc-800 rounded-lg px-2.5 py-2 text-zinc-100 focus:outline-none focus:border-zinc-500"
                      >
                        {headlineWords.map((word, wi) => (
                          <option key={`${word}-${wi}`} value={word}>
                            {word}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="md:col-span-2">
                      <label
                        htmlFor="thumb-number-input"
                        className="text-zinc-300 font-medium block mb-1.5"
                      >
                        Number (Max 1)
                      </label>
                      <input
                        id="thumb-number-input"
                        value={options.bigNumber}
                        onChange={(e) =>
                          setOptions((prev) => ({ ...prev, bigNumber: e.target.value }))
                        }
                        placeholder="Optional"
                        className="w-full bg-[#09090b] border border-zinc-800 rounded-lg px-2.5 py-2 text-zinc-100 focus:outline-none focus:border-zinc-500"
                      />
                    </div>
                  </>
                )}
              </div>

              {/* Mega Duel Dedicated Controls */}
              {isMegaDuel && (
                <div className="pt-3 border-t border-zinc-800 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                  <div className="md:col-span-3">
                    <label
                      htmlFor="mega-duel-headline-input"
                      className="text-zinc-300 font-medium block mb-1.5"
                    >
                      Headline Word (1 word)
                    </label>
                    <input
                      id="mega-duel-headline-input"
                      value={megaDuelHeadlineWord}
                      onChange={(e) =>
                        setOptions((prev) => ({
                          ...prev,
                          megaDuelHeadlineWord: e.target.value,
                        }))
                      }
                      onBlur={(e) =>
                        setOptions((prev) => ({
                          ...prev,
                          megaDuelHeadlineWord: sanitizeOneWordHeadline(
                            e.target.value,
                            megaDuelDefaults.headlineWord
                          ),
                        }))
                      }
                      placeholder={megaDuelDefaults.headlineWord}
                      className="w-full bg-[#09090b] border border-zinc-800 rounded-lg px-3 py-2 text-zinc-100 uppercase font-semibold tracking-wide focus:outline-none focus:border-zinc-500"
                    />
                  </div>

                  <div className="md:col-span-3">
                    <label
                      htmlFor="mega-duel-icon-select"
                      className="text-zinc-300 font-medium block mb-1.5"
                    >
                      3D Topic Icon
                    </label>
                    <select
                      id="mega-duel-icon-select"
                      value={megaDuelIcon}
                      onChange={(e) =>
                        setOptions((prev) => ({
                          ...prev,
                          megaDuelIcon: e.target.value as MegaDuelIconId,
                        }))
                      }
                      className="w-full bg-[#09090b] border border-zinc-800 rounded-lg px-2.5 py-2 text-zinc-100 focus:outline-none focus:border-zinc-500"
                    >
                      {MEGA_DUEL_ICON_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="md:col-span-4">
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="inline-flex items-center gap-1.5 text-zinc-300 font-medium cursor-pointer">
                        <input
                          type="checkbox"
                          checked={megaDuelTiltEnabled}
                          onChange={(e) =>
                            setOptions((prev) => ({
                              ...prev,
                              megaDuelTiltEnabled: e.target.checked,
                            }))
                          }
                          className="accent-[#dc2626] rounded"
                        />
                        <span>Tilt</span>
                      </label>
                      <span className="text-zinc-400 tabular-nums">
                        {megaDuelTiltEnabled ? `${megaDuelTiltDeg}°` : '0° (Off)'}
                      </span>
                    </div>
                    <input
                      id="mega-duel-tilt-slider"
                      type="range"
                      min={MEGA_DUEL_MIN_TILT_DEG}
                      max={MEGA_DUEL_MAX_TILT_DEG}
                      step={1}
                      disabled={!megaDuelTiltEnabled}
                      aria-label="Mega Duel tilt degrees"
                      value={megaDuelTiltDeg}
                      onChange={(e) =>
                        setOptions((prev) => ({
                          ...prev,
                          megaDuelTiltDeg: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-[#dc2626] cursor-pointer disabled:opacity-40 h-2 bg-[#09090b] rounded-lg"
                    />
                  </div>

                  <div className="md:col-span-2 flex justify-end">
                    <button
                      type="button"
                      onClick={handleSwapMegaDuel}
                      className="w-full bg-[#18181c] hover:bg-zinc-800 border border-zinc-700 text-zinc-100 px-3 py-2 rounded-lg font-medium flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5 text-[#dc2626] shrink-0" />
                      <span>Swap #1 &amp; #2</span>
                    </button>
                  </div>
                </div>
              )}

              {/* 10 Prompt Scenes & Overlay Toggles */}
              <div className="pt-3 border-t border-zinc-800 flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-3.5 h-3.5 text-[#dc2626] shrink-0" />
                    <span className="text-zinc-200 font-semibold">
                      10 Thumbnail Prompt Scenes
                    </span>
                    <span className="text-[11px] text-zinc-400">
                      Empty bottom-right corner · Editor-ready
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      aria-pressed={showHeadline}
                      onClick={() =>
                        setOptions((prev) => ({ ...prev, showHeadline: prev.showHeadline === false }))
                      }
                      className={`px-2 py-1 rounded border text-[11px] font-medium flex items-center gap-1 transition-colors ${
                        showHeadline
                          ? 'bg-[#18181c] border-zinc-600 text-zinc-100'
                          : 'bg-[#09090b] border-zinc-800 text-zinc-500'
                      }`}
                    >
                      {showHeadline ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                      <span>Headline</span>
                    </button>

                    <button
                      type="button"
                      aria-pressed={showRankNumbers}
                      onClick={() =>
                        setOptions((prev) => ({
                          ...prev,
                          showRankNumbers: prev.showRankNumbers === false,
                        }))
                      }
                      className={`px-2 py-1 rounded border text-[11px] font-medium flex items-center gap-1 transition-colors ${
                        showRankNumbers
                          ? 'bg-[#18181c] border-zinc-600 text-zinc-100'
                          : 'bg-[#09090b] border-zinc-800 text-zinc-500'
                      }`}
                    >
                      {showRankNumbers ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                      <span>Rank #s</span>
                    </button>

                    <button
                      type="button"
                      aria-pressed={showItemIcons}
                      onClick={() =>
                        setOptions((prev) => ({
                          ...prev,
                          showItemIcons: prev.showItemIcons === false,
                        }))
                      }
                      className={`px-2 py-1 rounded border text-[11px] font-medium flex items-center gap-1 transition-colors ${
                        showItemIcons
                          ? 'bg-[#18181c] border-zinc-600 text-zinc-100'
                          : 'bg-[#09090b] border-zinc-800 text-zinc-500'
                      }`}
                    >
                      {showItemIcons ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                      <span>Icons</span>
                    </button>

                    <button
                      type="button"
                      aria-pressed={isBlankBaseMode}
                      onClick={() =>
                        setOptions((prev) => {
                          const makeBlank = !(
                            prev.showHeadline === false &&
                            prev.showRankNumbers === false &&
                            prev.showItemIcons === false
                          );
                          return {
                            ...prev,
                            showHeadline: !makeBlank,
                            showRankNumbers: !makeBlank,
                            showItemIcons: !makeBlank,
                          };
                        })
                      }
                      className={`px-2.5 py-1 rounded border text-[11px] font-semibold transition-colors ${
                        isBlankBaseMode
                          ? 'bg-[#dc2626] border-[#dc2626] text-white'
                          : 'bg-[#09090b] border-zinc-700 text-zinc-300 hover:border-zinc-500'
                      }`}
                    >
                      {isBlankBaseMode ? 'Blank Base Active' : 'Blank Panels Only'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                  {THUMBNAIL_PROMPT_PRESETS.map((preset) => {
                    const active = options.style === preset.id;
                    const headlinePreview = resolveSuggestedPromptHeadline(
                      preset,
                      selectedVideo.config
                    ).headline;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => handleSelectPromptScene(preset)}
                        className={`px-2.5 py-2 rounded-lg border text-left transition-colors ${
                          active
                            ? 'bg-[#dc2626]/15 border-[#dc2626] text-white'
                            : 'bg-[#09090b] border-zinc-800 text-zinc-300 hover:border-zinc-700 hover:text-white'
                        }`}
                      >
                        <div className="font-semibold text-[11px] truncate">
                          {preset.shortLabel}
                        </div>
                        <div className="text-[10px] text-zinc-400 truncate mt-0.5">
                          {headlinePreview}
                        </div>
                      </button>
                    );
                  })}
                </div>

                {activePromptPreset && (
                  <div className="bg-[#09090b] border border-zinc-800 rounded-lg p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-[11px] font-semibold text-zinc-200">
                        <span>
                          #{activePromptPreset.number} · {activePromptPreset.title}
                        </span>
                        <span className="text-zinc-500 font-normal truncate">
                          {activePromptPreset.cameraNote}
                        </span>
                      </div>
                      <p className="text-[11px] text-zinc-400 mt-1 line-clamp-2">
                        {activePromptPreset.prompt}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleCopyPrompt(activePromptPreset)}
                      className="bg-[#18181c] hover:bg-zinc-800 border border-zinc-700 text-zinc-100 px-3 py-1.5 rounded-lg text-[11px] font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                    >
                      {copiedPromptId === activePromptPreset.id ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Copied Prompt</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copy AI Prompt</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>

              {/* Is #1 Real? callout & 3D "?" controls */}
              {isNo1Real && (
                <div className="pt-3 border-t border-zinc-800 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                  <div className="md:col-span-4">
                    <label
                      htmlFor="thumb-callout-text"
                      className="text-zinc-300 font-medium block mb-1.5"
                    >
                      Callout Text
                    </label>
                    <input
                      id="thumb-callout-text"
                      value={options.calloutText}
                      onChange={(e) =>
                        setOptions((prev) => ({ ...prev, calloutText: e.target.value }))
                      }
                      placeholder="IS ENGLISH REALLY #1?"
                      className="w-full bg-[#09090b] border border-zinc-800 rounded-lg px-3 py-2 text-zinc-100 focus:outline-none focus:border-zinc-500"
                    />
                  </div>

                  <div className="md:col-span-3">
                    <div className="flex items-center justify-between mb-1.5">
                      <label
                        htmlFor="thumb-callout-size"
                        className="text-zinc-300 font-medium"
                      >
                        Callout Font Size
                      </label>
                      <span className="text-zinc-400 tabular-nums">
                        {options.calloutFontSize}%
                      </span>
                    </div>
                    <input
                      id="thumb-callout-size"
                      type="range"
                      min={75}
                      max={140}
                      step={5}
                      value={options.calloutFontSize}
                      onChange={(e) =>
                        setOptions((prev) => ({
                          ...prev,
                          calloutFontSize: Number(e.target.value),
                        }))
                      }
                      className="w-full accent-[#dc2626] cursor-pointer h-2 bg-[#09090b] rounded-lg"
                    />
                  </div>

                  <div className="md:col-span-3">
                    <label
                      htmlFor="thumb-callout-target"
                      className="text-zinc-300 font-medium block mb-1.5"
                    >
                      Attach Callout To
                    </label>
                    <select
                      id="thumb-callout-target"
                      value={Math.min(options.calloutTargetSlot, slotCount - 1)}
                      onChange={(e) =>
                        setOptions((prev) => ({
                          ...prev,
                          calloutTargetSlot: Number(e.target.value),
                        }))
                      }
                      className="w-full bg-[#09090b] border border-zinc-800 rounded-lg px-2.5 py-2 text-zinc-100 focus:outline-none focus:border-zinc-500"
                    >
                      {Array.from({ length: slotCount }).map((_, sIdx) => {
                        const chosenItemIdx =
                          options.featuredIndices[sIdx] ??
                          sortedItemIndices[sIdx] ??
                          0;
                        const item = selectedVideo.config.items[chosenItemIdx];
                        return (
                          <option key={sIdx} value={sIdx}>
                            #{sIdx + 1} · {item?.name ?? 'Pillar'}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div className="md:col-span-2 flex justify-end">
                    <button
                      type="button"
                      aria-pressed={options.showQuestionMark}
                      onClick={() =>
                        setOptions((prev) => ({
                          ...prev,
                          showQuestionMark: !prev.showQuestionMark,
                        }))
                      }
                      className={`w-full px-3 py-2 rounded-lg border font-medium flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                        options.showQuestionMark
                          ? 'bg-[#dc2626] border-[#dc2626] text-white'
                          : 'bg-[#09090b] border-zinc-800 text-zinc-300 hover:border-zinc-700'
                      }`}
                    >
                      <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>3D &quot;?&quot;</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Ladder-specific controls: Pillar Count (4–10) + Mystery Option */}
              {isLadder && (
                <div className="pt-3 border-t border-zinc-800 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <span className="text-zinc-300 font-medium whitespace-nowrap">
                      Number of pillars
                    </span>
                    <div
                      role="group"
                      aria-label="Number of ladder pillars"
                      className="inline-flex items-center gap-1 bg-[#09090b] p-1 rounded-lg border border-zinc-800"
                    >
                      {LADDER_COUNTS.map((cnt) => {
                        const disabled = cnt > selectedVideo.config.items.length;
                        const active = slotCount === cnt;
                        return (
                          <button
                            key={cnt}
                            type="button"
                            disabled={disabled}
                            aria-pressed={active}
                            onClick={() => handleLadderCountChange(cnt)}
                            className={`min-w-[30px] px-2 py-1.5 rounded-md font-semibold transition-colors ${
                              active
                                ? 'bg-[#dc2626] text-white'
                                : disabled
                                  ? 'text-zinc-600 cursor-not-allowed'
                                  : 'text-zinc-400 hover:text-zinc-100'
                            }`}
                          >
                            {cnt}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <button
                    type="button"
                    aria-pressed={options.ladderMystery}
                    onClick={() =>
                      setOptions((prev) => ({
                        ...prev,
                        ladderMystery: !prev.ladderMystery,
                      }))
                    }
                    className={`px-3 py-2 rounded-lg border font-medium flex items-center gap-2 transition-colors ${
                      options.ladderMystery
                        ? 'bg-[#dc2626] border-[#dc2626] text-white'
                        : 'bg-[#09090b] border-zinc-800 text-zinc-200 hover:border-zinc-700'
                    }`}
                  >
                    <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>Mystery #1 (Hide #1 flag &amp; name)</span>
                  </button>
                </div>
              )}

              {/* Featured Items & Pillar Colours */}
              <div className="pt-3 border-t border-zinc-800">
                <span className="text-zinc-300 font-medium block mb-2">
                  {isMegaDuel
                    ? 'Mega Duel Contenders & Pillar Colours (2 pillars)'
                    : isLadder || isPromptScene
                      ? `Pillar Items & Colours (${slotCount} pillars)`
                      : 'Featured Items & Pillar Colours'}
                </span>
                <div
                  className={`grid gap-2.5 ${
                    slotCount > 8 ? 'max-h-60 overflow-y-auto pr-1' : ''
                  } ${
                    isMegaDuel
                      ? 'grid-cols-1 md:grid-cols-2'
                      : isLadder || isPromptScene
                        ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'
                        : 'grid-cols-1 md:grid-cols-3'
                  }`}
                >
                  {Array.from({ length: slotCount }).map((_, slotIdx) => {
                    const currentItemIdx =
                      options.featuredIndices[slotIdx] ??
                      sortedItemIndices[slotIdx] ??
                      0;
                    const currentColor =
                      options.pillarColors[slotIdx] ??
                      defaultPalette[slotIdx] ??
                      QUICK_PILLAR_COLORS[slotIdx % QUICK_PILLAR_COLORS.length];

                    const isHiddenNo1 =
                      slotIdx === 0 &&
                      ((isLadder && options.ladderMystery) ||
                        options.style === 'mysteryNo1');
                    const slotLabel = isMegaDuel
                      ? slotIdx === 0
                        ? '#1 Winner (Left)'
                        : '#2 Challenger (Right)'
                      : slotIdx === 0
                        ? isHiddenNo1
                          ? '#1 Tallest (Hidden ?)'
                          : '#1 Tallest Pillar'
                        : `#${slotIdx + 1} Step`;

                    return (
                      <div
                        key={slotIdx}
                        className="bg-[#09090b] border border-zinc-800 rounded-lg p-2.5 flex flex-col gap-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <label
                            htmlFor={`featured-slot-${slotIdx}`}
                            className="text-[11px] font-semibold text-zinc-300"
                          >
                            {slotLabel}
                          </label>
                          <input
                            type="color"
                            aria-label={`${slotLabel} colour`}
                            value={currentColor}
                            onChange={(e) => {
                              const nextColors = [...options.pillarColors];
                              nextColors[slotIdx] = e.target.value;
                              setOptions((prev) => ({
                                ...prev,
                                pillarColors: nextColors,
                              }));
                            }}
                            className="w-6 h-5 rounded border border-zinc-700 bg-transparent cursor-pointer"
                          />
                        </div>

                        <select
                          id={`featured-slot-${slotIdx}`}
                          value={currentItemIdx}
                          onChange={(e) => {
                            const nextIdx = Number(e.target.value);
                            const nextIndices = [...options.featuredIndices];
                            nextIndices[slotIdx] = nextIdx;
                            setOptions((prev) => ({
                              ...prev,
                              featuredIndices: nextIndices,
                            }));
                          }}
                          className="w-full bg-[#121215] border border-zinc-800 rounded-lg px-2 py-1.5 text-zinc-100 text-xs focus:outline-none focus:border-zinc-500"
                        >
                          {sortedItemIndices.map((idx, rankPos) => {
                            const item = selectedVideo.config.items[idx];
                            const valStr = formatCompactThumbnailValue(
                              item.value,
                              selectedVideo.config.unitPrefix,
                              selectedVideo.config.unitSuffix
                            );
                            return (
                              <option key={idx} value={idx}>
                                #{rankPos + 1} · {item.name} ({valStr})
                              </option>
                            );
                          })}
                        </select>

                        <div className="flex items-center gap-1">
                          {QUICK_PILLAR_COLORS.map((hex) => (
                            <button
                              key={hex}
                              type="button"
                              aria-label={`Set ${slotLabel} to ${hex}`}
                              onClick={() => {
                                const nextColors = [...options.pillarColors];
                                nextColors[slotIdx] = hex;
                                setOptions((prev) => ({
                                  ...prev,
                                  pillarColors: nextColors,
                                }));
                              }}
                              className={`flex-1 h-3.5 rounded border transition-colors ${
                                currentColor.toLowerCase() === hex.toLowerCase()
                                  ? 'border-white'
                                  : 'border-transparent opacity-80 hover:opacity-100'
                              }`}
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            {downloadMsg && (
              <div
                role="status"
                className="bg-[#121215] border border-zinc-800 rounded-lg px-3.5 py-2 text-xs text-zinc-200 flex items-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4 text-[#dc2626] shrink-0" />
                <span>{downloadMsg}</span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
