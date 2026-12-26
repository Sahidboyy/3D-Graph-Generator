import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Camera,
  Code2,
  Download,
  GripVertical,
  Loader2,
  Music,
  Palette,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  Table2,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  AspectMode,
  CameraControlMode,
  CameraControlSettings,
  ScaleCurve,
  VideoTemplateConfig,
} from '../types/template';
import { LookStylePicker } from './LookStylePicker';
import { LightingEffectsSection } from './LightingEffectsSection';
import { SkyModeSection } from './SkyModeSection';
import { HeightModeSection } from './HeightModeSection';
import { PillarEntranceSection } from './PillarEntranceSection';
import { FlagStyleSection } from './FlagStyleSection';
import { LabelStyleSection } from './LabelStyleSection';
import { RankStyleSection } from './RankStyleSection';
import { TitleOverlaySection } from './TitleOverlaySection';
import { CameraModeSection } from './CameraModeSection';
import { PillarLayoutSection } from './PillarLayoutSection';
import { computeAllPillarHeightPlan, computeDefaultManualPct } from '../engine/heightModes';
import { PILLAR_VIDEO_RIGHTS_NOTICE } from '../engine/pillarVideo';

export type InspectorTab = 'design' | 'data' | 'camera' | 'audio' | 'ai';

interface StudioInspectorProps {
  projectName: string;
  config: VideoTemplateConfig;
  aspectMode: AspectMode;
  cameraControl: CameraControlSettings;
  showCameraPath: boolean;
  selectedKeyframeId: string | null;
  getCurrentTime?: () => number;
  activeTab: InspectorTab;
  jsonText: string;
  aiPrompt: string;
  isGenerating: boolean;
  bgMusicName: string;
  musicVolume: number;
  isMuted: boolean;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  onTabChange: (tab: InspectorTab) => void;
  onConfigChange: (next: VideoTemplateConfig) => void;
  onCameraControlChange: (next: CameraControlSettings) => void;
  onToggleShowCameraPath: (show: boolean) => void;
  onSelectKeyframeId: (id: string | null) => void;
  onJumpToTime?: (timeSec: number) => void;
  onRequestResetCamera: () => void;
  onRequestDeleteItem: (idx: number, itemName: string) => void;
  onJsonTextChange: (text: string) => void;
  onApplyJson: () => boolean;
  onAiPromptChange: (prompt: string) => void;
  onGenerateAI: () => void;
  onImageUpload: (idx: number | 'spotlight', file: File) => void;
  onVideoUpload: (idx: number, file: File) => string | null;
  onClearVideo: (idx: number) => void;
  onMusicUpload: (file: File) => void;
  onClearMusic: () => void;
  onMusicVolumeChange: (vol: number) => void;
  onToggleMute: () => void;
}

