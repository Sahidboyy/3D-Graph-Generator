import React, { useEffect, useState } from 'react';
import { CheckCircle2, Film, Loader2, Monitor, Smartphone, X, AlertCircle, AlertTriangle, Zap } from 'lucide-react';
import {
  getExportDimensions,
  type AspectMode,
  type ExportFps,
  type ExportResolution,
  type ExportSegments,
} from '../types/template';
import { buildSegmentFileBaseName } from '../engine/performance';
import { formatDurationCompact, formatTimeRemaining } from '../utils/projects';

interface ExportDialogProps {
  isOpen: boolean;
  projectName: string;
  pillarCount: number;
  totalDurationSec: number;
  hasSoundtrack: boolean;
  isMuted: boolean;
  aspectMode: AspectMode;
  resolution: ExportResolution;
  fps: ExportFps;
  segments: ExportSegments;
  isMobileDevice: boolean;
  isExporting: boolean;
  progressPct: number;
  elapsedSec: number;
  statusMsg: string;
  statusIsError: boolean;
  exportCompleted: boolean;
  onResolutionChange: (res: ExportResolution) => void;
  onFpsChange: (fps: ExportFps) => void;
  onAspectModeChange: (aspect: AspectMode) => void;
  onSegmentsChange: (segments: ExportSegments) => void;
  onStartExport: () => void;
  onStartQuickTestExport?: (startRank: number, endRank: number) => void;
  getRangeDurationSec?: (startRank: number, endRank: number) => number;
  onCancelExport: () => void;
  onClose: () => void;
}

export const ExportDialog: React.FC<ExportDialogProps> = ({
  isOpen,
  projectName,
  pillarCount,
  totalDurationSec,
  hasSoundtrack,
  isMuted,
  aspectMode,
  resolution,
  fps,
  segments,
  isMobileDevice,
  isExporting,
  progressPct,
  elapsedSec,
  statusMsg,
  statusIsError,
  exportCompleted,
  onResolutionChange,
  onFpsChange,
  onAspectModeChange,
  onSegmentsChange,
  onStartExport,
  onStartQuickTestExport,
  getRangeDurationSec,
  onCancelExport,
  onClose,
}) => {
  const defaultStartRank = Math.min(pillarCount, Math.max(2, Math.min(10, pillarCount)));
  const defaultEndRank = 1;
  const [quickStartRank, setQuickStartRank] = useState<number>(defaultStartRank);
  const [quickEndRank, setQuickEndRank] = useState<number>(defaultEndRank);

  useEffect(() => {
    setQuickStartRank((prev) => Math.max(1, Math.min(pillarCount, prev)));
    setQuickEndRank((prev) => Math.max(1, Math.min(pillarCount, prev)));
  }, [pillarCount]);
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isExporting) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, isExporting, onClose]);

  if (!isOpen) return null;

  const dims = getExportDimensions(resolution, aspectMode);
  const etaText = formatTimeRemaining(elapsedSec, progressPct);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="export-dialog-title"
      className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4"
      onClick={() => {
        if (!isExporting) onClose();
      }}
    >
      <div
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-[#121215] border border-zinc-800 rounded-lg flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-zinc-800 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 id="export-dialog-title" className="text-sm font-semibold text-zinc-100">
              Export MP4 Video
            </h2>
            <p className="text-xs text-zinc-400 truncate mt-0.5">{projectName}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isExporting}
            aria-label="Close export dialog"
            title={isExporting ? 'Cancel export before closing' : 'Close'}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 disabled:opacity-40 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 flex flex-col gap-4 text-xs">
          {/* Resolution */}
          <div>
            <span className="text-zinc-400 font-medium block mb-2">Resolution</span>
            <div
              role="group"
              aria-label="Export resolution"
              className="grid grid-cols-3 gap-2"
            >
              {(
                [
                  { id: '720p', label: '720p HD' },
                  { id: '1080p', label: '1080p Full HD' },
                  { id: '4k', label: '4K UHD' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={resolution === opt.id}
                  disabled={isExporting}
                  onClick={() => onResolutionChange(opt.id)}
                  className={`px-3 py-2 rounded-lg border font-medium transition-colors disabled:opacity-50 ${
                    resolution === opt.id
                      ? 'bg-[#18181c] border-[#dc2626] text-white'
                      : 'bg-[#09090b] border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* FPS & Aspect Ratio */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <span className="text-zinc-400 font-medium block mb-2">Frame Rate</span>
              <div role="group" aria-label="Export frame rate" className="grid grid-cols-2 gap-2">
                {([30, 60] as const).map((fpsOpt) => (
                  <button
                    key={fpsOpt}
                    type="button"
                    aria-pressed={fps === fpsOpt}
                    disabled={isExporting}
                    onClick={() => onFpsChange(fpsOpt)}
                    className={`px-3 py-2 rounded-lg border font-medium transition-colors disabled:opacity-50 ${
                      fps === fpsOpt
                        ? 'bg-[#18181c] border-[#dc2626] text-white'
                        : 'bg-[#09090b] border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700'
                    }`}
                  >
                    {fpsOpt} FPS
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="text-zinc-400 font-medium block mb-2">Aspect Ratio</span>
              <div role="group" aria-label="Export aspect ratio" className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  aria-pressed={aspectMode === '16:9'}
                  disabled={isExporting}
                  onClick={() => onAspectModeChange('16:9')}
                  className={`px-2.5 py-2 rounded-lg border font-medium flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 ${
                    aspectMode === '16:9'
                      ? 'bg-[#18181c] border-[#dc2626] text-white'
                      : 'bg-[#09090b] border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" />
                  <span>16:9</span>
                </button>
                <button
                  type="button"
                  aria-pressed={aspectMode === '9:16'}
                  disabled={isExporting}
                  onClick={() => onAspectModeChange('9:16')}
                  className={`px-2.5 py-2 rounded-lg border font-medium flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 ${
                    aspectMode === '9:16'
                      ? 'bg-[#18181c] border-[#dc2626] text-white'
                      : 'bg-[#09090b] border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>9:16</span>
                </button>
              </div>
            </div>
          </div>

          {/* Export in segments */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-zinc-400 font-medium">Export in segments</span>
              {segments > 1 && (
                <span className="text-[11px] text-zinc-400 truncate max-w-[230px]">
                  Saves {buildSegmentFileBaseName(projectName, aspectMode, resolution, fps, 0, segments)}.mp4…
                </span>
              )}
            </div>
            <div role="group" aria-label="Export segments" className="grid grid-cols-4 gap-2">
              {([1, 2, 3, 4] as const).map((segOpt) => (
                <button
                  key={segOpt}
                  type="button"
                  aria-pressed={segments === segOpt}
                  disabled={isExporting}
                  onClick={() => onSegmentsChange(segOpt)}
                  className={`px-2.5 py-2 rounded-lg border font-medium transition-colors disabled:opacity-50 ${
                    segments === segOpt
                      ? 'bg-[#18181c] border-[#dc2626] text-white'
                      : 'bg-[#09090b] border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700'
                  }`}
                >
                  {segOpt === 1 ? '1 part' : `${segOpt} parts`}
                </button>
              ))}
            </div>
          </div>

          {isMobileDevice && (
            <div
              data-testid="mobile-export-warning"
              className="bg-amber-950/35 border border-amber-800/60 rounded-lg px-3 py-2.5 flex items-start gap-2 text-amber-200"
            >
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="text-[11px] leading-relaxed">
                <span className="font-semibold text-amber-100 block">
                  Mobile memory tip
                </span>
                Long 1080p or 4K exports can exceed phone browser memory. Switch Resolution to{' '}
                <span className="font-semibold text-amber-100">720p HD</span> or choose{' '}
                <span className="font-semibold text-amber-100">2–4 parts</span> above for reliable downloads.
              </div>
            </div>
          )}

          {/* Export Summary */}
          <div className="bg-[#09090b] border border-zinc-800 rounded-lg p-3 grid grid-cols-1 sm:grid-cols-2 gap-y-2 gap-x-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-zinc-500">Dimensions</span>
              <span className="text-zinc-200 font-medium tabular-nums whitespace-nowrap">
                {dims.width} × {dims.height}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-zinc-500">Duration</span>
              <span className="text-zinc-200 font-medium tabular-nums">
                {formatDurationCompact(totalDurationSec)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-zinc-500">Pillars</span>
              <span className="text-zinc-200 font-medium tabular-nums">{pillarCount}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-zinc-500">Render Preset</span>
              <span className="text-zinc-200 font-medium">Final</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-zinc-500">Output</span>
              <span className="text-zinc-200 font-medium">
                {segments === 1 ? 'Single MP4' : `${segments} MP4 parts`}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-zinc-500">Audio Mix</span>
              <span className="text-zinc-200 font-medium">
                {isMuted ? 'Muted' : hasSoundtrack ? 'Music Track' : 'No Soundtrack'}
              </span>
            </div>
          </div>

          {/* Quick Test Export (640x360, 30fps, exact same camera path) */}
          {onStartQuickTestExport && pillarCount >= 1 && (() => {
            const hiRank = Math.max(quickStartRank, quickEndRank);
            const loRank = Math.min(quickStartRank, quickEndRank);
            const rangeDur = getRangeDurationSec ? getRangeDurationSec(hiRank, loRank) : 0;
            const rankOptions = Array.from({ length: pillarCount }, (_, idx) => pillarCount - idx);
            return (
              <div
                data-testid="quick-test-export-card"
                className="bg-[#09090b] border border-zinc-800 rounded-lg p-3 flex flex-col gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-zinc-100 font-semibold">
                    <Zap className="w-3.5 h-3.5 text-amber-400" />
                    <span>Quick Test Export</span>
                  </div>
                  <span className="text-[11px] text-zinc-400 tabular-nums">
                    {aspectMode === '9:16' ? '360×640' : '640×360'} · 30 fps
                    {rangeDur > 0 ? ` · ${rangeDur.toFixed(1)}s` : ''}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-400 leading-snug">
                  Fast preview MP4 (no shadows, reflections, or bloom) using the exact same camera path and timing.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-1.5 text-[11px] text-zinc-300">
                    <span>From</span>
                    <select
                      data-testid="quick-test-start-rank"
                      disabled={isExporting}
                      value={hiRank}
                      onChange={(e) => setQuickStartRank(Number(e.target.value))}
                      className="bg-[#121215] border border-zinc-700 rounded px-2 py-1 text-zinc-100 text-xs tabular-nums"
                    >
                      {rankOptions.map((r) => (
                        <option key={r} value={r}>
                          #{r}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex items-center gap-1.5 text-[11px] text-zinc-300">
                    <span>To</span>
                    <select
                      data-testid="quick-test-end-rank"
                      disabled={isExporting}
                      value={loRank}
                      onChange={(e) => setQuickEndRank(Number(e.target.value))}
                      className="bg-[#121215] border border-zinc-700 rounded px-2 py-1 text-zinc-100 text-xs tabular-nums"
                    >
                      {rankOptions.map((r) => (
                        <option key={r} value={r}>
                          #{r}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    data-testid="quick-test-export-btn"
                    disabled={isExporting}
                    onClick={() => onStartQuickTestExport(hiRank, loRank)}
                    className="ml-auto px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-600 hover:bg-amber-500 text-white flex items-center gap-1.5 disabled:opacity-50 transition-colors"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    <span>Quick Test (640×360)</span>
                  </button>
                </div>
              </div>
            );
          })()}

          {/* Progress / Status */}
          {(isExporting || statusMsg) && (
            <div className="bg-[#09090b] border border-zinc-800 rounded-lg p-3 flex flex-col gap-2">
              {isExporting && (
                <>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-200 font-medium flex items-center gap-1.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#dc2626]" />
                      <span className="tabular-nums">{progressPct}%</span>
                    </span>
                    <span
                      data-testid="export-eta"
                      className="text-zinc-400 tabular-nums"
                    >
                      {etaText}
                    </span>
                  </div>
                  <div className="w-full h-2 bg-zinc-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#dc2626] transition-[width] duration-200"
                      style={{ width: `${Math.max(2, Math.min(100, progressPct))}%` }}
                    />
                  </div>
                </>
              )}
              {statusMsg && (
                <div
                  className={`flex items-start gap-2 text-xs ${
                    statusIsError
                      ? 'text-red-400'
                      : exportCompleted
                        ? 'text-emerald-400'
                        : 'text-zinc-400'
                  }`}
                >
                  {statusIsError ? (
                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  ) : exportCompleted ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  ) : null}
                  <span>{statusMsg}</span>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-zinc-800 bg-[#09090b] flex items-center justify-end gap-2">
          {isExporting ? (
            <button
              type="button"
              onClick={onCancelExport}
              className="px-4 py-2 rounded-lg text-xs font-medium bg-[#18181c] hover:bg-zinc-800 text-zinc-200 border border-zinc-700 flex items-center gap-1.5 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
              <span>Cancel Export</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-lg text-xs font-medium bg-[#18181c] hover:bg-zinc-800 text-zinc-300 border border-zinc-800 transition-colors"
              >
                Close
              </button>
              <button
                type="button"
                data-testid="start-export-btn"
                onClick={onStartExport}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-[#dc2626] hover:bg-red-500 text-white flex items-center gap-1.5 transition-colors"
              >
                <Film className="w-3.5 h-3.5" />
                <span>Start MP4 Export</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