export const StudioInspector: React.FC<StudioInspectorProps> = ({
  projectName,
  config,
  aspectMode,
  cameraControl,
  showCameraPath,
  selectedKeyframeId,
  getCurrentTime,
  activeTab,
  jsonText,
  aiPrompt,
  isGenerating,
  bgMusicName,
  musicVolume,
  isMuted,
  isMobileOpen,
  onCloseMobile,
  onTabChange,
  onConfigChange,
  onCameraControlChange,
  onToggleShowCameraPath,
  onSelectKeyframeId,
  onJumpToTime,
  onRequestResetCamera,
  onRequestDeleteItem,
  onJsonTextChange,
  onApplyJson,
  onAiPromptChange,
  onGenerateAI,
  onImageUpload,
  onVideoUpload,
  onClearVideo,
  onMusicUpload,
  onClearMusic,
  onMusicVolumeChange,
  onToggleMute,
}) => {
  const [dataSearch, setDataSearch] = useState('');
  const [isJsonModalOpen, setIsJsonModalOpen] = useState(false);
  const [dragRowIdx, setDragRowIdx] = useState<number | null>(null);
  const [dragOverRowIdx, setDragOverRowIdx] = useState<number | null>(null);
  const [videoErrors, setVideoErrors] = useState<Record<number, string>>({});
  const [showDebugTable, setShowDebugTable] = useState(true);

  const heightPlan = useMemo(() => computeAllPillarHeightPlan(config), [config]);

  const updateField = <K extends keyof VideoTemplateConfig>(
    key: K,
    val: VideoTemplateConfig[K]
  ) => {
    onConfigChange({ ...config, [key]: val });
  };

  const patchConfig = (patch: Partial<VideoTemplateConfig>) => {
    onConfigChange({ ...config, ...patch });
  };

  const updateCamera = (patch: Partial<CameraControlSettings>) => {
    onCameraControlChange({ ...cameraControl, ...patch });
  };

  const updateItem = (idx: number, patch: Partial<VideoTemplateConfig['items'][number]>) => {
    const nextItems = config.items.map((it, i) => (i === idx ? { ...it, ...patch } : it));
    onConfigChange({ ...config, items: nextItems });
  };

  const addItem = () => {
    const lastVal = config.items[config.items.length - 1]?.value ?? 10;
    const nextItems = [
      ...config.items,
      {
        name: `Entry ${config.items.length + 1}`,
        country: 'USA',
        value: Math.round((lastVal * 1.2 + 1) * 10) / 10,
        accentColor: '#dc2626',
      },
    ];
    onConfigChange({ ...config, items: nextItems });
  };

  const moveItem = (fromIdx: number, toIdx: number) => {
    if (
      fromIdx === toIdx ||
      fromIdx < 0 ||
      toIdx < 0 ||
      fromIdx >= config.items.length ||
      toIdx >= config.items.length
    ) {
      return;
    }
    const next = [...config.items];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    onConfigChange({ ...config, items: next });
  };

  const sortAscending = () => {
    const sorted = [...config.items].sort((a, b) => a.value - b.value);
    onConfigChange({ ...config, items: sorted });
  };

  const filteredItems = useMemo(() => {
    const q = dataSearch.trim().toLowerCase();
    return config.items
      .map((item, idx) => ({ item, idx }))
      .filter(
        ({ item }) =>
          !q ||
          item.name.toLowerCase().includes(q) ||
          item.country.toLowerCase().includes(q) ||
          (item.callout && item.callout.toLowerCase().includes(q))
      );
  }, [config.items, dataSearch]);

  const handleDownloadJson = () => {
    const blob = new Blob([JSON.stringify(config, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const slug = projectName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');
    const link = document.createElement('a');
    link.href = url;
    link.download = `${slug || 'project'}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleImportJsonFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onJsonTextChange(reader.result);
        setIsJsonModalOpen(true);
      }
    };
    reader.readAsText(file);
  };

  const tabs: ReadonlyArray<{ id: InspectorTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'design', label: 'Design', icon: Palette },
    { id: 'data', label: 'Data', icon: Table2 },
    { id: 'camera', label: 'Camera', icon: Camera },
    { id: 'audio', label: 'Audio', icon: Music },
    { id: 'ai', label: 'AI', icon: Sparkles },
  ];

  const inspectorBody = (
    <div className="flex flex-col h-full min-h-0 bg-[#121215]">
      {/* Tab Switcher */}
      <div className="p-2 border-b border-zinc-800 flex items-center gap-1 shrink-0">
        <div
          role="tablist"
          aria-label="Studio inspector sections"
          className="grid grid-cols-5 gap-1 bg-[#09090b] border border-zinc-800 p-1 rounded-lg flex-1 text-xs"
        >
          {tabs.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onTabChange(id)}
                className={`py-1.5 px-1 rounded-md font-medium flex flex-col items-center justify-center gap-0.5 whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#dc2626] text-white'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-[#18181c]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="text-[11px]">{label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close inspector drawer"
          className="lg:hidden p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Independent Scrolling Inspector Content */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 text-xs">
        {/* DESIGN TAB */}
        {activeTab === 'design' && (
          <div className="flex flex-col gap-4">
            <div>
              <label htmlFor="tpl-title" className="text-zinc-400 font-medium block mb-1.5">
                Title
              </label>
              <input
                id="tpl-title"
                value={config.title}
                onChange={(e) => updateField('title', e.target.value)}
                className="w-full bg-[#09090b] border border-zinc-800 rounded-lg px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:border-zinc-500"
              />
            </div>

            <TitleOverlaySection config={config} onPatchConfig={patchConfig} />

            <LookStylePicker config={config} onPatchConfig={patchConfig} />

            <LightingEffectsSection config={config} onPatchConfig={patchConfig} />

            <SkyModeSection config={config} onPatchConfig={patchConfig} />

            <HeightModeSection
              config={config}
              onPatchConfig={patchConfig}
              onOpenDataTab={() => onTabChange('data')}
            />

            <PillarEntranceSection config={config} onPatchConfig={patchConfig} />

            <FlagStyleSection config={config} onPatchConfig={patchConfig} />

            <LabelStyleSection config={config} onPatchConfig={patchConfig} />

            <RankStyleSection config={config} onPatchConfig={patchConfig} />

            <div>
              <label htmlFor="tpl-pace" className="text-zinc-400 font-medium block mb-1.5">
                Seconds / Pillar
              </label>
              <input
                id="tpl-pace"
                type="number"
                min={1.0}
                max={8.0}
                step={0.1}
                value={config.secondsPerItem}
                onChange={(e) =>
                  updateField('secondsPerItem', parseFloat(e.target.value) || 2)
                }
                className="w-full bg-[#09090b] border border-zinc-800 rounded-lg px-2.5 py-2 text-zinc-100 tabular-nums focus:outline-none focus:border-zinc-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="tpl-prefix" className="text-zinc-400 font-medium block mb-1.5">
                  Unit Prefix
                </label>
                <input
                  id="tpl-prefix"
                  value={config.unitPrefix}
                  onChange={(e) => updateField('unitPrefix', e.target.value)}
                  placeholder="e.g. $"
                  className="w-full bg-[#09090b] border border-zinc-800 rounded-lg px-2.5 py-2 text-zinc-100 focus:outline-none focus:border-zinc-500"
                />
              </div>
              <div>
                <label htmlFor="tpl-suffix" className="text-zinc-400 font-medium block mb-1.5">
                  Unit Suffix
                </label>
                <input
                  id="tpl-suffix"
                  value={config.unitSuffix}
                  onChange={(e) => updateField('unitSuffix', e.target.value)}
                  placeholder="e.g. MILLION"
                  className="w-full bg-[#09090b] border border-zinc-800 rounded-lg px-2.5 py-2 text-zinc-100 focus:outline-none focus:border-zinc-500"
                />
              </div>
            </div>

            <div>
              <label htmlFor="tpl-watermark" className="text-zinc-400 font-medium block mb-1.5">
                Watermark
              </label>
              <input
                id="tpl-watermark"
                value={config.watermark}
                onChange={(e) => updateField('watermark', e.target.value)}
                className="w-full bg-[#09090b] border border-zinc-800 rounded-lg px-3 py-2 text-zinc-100 focus:outline-none focus:border-zinc-500"
              />
            </div>

            <div>
              <label htmlFor="tpl-cta" className="text-zinc-400 font-medium block mb-1.5">
                Viewer Prompt
              </label>
              <input
                id="tpl-cta"
                value={config.ctaPrompt}
                onChange={(e) => updateField('ctaPrompt', e.target.value)}
                className="w-full bg-[#09090b] border border-zinc-800 rounded-lg px-3 py-2 text-zinc-100 focus:outline-none focus:border-zinc-500"
              />
            </div>

            <div className="border-t border-zinc-800 pt-3 flex items-center justify-between gap-2">
              <label
                htmlFor="tpl-scale-toggle"
                className="text-zinc-300 font-medium cursor-pointer"
              >
                Include $1k / $1M World Scale Stacks
              </label>
              <input
                id="tpl-scale-toggle"
                type="checkbox"
                checked={config.scaleIntro.enabled}
                onChange={(e) =>
                  updateField('scaleIntro', {
                    ...config.scaleIntro,
                    enabled: e.target.checked,
                  })
                }
                className="w-4 h-4 accent-[#dc2626] cursor-pointer"
              />
            </div>
          </div>
        )}

        {/* DATA TAB */}
        {activeTab === 'data' && (
          <div className="flex flex-col gap-3">
            {/* Search & Toolbar */}
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 pointer-events-none" />
              <input
                type="text"
                aria-label="Search pillars"
                placeholder="Filter pillars by name or country..."
                value={dataSearch}
                onChange={(e) => setDataSearch(e.target.value)}
                className="w-full bg-[#09090b] border border-zinc-800 rounded-lg pl-8 pr-7 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-zinc-500"
              />
              {dataSearch && (
                <button
                  type="button"
                  onClick={() => setDataSearch('')}
                  aria-label="Clear pillar filter"
                  className="absolute right-2 text-zinc-500 hover:text-zinc-200"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={sortAscending}
                  title="Sort pillars ascending by value"
                  className="bg-[#18181c] hover:bg-zinc-800 border border-zinc-800 text-zinc-200 px-2.5 py-1.5 rounded-lg font-medium flex items-center gap-1 whitespace-nowrap"
                >
                  <ArrowUpDown className="w-3.5 h-3.5" />
                  <span>Sort</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsJsonModalOpen(true)}
                  title="Import or export project JSON"
                  className="bg-[#18181c] hover:bg-zinc-800 border border-zinc-800 text-zinc-200 px-2.5 py-1.5 rounded-lg font-medium flex items-center gap-1 whitespace-nowrap"
                >
                  <Code2 className="w-3.5 h-3.5" />
                  <span>JSON</span>
                </button>
              </div>

              <button
                type="button"
                onClick={addItem}
                className="bg-[#dc2626] hover:bg-red-500 text-white px-2.5 py-1.5 rounded-lg font-semibold flex items-center gap-1 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Pillar</span>
              </button>
            </div>

            {/* Height Difference Validation Warnings */}
            {heightPlan.validationWarnings.length > 0 && (
              <div
                data-testid="height-validation-warnings"
                className="rounded-lg border border-amber-700/60 bg-amber-950/35 px-2.5 py-2 flex flex-col gap-1 text-[10px] text-amber-200"
              >
                <div className="flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  <span>
                    {heightPlan.validationWarnings.length} adjacent{' '}
                    {heightPlan.validationWarnings.length === 1 ? 'pair has' : 'pairs have'} ≥3%
                    value diff but &lt;6% height diff
                  </span>
                </div>
                <div className="max-h-24 overflow-y-auto flex flex-col gap-0.5 text-[10px] text-amber-100/90 tabular-nums">
                  {heightPlan.validationWarnings.map((w) => (
                    <div key={`${w.prevIndex}-${w.index}`} className="truncate">
                      • {w.prevName} → {w.name}: +{w.valueDiffPct.toFixed(1)}% value vs{' '}
                      {w.heightDiffPct.toFixed(1)}% height
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Collapsible Height / Volume Debug Table */}
            <div className="rounded-lg border border-zinc-800 bg-[#09090b] overflow-hidden">
              <button
                type="button"
                data-testid="toggle-debug-table-btn"
                onClick={() => setShowDebugTable((v) => !v)}
                className="w-full px-2.5 py-1.5 flex items-center justify-between text-[11px] text-zinc-200 hover:bg-zinc-900/70 transition-colors"
              >
                <span className="font-semibold">
                  Height Debug Table ({heightPlan.debugRows.length})
                </span>
                <span className="text-[10px] text-zinc-400 tabular-nums">
                  {heightPlan.mode === 'realComparison'
                    ? `a=${heightPlan.widthGrowthExponent.toFixed(3)} • s₀=${heightPlan.unitCubeSide.toFixed(1)}`
                    : heightPlan.mode}
                  {showDebugTable ? ' ▾' : ' ▸'}
                </span>
              </button>
              {showDebugTable && (
                <div
                  data-testid="height-debug-table"
                  className="max-h-56 overflow-auto border-t border-zinc-800/80"
                >
                  <table className="w-full text-[9.5px] tabular-nums border-collapse">
                    <thead className="sticky top-0 bg-zinc-950 text-zinc-400">
                      <tr>
                        <th className="text-left px-1.5 py-1 font-medium">#</th>
                        <th className="text-left px-1.5 py-1 font-medium">Name</th>
                        <th className="text-right px-1.5 py-1 font-medium">Val</th>
                        <th className="text-right px-1.5 py-1 font-medium">r</th>
                        <th className="text-right px-1.5 py-1 font-medium">W×D</th>
                        <th className="text-right px-1.5 py-1 font-medium">H</th>
                        <th
                          className="text-right px-1.5 py-1 font-medium"
                          title="h × w² / (s₀³ × r)"
                        >
                          VolChk
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/60 text-zinc-300">
                      {heightPlan.debugRows.map((row) => {
                        const ok = Math.abs(row.volumeCheck - 1) < 0.015;
                        return (
                          <tr key={row.index} className="hover:bg-zinc-900/50">
                            <td className="px-1.5 py-1 text-zinc-500">{row.rank}</td>
                            <td className="px-1.5 py-1 max-w-[92px] truncate" title={row.name}>
                              {row.name}
                            </td>
                            <td className="px-1.5 py-1 text-right">{row.value.toFixed(1)}</td>
                            <td className="px-1.5 py-1 text-right">{row.ratioR.toFixed(1)}</td>
                            <td className="px-1.5 py-1 text-right">
                              {row.width.toFixed(2)}×{row.depth.toFixed(2)}
                            </td>
                            <td className="px-1.5 py-1 text-right text-zinc-100 font-medium">
                              {row.height.toFixed(2)}
                            </td>
                            <td
                              className={`px-1.5 py-1 text-right font-semibold ${
                                heightPlan.mode === 'realComparison'
                                  ? ok
                                    ? 'text-emerald-400'
                                    : 'text-amber-400'
                                  : 'text-zinc-500'
                              }`}
                            >
                              {row.volumeCheck.toFixed(2)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Data Table Rows */}
            {filteredItems.length === 0 ? (
              <div className="border border-dashed border-zinc-800 rounded-lg p-5 text-center flex flex-col items-center gap-2">
                <span className="text-zinc-400">No pillars match "{dataSearch}"</span>
                <button
                  type="button"
                  onClick={() => setDataSearch('')}
                  className="px-2.5 py-1 rounded-lg bg-[#18181c] border border-zinc-800 text-zinc-200"
                >
                  Show all {config.items.length} pillars
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {filteredItems.map(({ item, idx }) => {
                  const isDropTarget = dragOverRowIdx === idx && dragRowIdx !== idx;
                  return (
                    <div
                      key={`${idx}-${item.name}`}
                      draggable={!dataSearch}
                      onDragStart={(e) => {
                        setDragRowIdx(idx);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragOver={(e) => {
                        if (dragRowIdx === null || dragRowIdx === idx) return;
                        e.preventDefault();
                        setDragOverRowIdx(idx);
                      }}
                      onDragLeave={() => {
                        if (dragOverRowIdx === idx) setDragOverRowIdx(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (dragRowIdx !== null && dragRowIdx !== idx) {
                          moveItem(dragRowIdx, idx);
                        }
                        setDragRowIdx(null);
                        setDragOverRowIdx(null);
                      }}
                      onDragEnd={() => {
                        setDragRowIdx(null);
                        setDragOverRowIdx(null);
                      }}
                      className={`bg-[#09090b] border rounded-lg p-2.5 flex flex-col gap-2 transition-colors ${
                        isDropTarget ? 'border-[#dc2626]' : 'border-zinc-800'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`text-zinc-600 shrink-0 ${
                            dataSearch ? 'opacity-30' : 'cursor-grab active:cursor-grabbing'
                          }`}
                          title={dataSearch ? 'Clear filter to drag reorder' : 'Drag to reorder'}
                        >
                          <GripVertical className="w-3.5 h-3.5" />
                        </span>
                        <span className="text-zinc-500 tabular-nums w-6 shrink-0">
                          #{idx + 1}
                        </span>
                        <input
                          aria-label={`Item ${idx + 1} name`}
                          value={item.name}
                          onChange={(e) => updateItem(idx, { name: e.target.value })}
                          className="flex-1 min-w-0 bg-[#121215] border border-zinc-800 rounded px-2 py-1 text-zinc-100 focus:outline-none focus:border-zinc-500"
                          placeholder="Name"
                        />
                        <input
                          aria-label={`Item ${idx + 1} value`}
                          type="number"
                          step="any"
                          value={item.value}
                          onChange={(e) =>
                            updateItem(idx, { value: parseFloat(e.target.value) || 0 })
                          }
                          className="w-20 bg-[#121215] border border-zinc-800 rounded px-2 py-1 text-zinc-100 tabular-nums focus:outline-none focus:border-zinc-500"
                        />
                        <button
                          type="button"
                          onClick={() => moveItem(idx, idx - 1)}
                          disabled={idx === 0}
                          aria-label={`Move ${item.name} up`}
                          title="Move up"
                          className="p-1 rounded text-zinc-500 hover:text-zinc-200 disabled:opacity-25"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveItem(idx, idx + 1)}
                          disabled={idx === config.items.length - 1}
                          aria-label={`Move ${item.name} down`}
                          title="Move down"
                          className="p-1 rounded text-zinc-500 hover:text-zinc-200 disabled:opacity-25"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove ${item.name}`}
                          onClick={() => onRequestDeleteItem(idx, item.name)}
                          disabled={config.items.length <= 2}
                          title={
                            config.items.length <= 2
                              ? 'At least 2 pillars are required'
                              : 'Delete pillar'
                          }
                          className="text-zinc-500 hover:text-red-400 disabled:opacity-25 p-1 shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <input
                          aria-label={`Item ${idx + 1} country`}
                          value={item.country}
                          onChange={(e) => updateItem(idx, { country: e.target.value })}
                          className="flex-1 min-w-0 bg-[#121215] border border-zinc-800 rounded px-2 py-1 text-zinc-300 focus:outline-none focus:border-zinc-500"
                          placeholder="Country / Tag"
                        />
                        <input
                          aria-label={`Item ${idx + 1} color`}
                          type="color"
                          value={item.accentColor || '#dc2626'}
                          onChange={(e) => updateItem(idx, { accentColor: e.target.value })}
                          title="Pillar accent color"
                          className="w-7 h-7 rounded border border-zinc-800 bg-[#121215] cursor-pointer p-0.5 shrink-0"
                        />
                        <label className="bg-[#121215] hover:bg-zinc-800 border border-zinc-800 rounded px-2.5 py-1 flex items-center justify-center gap-1 cursor-pointer text-zinc-300 whitespace-nowrap shrink-0">
                          <Upload className="w-3 h-3 shrink-0" />
                          <span>{item.imageUrl ? 'Photo' : 'Upload'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) onImageUpload(idx, file);
                            }}
                          />
                        </label>
                      </div>

                      <div className="flex items-center gap-2">
                        <input
                          aria-label={`Item ${idx + 1} callout`}
                          value={item.callout || ''}
                          onChange={(e) =>
                            updateItem(idx, { callout: e.target.value || undefined })
                          }
                          className="flex-1 min-w-0 bg-[#121215] border border-zinc-800 rounded px-2 py-1 text-zinc-300 focus:outline-none focus:border-zinc-500"
                          placeholder="Info card text (optional)"
                        />
                        {(config.theme === 'trophy' || typeof item.trophyCount === 'number') && (
                          <input
                            aria-label={`Item ${idx + 1} trophy count`}
                            type="number"
                            min={1}
                            max={5}
                            value={item.trophyCount ?? 1}
                            onChange={(e) =>
                              updateItem(idx, {
                                trophyCount: Math.max(
                                  1,
                                  Math.min(5, parseInt(e.target.value, 10) || 1)
                                ),
                              })
                            }
                            title="3D Golden Trophies (1-5)"
                            className="w-12 bg-[#121215] border border-zinc-800 rounded px-2 py-1 text-zinc-200 tabular-nums shrink-0"
                          />
                        )}
                      </div>

                      <div className="border-t border-zinc-900 pt-1.5 flex flex-col gap-2 text-[11px]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-zinc-400">Media</span>
                          <div
                            role="group"
                            aria-label={`Item ${idx + 1} media type`}
                            className="grid grid-cols-2 gap-0.5 bg-[#121215] p-0.5 rounded border border-zinc-800"
                          >
                            {(
                              [
                                { id: 'image', label: 'Image' },
                                { id: 'video', label: 'Video' },
                              ] as const
                            ).map((opt) => {
                              const active = (item.mediaType ?? 'image') === opt.id;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  data-testid={`item-media-${opt.id}-${idx}`}
                                  aria-pressed={active}
                                  onClick={() => updateItem(idx, { mediaType: opt.id })}
                                  className={`px-2 py-0.5 rounded text-[10px] font-medium transition-colors ${
                                    active
                                      ? 'bg-[#dc2626] text-white'
                                      : 'text-zinc-400 hover:text-zinc-200'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {item.mediaType === 'video' && (
                          <div
                            className="bg-[#121215] border border-zinc-800 rounded p-2 flex flex-col gap-2"
                            data-testid={`item-video-panel-${idx}`}
                          >
                            <div className="text-[10px] text-amber-300/90">
                              {PILLAR_VIDEO_RIGHTS_NOTICE}
                            </div>

                            <div className="flex items-center gap-1.5">
                              <label className="bg-[#18181c] hover:bg-zinc-800 border border-zinc-700 rounded px-2 py-1 flex items-center gap-1 cursor-pointer text-zinc-200 shrink-0">
                                <Upload className="w-3 h-3" />
                                <span>{item.videoUrl ? 'Replace Video' : 'Upload MP4/WebM'}</span>
                                <input
                                  type="file"
                                  accept="video/mp4,video/webm,.mp4,.webm"
                                  data-testid={`item-video-upload-${idx}`}
                                  className="hidden"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (!file) return;
                                    const err = onVideoUpload(idx, file);
                                    setVideoErrors((prev) => {
                                      const next = { ...prev };
                                      if (err) next[idx] = err;
                                      else delete next[idx];
                                      return next;
                                    });
                                    e.target.value = '';
                                  }}
                                />
                              </label>
                              {item.videoUrl && (
                                <button
                                  type="button"
                                  data-testid={`item-video-clear-${idx}`}
                                  onClick={() => {
                                    onClearVideo(idx);
                                    setVideoErrors((prev) => {
                                      const next = { ...prev };
                                      delete next[idx];
                                      return next;
                                    });
                                  }}
                                  className="px-2 py-1 rounded border border-zinc-700 text-zinc-400 hover:text-red-400 text-[10px]"
                                >
                                  Clear
                                </button>
                              )}
                            </div>

                            <input
                              aria-label={`Item ${idx + 1} video URL`}
                              data-testid={`item-video-url-${idx}`}
                              value={item.videoUrl || ''}
                              onChange={(e) =>
                                updateItem(idx, { videoUrl: e.target.value || undefined })
                              }
                              placeholder="Or paste MP4/WebM URL (<= 50MB)"
                              className="w-full bg-[#09090b] border border-zinc-800 rounded px-2 py-1 text-zinc-200 text-[10px] focus:outline-none focus:border-zinc-500"
                            />

                            {videoErrors[idx] && (
                              <div
                                className="text-[10px] text-red-400 bg-red-950/40 border border-red-900/50 rounded px-2 py-1"
                                data-testid={`item-video-error-${idx}`}
                              >
                                {videoErrors[idx]}
                              </div>
                            )}

                            {item.videoUrl && (
                              <div className="flex items-center gap-2">
                                <video
                                  src={item.videoUrl}
                                  muted
                                  playsInline
                                  preload="metadata"
                                  className="w-16 h-10 object-cover rounded border border-zinc-800 bg-black shrink-0"
                                />
                                <div className="flex-1 min-w-0 grid grid-cols-2 gap-1.5">
                                  <label className="flex flex-col gap-0.5 text-[10px] text-zinc-400">
                                    <span>Start (s)</span>
                                    <input
                                      type="number"
                                      min={0}
                                      step={0.1}
                                      value={item.videoTrimStart ?? 0}
                                      onChange={(e) =>
                                        updateItem(idx, {
                                          videoTrimStart: Math.max(0, parseFloat(e.target.value) || 0),
                                        })
                                      }
                                      className="bg-[#09090b] border border-zinc-800 rounded px-1.5 py-0.5 text-zinc-100 tabular-nums"
                                    />
                                  </label>
                                  <label className="flex flex-col gap-0.5 text-[10px] text-zinc-400">
                                    <span>End (s)</span>
                                    <input
                                      type="number"
                                      min={0.1}
                                      step={0.1}
                                      value={item.videoTrimEnd ?? ''}
                                      placeholder="Full"
                                      onChange={(e) => {
                                        const v = parseFloat(e.target.value);
                                        updateItem(idx, {
                                          videoTrimEnd: Number.isFinite(v) && v > 0 ? v : undefined,
                                        });
                                      }}
                                      className="bg-[#09090b] border border-zinc-800 rounded px-1.5 py-0.5 text-zinc-100 tabular-nums"
                                    />
                                  </label>
                                </div>
                              </div>
                            )}

                            <div className="grid grid-cols-2 gap-1.5">
                              <label className="flex items-center justify-between gap-1 text-[10px] text-zinc-400">
                                <span>Fit</span>
                                <select
                                  value={item.videoFit ?? 'cover'}
                                  onChange={(e) =>
                                    updateItem(idx, {
                                      videoFit: e.target.value as 'cover' | 'contain',
                                    })
                                  }
                                  className="bg-[#09090b] border border-zinc-800 rounded px-1.5 py-0.5 text-zinc-100"
                                >
                                  <option value="cover">Cover</option>
                                  <option value="contain">Contain</option>
                                </select>
                              </label>
                              <label className="flex items-center justify-between gap-1 text-[10px] text-zinc-400">
                                <span>Speed</span>
                                <select
                                  value={item.videoSpeed ?? 1}
                                  onChange={(e) =>
                                    updateItem(idx, {
                                      videoSpeed: parseFloat(e.target.value) || 1,
                                    })
                                  }
                                  className="bg-[#09090b] border border-zinc-800 rounded px-1.5 py-0.5 text-zinc-100 tabular-nums"
                                >
                                  <option value={0.5}>0.5x</option>
                                  <option value={0.75}>0.75x</option>
                                  <option value={1}>1.0x</option>
                                  <option value={1.5}>1.5x</option>
                                  <option value={2}>2.0x</option>
                                </select>
                              </label>
                            </div>

                            <div className="flex items-center justify-between gap-2 text-[10px]">
                              <label className="flex items-center gap-1.5 text-zinc-300 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={item.videoLoop !== false}
                                  onChange={(e) =>
                                    updateItem(idx, {
                                      videoLoop: e.target.checked,
                                      videoFreezeLastFrame: !e.target.checked,
                                    })
                                  }
                                  className="accent-[#dc2626]"
                                />
                                <span>Loop (or freeze last frame)</span>
                              </label>
                              <label className="flex items-center gap-1.5 text-zinc-300 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={item.videoMuted !== false}
                                  onChange={(e) =>
                                    updateItem(idx, { videoMuted: e.target.checked })
                                  }
                                  className="accent-[#dc2626]"
                                />
                                <span>Muted</span>
                              </label>
                            </div>

                            {item.videoMuted === false && (
                              <div className="flex items-center gap-2 text-[10px]">
                                <span className="text-zinc-400 shrink-0">Audio Volume</span>
                                <input
                                  type="range"
                                  min={0}
                                  max={100}
                                  step={5}
                                  value={item.videoVolume ?? 80}
                                  onChange={(e) =>
                                    updateItem(idx, {
                                      videoVolume: parseInt(e.target.value, 10),
                                    })
                                  }
                                  className="flex-1 accent-[#dc2626]"
                                />
                                <span className="text-zinc-200 tabular-nums w-8 text-right">
                                  {item.videoVolume ?? 80}%
                                </span>
                              </div>
                            )}

                            <div className="text-[10px] text-zinc-500">
                              Fallback poster uses the uploaded Photo above if video fails to load.
                            </div>
                          </div>
                        )}
                      </div>

                      {config.scaleCurve === 'manual' && (
                        <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px]">
                          <span className="text-zinc-400">Manual Height (% of tallest)</span>
                          <div className="flex items-center gap-1.5">
                            <input
                              aria-label={`Item ${idx + 1} manual height %`}
                              data-testid={`manual-height-input-${idx}`}
                              type="number"
                              min={1}
                              max={100}
                              value={
                                item.manualHeightPct ??
                                computeDefaultManualPct(
                                  item.value,
                                  Math.min(...config.items.map((x) => x.value)),
                                  Math.max(...config.items.map((x) => x.value))
                                )
                              }
                              onChange={(e) =>
                                updateItem(idx, {
                                  manualHeightPct: Math.max(
                                    1,
                                    Math.min(100, parseInt(e.target.value, 10) || 1)
                                  ),
                                })
                              }
                              className="w-16 bg-[#121215] border border-zinc-800 rounded px-2 py-0.5 text-zinc-100 tabular-nums text-right"
                            />
                            <span className="text-zinc-500">%</span>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* CAMERA TAB */}
        {activeTab === 'camera' && (
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-200 font-semibold">Camera Settings</span>
              <button
                type="button"
                onClick={onRequestResetCamera}
                className="text-zinc-300 hover:text-white flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#09090b] border border-zinc-800 hover:border-zinc-700 transition-colors"
                title="Reset camera zoom, yaw, pitch, and mode"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            </div>

            <PillarLayoutSection
              config={config}
              onPatchConfig={patchConfig}
            />

            <CameraModeSection
              config={config}
              aspectMode={aspectMode}
              cameraControl={cameraControl}
              showCameraPath={showCameraPath}
              selectedKeyframeId={selectedKeyframeId}
              getCurrentTime={getCurrentTime}
              onToggleShowCameraPath={onToggleShowCameraPath}
              onSelectKeyframeId={onSelectKeyframeId}
              onJumpToTime={onJumpToTime}
              onPatchConfig={patchConfig}
            />

            <div>
              <span className="text-zinc-400 font-medium block mb-1.5">Camera Control Mode</span>
              <div
                role="group"
                aria-label="Camera control mode"
                className="grid grid-cols-2 gap-1 bg-[#09090b] p-1 rounded-lg border border-zinc-800"
              >
                {(
                  [
                    { id: 'auto', label: 'Auto Path' },
                    { id: 'manual', label: 'Manual Lock' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    aria-pressed={cameraControl.mode === m.id}
                    onClick={() => updateCamera({ mode: m.id as CameraControlMode })}
                    className={`py-1.5 px-2 rounded-md font-medium transition-colors ${
                      cameraControl.mode === m.id
                        ? 'bg-[#dc2626] text-white'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {cameraControl.mode === 'manual' && (
              <div>
                <label htmlFor="cam-target" className="text-zinc-400 font-medium block mb-1.5">
                  Focus Target
                </label>
                <select
                  id="cam-target"
                  value={cameraControl.targetIndex}
                  onChange={(e) =>
                    updateCamera({ targetIndex: parseInt(e.target.value, 10) })
                  }
                  className="w-full bg-[#09090b] border border-zinc-800 rounded-lg px-3 py-2 text-zinc-100 focus:outline-none focus:border-zinc-500"
                >
                  <option value={-2}>Follow Active Timeline</option>
                  <option value={-1}>Full Row Overview</option>
                  {config.items.map((item, idx) => (
                    <option key={`${idx}-${item.name}`} value={idx}>
                      #{config.items.length - idx} · {item.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="bg-[#09090b] border border-zinc-800 rounded-lg p-3 flex flex-col gap-3">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="cam-zoom" className="text-zinc-300 font-medium">
                    Zoom
                  </label>
                  <span className="text-zinc-300 tabular-nums">
                    {cameraControl.zoom.toFixed(2)}x
                  </span>
                </div>
                <input
                  id="cam-zoom"
                  type="range"
                  min={0.45}
                  max={2.2}
                  step={0.05}
                  value={cameraControl.zoom}
                  onChange={(e) => updateCamera({ zoom: parseFloat(e.target.value) })}
                  className="w-full accent-[#dc2626] cursor-pointer"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="cam-yaw" className="text-zinc-300 font-medium">
                    Angle (Yaw)
                  </label>
                  <span className="text-zinc-300 tabular-nums">
                    {cameraControl.horizontalAngle > 0 ? '+' : ''}
                    {Math.round(cameraControl.horizontalAngle)}°
                  </span>
                </div>
                <input
                  id="cam-yaw"
                  type="range"
                  min={-75}
                  max={75}
                  step={1}
                  value={cameraControl.horizontalAngle}
                  onChange={(e) =>
                    updateCamera({ horizontalAngle: parseFloat(e.target.value) })
                  }
                  className="w-full accent-[#dc2626] cursor-pointer"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="cam-pitch" className="text-zinc-300 font-medium">
                    Tilt (Pitch)
                  </label>
                  <span className="text-zinc-300 tabular-nums">
                    {cameraControl.verticalAngle > 0 ? '+' : ''}
                    {Math.round(cameraControl.verticalAngle)}°
                  </span>
                </div>
                <input
                  id="cam-pitch"
                  type="range"
                  min={-15}
                  max={45}
                  step={1}
                  value={cameraControl.verticalAngle}
                  onChange={(e) =>
                    updateCamera({ verticalAngle: parseFloat(e.target.value) })
                  }
                  className="w-full accent-[#dc2626] cursor-pointer"
                />
              </div>
            </div>
          </div>
        )}

        {/* AUDIO TAB */}
        {activeTab === 'audio' && (
          <div className="flex flex-col gap-4">
            <div className="bg-[#09090b] border border-zinc-800 rounded-lg p-3 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-zinc-200 font-semibold">Background Soundtrack</span>
                {bgMusicName && (
                  <button
                    type="button"
                    onClick={onClearMusic}
                    className="text-zinc-400 hover:text-red-400 text-[11px] font-medium"
                  >
                    Remove
                  </button>
                )}
              </div>

              <label className="bg-[#121215] hover:bg-zinc-800 border border-zinc-800 rounded-lg px-3 py-2.5 flex items-center justify-between cursor-pointer transition-colors">
                <span className="flex items-center gap-2 text-zinc-300 truncate">
                  <Music className="w-4 h-4 text-zinc-400 shrink-0" />
                  <span className="truncate">
                    {bgMusicName || 'Upload .mp3 / .wav soundtrack'}
                  </span>
                </span>
                <input
                  type="file"
                  accept="audio/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) onMusicUpload(file);
                  }}
                />
              </label>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label htmlFor="audio-volume" className="text-zinc-300 font-medium">
                    Soundtrack Volume
                  </label>
                  <span className="text-zinc-300 tabular-nums">{musicVolume}%</span>
                </div>
                <input
                  id="audio-volume"
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={musicVolume}
                  onChange={(e) => onMusicVolumeChange(parseInt(e.target.value, 10))}
                  className="w-full accent-[#dc2626] cursor-pointer"
                />
              </div>
            </div>

            <div className="bg-[#09090b] border border-zinc-800 rounded-lg p-3 flex items-center justify-between">
              <div>
                <div className="text-zinc-200 font-medium">Master Audio Output</div>
                <div className="text-[11px] text-zinc-500 mt-0.5">
                  Controls uploaded soundtrack &amp; pillar video audio
                </div>
              </div>
              <button
                type="button"
                onClick={onToggleMute}
                aria-pressed={isMuted}
                className={`px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors ${
                  isMuted
                    ? 'bg-[#18181c] border-zinc-700 text-zinc-400'
                    : 'bg-[#dc2626] border-[#dc2626] text-white'
                }`}
              >
                {isMuted ? (
                  <>
                    <VolumeX className="w-3.5 h-3.5" />
                    <span>Muted</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>Active</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* AI TAB */}
        {activeTab === 'ai' && (
          <div className="flex flex-col gap-3">
            <div>
              <label
                htmlFor="ai-topic-prompt"
                className="text-zinc-400 font-medium block mb-1.5"
              >
                Generate Comparison Video Topic
              </label>
              <textarea
                id="ai-topic-prompt"
                rows={4}
                value={aiPrompt}
                onChange={(e) => onAiPromptChange(e.target.value)}
                placeholder="e.g. Top 15 Richest Athletes in History ($M)"
                className="w-full bg-[#09090b] border border-zinc-800 rounded-lg px-3 py-2.5 text-sm text-zinc-100 focus:outline-none focus:border-zinc-500"
              />
            </div>

            <button
              type="button"
              onClick={onGenerateAI}
              disabled={isGenerating || !aiPrompt.trim()}
              className="w-full bg-[#dc2626] hover:bg-red-500 disabled:bg-zinc-800 disabled:text-zinc-500 text-white py-2.5 px-4 rounded-lg font-semibold text-xs flex items-center justify-center gap-2 transition-colors"
            >
              {isGenerating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>{isGenerating ? 'Generating Template...' : 'Generate 3D Video'}</span>
            </button>

            <div className="border-t border-zinc-800 pt-3 flex flex-col gap-2">
              <span className="text-zinc-400 font-medium">Topic Ideas</span>
              <div className="flex flex-col gap-1.5">
                {[
                  'Top 15 Richest Footballers in History ($M)',
                  'Top 15 Fastest Supercars in Top Speed (km/h)',
                  'Top 15 Most Populous Countries (Millions)',
                ].map((idea) => (
                  <button
                    key={idea}
                    type="button"
                    onClick={() => onAiPromptChange(idea)}
                    className="bg-[#09090b] hover:bg-[#18181c] border border-zinc-800 px-3 py-2 rounded-lg text-left text-zinc-300 transition-colors"
                  >
                    {idea}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Right Inspector Rail */}
      <aside
        aria-label="Studio inspector"
        className="hidden lg:flex flex-col w-[340px] xl:w-[376px] shrink-0 border-l border-zinc-800 bg-[#121215] min-h-0"
      >
        {inspectorBody}
      </aside>

      {/* Mobile / Narrow Slide-Over Inspector Drawer */}
      {isMobileOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-black/70 flex justify-end"
          onClick={onCloseMobile}
        >
          <aside
            aria-label="Inspector drawer"
            className="w-[340px] max-w-[90vw] h-full border-l border-zinc-800 bg-[#121215] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {inspectorBody}
          </aside>
        </div>
      )}

      {/* JSON Import / Export Modal */}
      {isJsonModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="json-modal-title"
          className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
          onClick={() => setIsJsonModalOpen(false)}
        >
          <div
            className="w-full max-w-2xl bg-[#121215] border border-zinc-800 rounded-lg overflow-hidden flex flex-col max-h-[85vh]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between">
              <h3 id="json-modal-title" className="text-sm font-semibold text-zinc-100">
                Project JSON Import / Export
              </h3>
              <button
                type="button"
                onClick={() => setIsJsonModalOpen(false)}
                aria-label="Close JSON dialog"
                className="p-1 rounded-lg text-zinc-400 hover:text-white hover:bg-zinc-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 flex flex-col gap-3 flex-1 min-h-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <label className="bg-[#18181c] hover:bg-zinc-800 border border-zinc-800 text-zinc-200 px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Import .json File</span>
                    <input
                      type="file"
                      accept="application/json,.json"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleImportJsonFile(file);
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={handleDownloadJson}
                    className="bg-[#18181c] hover:bg-zinc-800 border border-zinc-800 text-zinc-200 px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export .json File</span>
                  </button>
                </div>
                <span className="text-[11px] text-zinc-500">
                  Paste or edit JSON below and click Apply
                </span>
              </div>

              <textarea
                aria-label="Project JSON data"
                value={jsonText}
                onChange={(e) => onJsonTextChange(e.target.value)}
                rows={16}
                className="w-full flex-1 bg-[#09090b] border border-zinc-800 rounded-lg p-3 font-mono text-[11px] text-zinc-200 focus:outline-none focus:border-zinc-500"
              />
            </div>

            <div className="px-4 py-3 border-t border-zinc-800 bg-[#09090b] flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsJsonModalOpen(false)}
                className="px-3.5 py-2 rounded-lg text-xs font-medium bg-[#18181c] hover:bg-zinc-800 text-zinc-300 border border-zinc-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const ok = onApplyJson();
                  if (ok) setIsJsonModalOpen(false);
                }}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#dc2626] hover:bg-red-500 text-white"
              >
                Apply JSON
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
