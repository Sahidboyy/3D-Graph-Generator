import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkCheck,
  Check,
  Film,
  FolderKanban,
  ImagePlus,
  Loader2,
  Pencil,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import { ConfirmDialog } from './components/ConfirmDialog';
import { ExportDialog } from './components/ExportDialog';
import { ProjectsSidebar } from './components/ProjectsSidebar';
import { StudioInspector, type InspectorTab } from './components/StudioInspector';
import { ThumbnailMakerModal } from './components/ThumbnailMakerModal';
import { VideoViewport } from './components/VideoViewport';
import { exportVideoToMP4 } from './engine/mp4Exporter';
import type { CompiledCameraPath } from './engine/cameraModes';
import {
  computeNextDynamicResScale,
  createDynamicResState,
  getDefaultPreviewPreset,
  isMobileEnvironment,
} from './engine/performance';
import { isSvgFlagUrl, loadNormalizedFlagSvgIntoImage } from './engine/flagUtils';
import { validatePillarVideoFile } from './engine/pillarVideo';
import { createVideoStudioEngine, type VideoStudioEngine } from './engine/scene';
import { getFlagAssetUrl } from './engine/textures';
import {
  DEFAULT_CAMERA_CONTROL,
  getExportDimensions,
  type AspectMode,
  type CameraControlSettings,
  type CameraKeyframe,
  type ExportFps,
  type ExportResolution,
  type ExportSegments,
  type PreviewQuality,
  type VideoTemplateConfig,
} from './types/template';
import {
  applyStudioDefaultToConfig,
  applyStudioDefaultToProject,
  doesProjectMatchDefaultProfile,
  extractStudioDefaultProfile,
  loadStudioDefaultProfile,
  saveStudioDefaultProfile,
  type StudioDefaultProfile,
} from './utils/projectDefaults';
import {
  createBlankProject,
  deleteProject,
  duplicateProject,
  loadProjectsState,
  renameProject,
  reorderProjects,
  saveProjectsState,
  togglePinProject,
  type ProjectsStorageState,
  type StudioProject,
} from './utils/projects';
import {
  computeTimeline,
  getActAtTime,
  validateTemplateConfig,
} from './utils/timeline';

function formatTimer(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

type PendingConfirm =
  | { kind: 'deleteProject'; project: StudioProject }
  | { kind: 'deleteItem'; idx: number; itemName: string }
  | { kind: 'resetCamera' }
  | null;

export default function App() {
  const [projectsState, setProjectsState] = useState<ProjectsStorageState>(() =>
    loadProjectsState()
  );
  const [studioDefault, setStudioDefault] = useState<StudioDefaultProfile | null>(() =>
    loadStudioDefaultProfile()
  );
  const [defaultSavedFlash, setDefaultSavedFlash] = useState(false);
  const defaultFlashTimerRef = useRef<number | null>(null);
  const [saveBadgeState, setSaveBadgeState] = useState<'saved' | 'saving'>('saved');
  const [isEditingTopName, setIsEditingTopName] = useState(false);
  const [topNameDraft, setTopNameDraft] = useState('');

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isMobileInspectorOpen, setIsMobileInspectorOpen] = useState(false);

  const activeProject = useMemo(() => {
    return (
      projectsState.projects.find((p) => p.id === projectsState.activeProjectId) ??
      projectsState.projects[0]
    );
  }, [projectsState]);

  const config = activeProject.config;
  const aspectMode = activeProject.aspectMode;
  const cameraControl = activeProject.cameraControl;
  const musicVolume = activeProject.musicVolume;

  const [jsonText, setJsonText] = useState<string>(() =>
    JSON.stringify(activeProject.config, null, 2)
  );
  const [activeTab, setActiveTab] = useState<InspectorTab>('design');

  const [aiPrompt, setAiPrompt] = useState(
    'Top 20 Most Populous Countries in the World (Millions)'
  );
  const [isGenerating, setIsGenerating] = useState(false);

  const isMobileDevice = useMemo(() => isMobileEnvironment(), []);

  const [isPlaying, setIsPlaying] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [previewQuality, setPreviewQuality] = useState<PreviewQuality>(() =>
    getDefaultPreviewPreset(isMobileDevice)
  );
  const [adaptiveNotice, setAdaptiveNotice] = useState<string | null>(null);

  const [isExportDialogOpen, setIsExportDialogOpen] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [exportResolution, setExportResolution] = useState<ExportResolution>('1080p');
  const [exportFps, setExportFps] = useState<ExportFps>(60);
  const [exportSegments, setExportSegments] = useState<ExportSegments>(1);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportElapsedSec, setExportElapsedSec] = useState(0);
  const [exportCompleted, setExportCompleted] = useState(false);
  const [exportStatusMsg, setExportStatusMsg] = useState('');
  const [exportStatusIsError, setExportStatusIsError] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [statusIsError, setStatusIsError] = useState(false);
  const [bgMusicName, setBgMusicName] = useState('');
  const [isThumbnailMakerOpen, setIsThumbnailMakerOpen] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm>(null);
  const [showCameraPath, setShowCameraPath] = useState(false);
  const [cameraOnlyPreview, setCameraOnlyPreview] = useState(false);
  const [selectedKeyframeId, setSelectedKeyframeId] = useState<string | null>(null);
  const [compiledPath, setCompiledPath] = useState<CompiledCameraPath | null>(null);

  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const scrubberRef = useRef<HTMLInputElement | null>(null);
  const timeLabelRef = useRef<HTMLSpanElement | null>(null);
  const cameraControlRef = useRef<CameraControlSettings>(cameraControl);
  cameraControlRef.current = cameraControl;
  const musicVolumeRef = useRef<number>(musicVolume);
  musicVolumeRef.current = musicVolume;
  const showCameraPathRef = useRef<boolean>(showCameraPath);
  showCameraPathRef.current = showCameraPath;
  const cameraOnlyPreviewRef = useRef<boolean>(cameraOnlyPreview);
  cameraOnlyPreviewRef.current = cameraOnlyPreview;

  const renderAtTimeRef = useRef<
    ((t: number, ctrl?: CameraControlSettings) => void) | null
  >(null);
  const setCameraControlRef = useRef<((ctrl: CameraControlSettings) => void) | null>(null);
  const setCameraConfigRef = useRef<((next: VideoTemplateConfig) => void) | null>(null);
  const setShowCameraPathRef = useRef<((show: boolean) => void) | null>(null);
  const setCameraOnlyPreviewRef = useRef<((enabled: boolean) => void) | null>(null);
  const setDynamicResScaleRef = useRef<((scale: number) => void) | null>(null);
  const getCompiledCameraPathRef = useRef<(() => CompiledCameraPath) | null>(null);
  const setSceneLightingRef = useRef<((next: VideoTemplateConfig) => void) | null>(null);
  const setLightingAndEffectsRef = useRef<
    ((shadowIntensity?: number, bloomIntensity?: number) => void) | null
  >(null);
  const setPlaybackActiveRef = useRef<((playing: boolean) => void) | null>(null);
  const setAudioMutedRef = useRef<((muted: boolean) => void) | null>(null);
  const createdVideoBlobUrlsRef = useRef<Set<string>>(new Set());
  const dynamicResRef = useRef(createDynamicResState());
  const playAnchorRef = useRef({ wallMs: 0, timeSec: 0, speed: 1 });
  const exportAbortRef = useRef<AbortController | null>(null);
  const exportStartMsRef = useRef<number>(0);
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const bgMusicBufferRef = useRef<AudioBuffer | null>(null);
  const liveAudioCtxRef = useRef<AudioContext | null>(null);
  const liveMusicNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const liveMusicGainRef = useRef<GainNode | null>(null);

  const structuralConfigKey = useMemo(() => {
    const {
      shadowIntensity: _s,
      bloomIntensity: _b,
      lightingPreset: _lp,
      sunAzimuth: _saz,
      sunElevation: _sel,
      sunIntensity: _sin,
      lightingWarmth: _lw,
      shadowStrength: _ss,
      shadowSoftness: _ssf,
      hazeDensity: _hd,
      exposure: _exp,
      sunRaysStrength: _srs,
      cameraStyle: _cs,
      cameraDirectorEnabled: _cde,
      cameraDirectorIntensity: _cdi,
      cameraMovementSpeed: _cms,
      cameraEaseAmount: _cea,
      cameraSlowdown: _csd,
      cameraHoldSec: _chs,
      cameraTop3HoldSec: _ct3,
      cameraHoldTop1Sec: _ct1,
      cameraHeightOffset: _cho,
      cameraTiltOffset: _cto,
      cameraFov: _cf,
      cameraDistanceScale: _cds,
      cameraShakeEnabled: _cse,
      motionBlurEnabled: _mbe,
      cameraKeyframes: _ckf,
      pillarEntranceMode: _pem,
      pillarEntranceApplyTo: _pea,
      pillarEntranceRankMin: _permin,
      pillarEntranceRankMax: _permax,
      pillarEntranceDuration: _ped,
      pillarEntranceEasing: _pee,
      pillarEntranceTriggerLeadSec: _pel,
      pillarEntranceStaggerSec: _pes,
      pillarEntranceStartHeightPct: _pesh,
      pillarEntranceSlideDir: _pesd,
      pillarEntranceShakeEnabled: _pese,
      pillarEntranceShakeAmount: _pesa,
      ...rest
    } = config;
    return JSON.stringify(rest);
  }, [config]);
  const engineConfigRef = useRef(config);
  engineConfigRef.current = config;

  const timeline = useMemo(() => computeTimeline(config), [config]);
  const timelineRef = useRef(timeline);
  timelineRef.current = timeline;

  const initialStartTime = useMemo(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') {
        return timeline.pillarStart + 0.4;
      }
    }
    return 0;
  }, []);

  const pbRef = useRef({
    time: initialStartTime,
    playing: true,
    speed: 1,
    isMuted: false,
  });

  // Autosave projects state synchronously whenever state updates + flash Saved state quietly
  const didMountSaveRef = useRef(false);
  useEffect(() => {
    saveProjectsState(projectsState);
    if (!didMountSaveRef.current) {
      didMountSaveRef.current = true;
      return;
    }
    setSaveBadgeState('saving');
    const timer = window.setTimeout(() => setSaveBadgeState('saved'), 240);
    return () => window.clearTimeout(timer);
  }, [projectsState]);

  // Sync JSON editor when active project changes
  useEffect(() => {
    setJsonText(JSON.stringify(activeProject.config, null, 2));
  }, [activeProject.id, activeProject.config]);

  useEffect(() => {
    const wasPlaying = pbRef.current.playing;
    pbRef.current.playing = isPlaying;
    setPlaybackActiveRef.current?.(isPlaying);
    if (wasPlaying && !isPlaying) {
      renderAtTimeRef.current?.(pbRef.current.time, cameraControlRef.current);
    }
  }, [isPlaying]);

  useEffect(() => {
    pbRef.current.speed = speed;
  }, [speed]);

  useEffect(() => {
    pbRef.current.isMuted = isMuted;
    setAudioMutedRef.current?.(isMuted);
  }, [isMuted]);

  useEffect(() => {
    const urls = createdVideoBlobUrlsRef.current;
    return () => {
      if (defaultFlashTimerRef.current !== null) {
        window.clearTimeout(defaultFlashTimerRef.current);
      }
      urls.forEach((u) => URL.revokeObjectURL(u));
      urls.clear();
    };
  }, []);

  const mutateActiveProject = useCallback(
    (updater: (proj: StudioProject) => StudioProject, touchTimestamp = true) => {
      setProjectsState((prev) => ({
        ...prev,
        projects: prev.projects.map((p) => {
          if (p.id !== prev.activeProjectId) return p;
          const next = updater(p);
          return touchTimestamp ? { ...next, lastEditedAt: Date.now() } : next;
        }),
      }));
    },
    []
  );

  const updateConfig = useCallback(
    (next: VideoTemplateConfig) => {
      mutateActiveProject((p) => ({ ...p, config: next }));
      setJsonText(JSON.stringify(next, null, 2));
    },
    [mutateActiveProject]
  );

  const setAspectMode = useCallback(
    (nextAspect: AspectMode) => {
      mutateActiveProject((p) => ({ ...p, aspectMode: nextAspect }));
    },
    [mutateActiveProject]
  );

  const handleCameraControlChange = useCallback(
    (next: CameraControlSettings) => {
      cameraControlRef.current = next;
      setCameraControlRef.current?.(next);
      mutateActiveProject((p) => ({ ...p, cameraControl: next }), false);
      if (!pbRef.current.playing) {
        renderAtTimeRef.current?.(pbRef.current.time, next);
      }
    },
    [mutateActiveProject]
  );

  const handleMusicVolumeChange = useCallback(
    (vol: number) => {
      const clamped = Math.max(0, Math.min(100, vol));
      musicVolumeRef.current = clamped;
      mutateActiveProject((p) => ({ ...p, musicVolume: clamped }), false);
      if (liveMusicGainRef.current && liveAudioCtxRef.current) {
        liveMusicGainRef.current.gain.setValueAtTime(
          0.25 * (clamped / 100),
          liveAudioCtxRef.current.currentTime
        );
      }
    },
    [mutateActiveProject]
  );

  const dims = aspectMode === '16:9' ? { W: 1280, H: 720 } : { W: 720, H: 1280 };

  const preloadImage = useCallback((url?: string) => {
    if (!url || imageCacheRef.current.has(url)) return;
    const img = new Image();
    img.addEventListener(
      'load',
      () => {
        if (!pbRef.current.playing) {
          renderAtTimeRef.current?.(pbRef.current.time);
        }
      },
      { once: true }
    );
    if (isSvgFlagUrl(url)) {
      loadNormalizedFlagSvgIntoImage(url, img);
    } else {
      img.crossOrigin = 'anonymous';
      img.src = url;
    }
    imageCacheRef.current.set(url, img);
  }, []);

  useEffect(() => {
    preloadImage('/assets/sky_day.jpg');
    preloadImage('/assets/sky_night.jpg');
    preloadImage('/assets/usd_100_obverse.jpg');
    config.items.forEach((it) => {
      preloadImage(it.imageUrl);
      const flagUrl = getFlagAssetUrl(it.country);
      if (flagUrl) preloadImage(flagUrl);
    });
    preloadImage(config.spotlight.imageUrl);
  }, [config, preloadImage]);

  const ensureLiveAudio = useCallback(() => {
    if (!liveAudioCtxRef.current) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      liveAudioCtxRef.current = new AC();
    }
    if (liveAudioCtxRef.current.state === 'suspended') {
      liveAudioCtxRef.current.resume();
    }
    return liveAudioCtxRef.current;
  }, []);

  const syncLiveMusic = useCallback(
    (shouldPlay: boolean, offsetSec: number) => {
      if (liveMusicNodeRef.current) {
        try {
          liveMusicNodeRef.current.stop();
        } catch {
          // Ignore already-stopped source
        }
        liveMusicNodeRef.current = null;
        liveMusicGainRef.current = null;
      }
      if (!shouldPlay || isMuted || !bgMusicBufferRef.current) return;
      const ctx = ensureLiveAudio();
      const src = ctx.createBufferSource();
      src.buffer = bgMusicBufferRef.current;
      src.loop = true;
      const g = ctx.createGain();
      g.gain.value = 0.25 * (musicVolumeRef.current / 100);
      src.connect(g);
      g.connect(ctx.destination);
      src.start(0, offsetSec % bgMusicBufferRef.current.duration);
      liveMusicNodeRef.current = src;
      liveMusicGainRef.current = g;
    },
    [ensureLiveAudio, isMuted]
  );

  useEffect(() => {
    syncLiveMusic(isPlaying && !isExporting, pbRef.current.time);
    return () => {
      if (liveMusicNodeRef.current) {
        try {
          liveMusicNodeRef.current.stop();
        } catch {
          // Ignore cleanup stop
        }
      }
    };
  }, [isPlaying, isMuted, isExporting, syncLiveMusic]);

  // Live update Golden-Hour & scene lighting presets/sliders without rebuilding WebGL or interrupting playback
  useEffect(() => {
    setSceneLightingRef.current?.(config);
    if (!pbRef.current.playing) {
      renderAtTimeRef.current?.(pbRef.current.time, cameraControlRef.current);
    }
  }, [
    config.lightingPreset,
    config.sunAzimuth,
    config.sunElevation,
    config.sunIntensity,
    config.lightingWarmth,
    config.shadowStrength,
    config.shadowSoftness,
    config.hazeDensity,
    config.exposure,
    config.sunRaysStrength,
    config.shadowIntensity,
    config.bloomIntensity,
    config.cloudAmount,
  ]);

  // Live update Camera Style, sliders & keyframes immediately without rebuilding WebGL or resetting playback
  useEffect(() => {
    if (!setCameraConfigRef.current) return;
    setCameraConfigRef.current(config);
    if (getCompiledCameraPathRef.current) {
      setCompiledPath(getCompiledCameraPathRef.current());
    }
    pbRef.current.time = Math.min(pbRef.current.time, timeline.totalDuration);
    if (!pbRef.current.playing) {
      renderAtTimeRef.current?.(pbRef.current.time, cameraControlRef.current);
    }
  }, [
    config.cameraStyle,
    config.cameraDirectorEnabled,
    config.cameraDirectorIntensity,
    config.cameraMovementSpeed,
    config.cameraEaseAmount,
    config.cameraSlowdown,
    config.cameraHoldSec,
    config.cameraTop3HoldSec,
    config.cameraHoldTop1Sec,
    config.cameraHeightOffset,
    config.cameraTiltOffset,
    config.cameraFov,
    config.cameraDistanceScale,
    config.cameraShakeEnabled,
    config.motionBlurEnabled,
    config.cameraKeyframes,
    config.pillarEntranceMode,
    config.pillarEntranceApplyTo,
    config.pillarEntranceRankMin,
    config.pillarEntranceRankMax,
    config.pillarEntranceDuration,
    config.pillarEntranceEasing,
    config.pillarEntranceTriggerLeadSec,
    config.pillarEntranceStaggerSec,
    config.pillarEntranceStartHeightPct,
    config.pillarEntranceSlideDir,
    config.pillarEntranceShakeEnabled,
    config.pillarEntranceShakeAmount,
    timeline.totalDuration,
  ]);

  // Live toggle 3D camera path preview overlay without touching playback or export
  useEffect(() => {
    setShowCameraPathRef.current?.(showCameraPath);
    if (!pbRef.current.playing) {
      renderAtTimeRef.current?.(pbRef.current.time, cameraControlRef.current);
    }
  }, [showCameraPath]);

  // Live toggle lightweight Camera-only colored-box preview mode
  useEffect(() => {
    setCameraOnlyPreviewRef.current?.(cameraOnlyPreview);
  }, [cameraOnlyPreview]);

  // Keep real-elapsed-time anchor in sync when playback speed changes
  useEffect(() => {
    if (pbRef.current.playing) {
      playAnchorRef.current = {
        wallMs: performance.now(),
        timeSec: pbRef.current.time,
        speed,
      };
    } else {
      playAnchorRef.current.speed = speed;
    }
  }, [speed]);

  // Mount & run 3D engine cleanly
  useEffect(() => {
    const canvas = displayCanvasRef.current;
    if (!canvas) return;
    const engineCfg = engineConfigRef.current;

    let engine: VideoStudioEngine;
    try {
      engine = createVideoStudioEngine(
        canvas,
        engineCfg,
        dims.W,
        dims.H,
        imageCacheRef.current,
        previewQuality,
        { isExport: false }
      );
    } catch (err) {
      setStatusIsError(true);
      setStatusMsg(
        err instanceof Error
          ? `3D viewport failed to initialize: ${err.message}`
          : '3D viewport failed to initialize WebGL.'
      );
      return;
    }
    renderAtTimeRef.current = engine.renderAtTime;
    setCameraControlRef.current = engine.setCameraControl;
    setCameraConfigRef.current = engine.setCameraConfig;
    setShowCameraPathRef.current = engine.setShowCameraPath;
    setCameraOnlyPreviewRef.current = engine.setCameraOnlyPreview;
    setDynamicResScaleRef.current = engine.setDynamicResolutionScale;
    getCompiledCameraPathRef.current = engine.getCompiledCameraPath;
    setSceneLightingRef.current = engine.setSceneLighting;
    setLightingAndEffectsRef.current = engine.setLightingAndEffects;
    setPlaybackActiveRef.current = engine.setPlaybackActive;
    setAudioMutedRef.current = engine.setAudioMuted;
    engine.setCameraControl(cameraControlRef.current);
    engine.setShowCameraPath(showCameraPathRef.current);
    engine.setCameraOnlyPreview(cameraOnlyPreviewRef.current);
    engine.setDynamicResolutionScale(dynamicResRef.current.scale);
    engine.setPlaybackActive(pbRef.current.playing);
    engine.setAudioMuted(pbRef.current.isMuted);
    engine.setSceneLighting(engineCfg);
    setCompiledPath(engine.getCompiledCameraPath());

    let frameId = 0;
    let lastHudSync = 0;
    let disposed = false;
    playAnchorRef.current = {
      wallMs: performance.now(),
      timeSec: pbRef.current.time,
      speed: pbRef.current.speed,
    };

    const syncHudDom = (t: number) => {
      const curTl = timelineRef.current;
      const curCfg = engineConfigRef.current;
      if (scrubberRef.current) {
        scrubberRef.current.value = String(Math.min(1, Math.max(0, t / curTl.totalDuration)));
      }
      if (timeLabelRef.current) {
        timeLabelRef.current.textContent = formatTimer(t);
      }
      const act = getActAtTime(t, curTl, curCfg.scaleIntro.enabled);
      document.body.dataset.act = act;
      document.body.dataset.state = pbRef.current.playing ? 'playing' : 'paused';
    };

    function afterDraw(cb: () => void) {
      const gl = engine.renderer.getContext() as Partial<WebGL2RenderingContext>;
      if (
        typeof gl.fenceSync !== 'function' ||
        typeof gl.getSyncParameter !== 'function' ||
        typeof gl.deleteSync !== 'function' ||
        gl.SYNC_GPU_COMMANDS_COMPLETE === undefined ||
        gl.SYNC_STATUS === undefined ||
        gl.UNSIGNALED === undefined
      ) {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush?.();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter!(sync, gl.SYNC_STATUS!);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync!(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    const tick = () => {
      if (disposed) return;
      const curTl = timelineRef.current;
      const curCfg = engineConfigRef.current;
      const now = performance.now();
      const pb = pbRef.current;

      if (pb.playing) {
        // Real elapsed wall time (no clamped frame-count stepping) so lag never makes the camera lurch
        const anchor = playAnchorRef.current;
        if (anchor.speed !== pb.speed || anchor.wallMs === 0) {
          playAnchorRef.current = { wallMs: now, timeSec: pb.time, speed: pb.speed };
        } else {
          const elapsedSec = Math.max(0, (now - anchor.wallMs) / 1000);
          pb.time = anchor.timeSec + elapsedSec * pb.speed;
        }
        if (pb.time >= curTl.totalDuration) {
          pb.time = curTl.totalDuration;
          pb.playing = false;
          setIsPlaying(false);
        }

        if (
          !pb.isMuted &&
          liveAudioCtxRef.current &&
          liveMusicGainRef.current &&
          pb.time >= curTl.pillarStart &&
          pb.time < curTl.spotlightStart
        ) {
          let activeIdx = curCfg.items.length - 1;
          for (let i = 0; i < curTl.slotStarts.length; i++) {
            if (pb.time < curTl.slotStarts[i] + curTl.slotDurs[i]) {
              activeIdx = i;
              break;
            }
          }
          const ctx = liveAudioCtxRef.current;
          const activeItem = curCfg.items[activeIdx];
          const duck =
            activeItem?.mediaType === 'video' &&
            Boolean(activeItem.videoUrl) &&
            activeItem.videoMuted === false &&
            (activeItem.videoVolume ?? 80) > 0;
          const targetMusicGain = (duck ? 0.055 : 0.25) * (musicVolumeRef.current / 100);
          liveMusicGainRef.current.gain.setTargetAtTime(targetMusicGain, ctx.currentTime, 0.08);
        } else if (liveMusicGainRef.current && liveAudioCtxRef.current) {
          liveMusicGainRef.current.gain.setTargetAtTime(
            0.25 * (musicVolumeRef.current / 100),
            liveAudioCtxRef.current.currentTime,
            0.12
          );
        }
      }

      if (pb.playing) {
        if (now - lastHudSync > 100) {
          lastHudSync = now;
          syncHudDom(pb.time);
        }

        const tRenderStart = performance.now();
        engine.renderAtTime(pb.time, cameraControlRef.current);
        const renderMs = performance.now() - tRenderStart;

        // Dynamic resolution scaling down to 0.6x instead of dropping frames or switching quality presets
        if (!cameraOnlyPreviewRef.current) {
          const nextRes = computeNextDynamicResScale(
            dynamicResRef.current,
            renderMs,
            engine.isSoftwareGl
          );
          if (nextRes.scale !== dynamicResRef.current.scale) {
            engine.setDynamicResolutionScale(nextRes.scale);
          }
          dynamicResRef.current = nextRes;
        }

        if (engine.isSoftwareGl) {
          afterDraw(tick);
        } else {
          frameId = requestAnimationFrame(tick);
        }
      } else {
        if (now - lastHudSync > 200) {
          lastHudSync = now;
          syncHudDom(pb.time);
        }
        frameId = window.setTimeout(tick, 150);
      }
    };

    syncHudDom(pbRef.current.time);
    engine.renderAtTime(pbRef.current.time, cameraControlRef.current);
    if (pbRef.current.playing) {
      if (engine.isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    } else {
      frameId = window.setTimeout(tick, 150);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      renderAtTimeRef.current = null;
      setCameraControlRef.current = null;
      setCameraConfigRef.current = null;
      setShowCameraPathRef.current = null;
      setCameraOnlyPreviewRef.current = null;
      setDynamicResScaleRef.current = null;
      getCompiledCameraPathRef.current = null;
      setSceneLightingRef.current = null;
      setLightingAndEffectsRef.current = null;
      setPlaybackActiveRef.current = null;
      setAudioMutedRef.current = null;
      engine.dispose();
    };
  }, [structuralConfigKey, dims.W, dims.H, previewQuality]);

  const handlePreviewQualityChange = useCallback((nextQuality: PreviewQuality) => {
    if (nextQuality === 'final') return;
    dynamicResRef.current = createDynamicResState();
    setDynamicResScaleRef.current?.(1.0);
    setAdaptiveNotice(null);
    setPreviewQuality(nextQuality);
  }, []);

  const handleTogglePlay = useCallback(() => {
    ensureLiveAudio();
    if (pbRef.current.time >= timeline.totalDuration - 0.05) {
      pbRef.current.time = 0;
    }
    const nextPlaying = !pbRef.current.playing;
    pbRef.current.playing = nextPlaying;
    playAnchorRef.current = {
      wallMs: performance.now(),
      timeSec: pbRef.current.time,
      speed: pbRef.current.speed,
    };
    setIsPlaying(nextPlaying);
  }, [ensureLiveAudio, timeline.totalDuration]);

  const handleScrub = useCallback(
    (norm: number) => {
      const clamped = Math.max(0, Math.min(1, norm));
      pbRef.current.time = clamped * timeline.totalDuration;
      playAnchorRef.current = {
        wallMs: performance.now(),
        timeSec: pbRef.current.time,
        speed: pbRef.current.speed,
      };
      if (scrubberRef.current) {
        scrubberRef.current.value = String(clamped);
      }
      if (timeLabelRef.current) {
        timeLabelRef.current.textContent = formatTimer(pbRef.current.time);
      }
      if (!pbRef.current.playing) {
        renderAtTimeRef.current?.(pbRef.current.time, cameraControlRef.current);
      }
    },
    [timeline.totalDuration]
  );

  const handleJumpToTime = useCallback(
    (timeSec: number) => {
      const clamped = Math.max(0, Math.min(timeline.totalDuration, timeSec));
      pbRef.current.time = clamped;
      playAnchorRef.current = {
        wallMs: performance.now(),
        timeSec: clamped,
        speed: pbRef.current.speed,
      };
      if (scrubberRef.current) {
        scrubberRef.current.value = String(clamped / Math.max(0.1, timeline.totalDuration));
      }
      if (timeLabelRef.current) {
        timeLabelRef.current.textContent = formatTimer(clamped);
      }
      if (!pbRef.current.playing) {
        renderAtTimeRef.current?.(clamped, cameraControlRef.current);
      }
    },
    [timeline.totalDuration]
  );

  const handleUpdateKeyframe = useCallback(
    (kfId: string, patch: Partial<CameraKeyframe>) => {
      const existing = engineConfigRef.current.cameraKeyframes ?? [];
      const nextList = existing
        .map((k) => (k.id === kfId ? { ...k, ...patch } : k))
        .sort((a, b) => a.time - b.time);
      updateConfig({ ...engineConfigRef.current, cameraKeyframes: nextList });
    },
    [updateConfig]
  );

  const getCurrentTime = useCallback(() => pbRef.current.time, []);

  // Studio keyboard shortcuts: Space (play/pause), Left/Right arrows (step timeline)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isExportDialogOpen || isThumbnailMakerOpen || pendingConfirm || isEditingTopName) {
        return;
      }
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName ?? '';
      if (
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        target?.isContentEditable
      ) {
        return;
      }

      if (e.code === 'Space' && tag !== 'BUTTON' && tag !== 'A') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        const step = e.shiftKey ? 5 : 1;
        handleScrub((pbRef.current.time - step) / Math.max(0.1, timeline.totalDuration));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        const step = e.shiftKey ? 5 : 1;
        handleScrub((pbRef.current.time + step) / Math.max(0.1, timeline.totalDuration));
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isExportDialogOpen,
    isThumbnailMakerOpen,
    pendingConfirm,
    isEditingTopName,
    handleTogglePlay,
    handleScrub,
    timeline.totalDuration,
  ]);

  // Project CRUD Actions
  const handleSelectProject = (id: string) => {
    if (id === activeProject.id) return;
    setProjectsState((prev) => ({ ...prev, activeProjectId: id }));
    pbRef.current.time = 0;
    pbRef.current.playing = true;
    setIsPlaying(true);
    setStatusIsError(false);
    setStatusMsg('');
  };

  const isActiveMatchingDefault = useMemo(
    () => doesProjectMatchDefaultProfile(activeProject, studioDefault),
    [activeProject, studioDefault]
  );

  const handleSetAsDefault = () => {
    const profile = extractStudioDefaultProfile(activeProject);
    saveStudioDefaultProfile(profile);
    setStudioDefault(profile);
    setDefaultSavedFlash(true);
    if (defaultFlashTimerRef.current !== null) {
      window.clearTimeout(defaultFlashTimerRef.current);
    }
    defaultFlashTimerRef.current = window.setTimeout(() => {
      setDefaultSavedFlash(false);
      defaultFlashTimerRef.current = null;
    }, 2200);
    setStatusIsError(false);
    setStatusMsg(`Saved "${activeProject.name}" settings as studio default.`);
  };

  const handleApplySavedDefault = () => {
    if (!studioDefault) return;
    mutateActiveProject((prev) => applyStudioDefaultToProject(prev, studioDefault));
    handleMusicVolumeChange(studioDefault.musicVolume);
    setStatusIsError(false);
    setStatusMsg(
      `Applied saved default settings (from "${studioDefault.sourceProjectName}") to "${activeProject.name}".`
    );
  };

  const handleCreateBlankProject = () => {
    setProjectsState((prev) => {
      const blank = createBlankProject(prev.projects, Date.now(), studioDefault);
      return {
        projects: [blank, ...prev.projects],
        activeProjectId: blank.id,
      };
    });
    pbRef.current.time = 0;
    pbRef.current.playing = true;
    setIsPlaying(true);
    setStatusIsError(false);
    setStatusMsg(
      studioDefault
        ? 'Created new project using your saved studio defaults.'
        : 'Created new blank project.'
    );
  };

  const handleDuplicateProject = (sourceId: string) => {
    setProjectsState((prev) => {
      const res = duplicateProject(prev.projects, sourceId);
      if (!res.duplicated) return prev;
      return {
        projects: res.projects,
        activeProjectId: res.duplicated.id,
      };
    });
    pbRef.current.time = 0;
    setStatusIsError(false);
    setStatusMsg('Duplicated project.');
  };

  const handleRenameProject = (id: string, name: string) => {
    setProjectsState((prev) => ({
      ...prev,
      projects: renameProject(prev.projects, id, name),
    }));
  };

  const handleTogglePinProject = (id: string) => {
    setProjectsState((prev) => ({
      ...prev,
      projects: togglePinProject(prev.projects, id),
    }));
  };

  const handleReorderProjects = (fromId: string, toId: string) => {
    setProjectsState((prev) => ({
      ...prev,
      projects: reorderProjects(prev.projects, fromId, toId),
    }));
  };

  const handleApplyJson = (): boolean => {
    try {
      const parsed = JSON.parse(jsonText);
      const checked = validateTemplateConfig(parsed);
      if (!checked.ok) {
        setStatusIsError(true);
        setStatusMsg(checked.error);
        return false;
      }
      updateConfig(checked.data);
      pbRef.current.time = 0;
      setStatusIsError(false);
      setStatusMsg('Applied JSON configuration to 3D scene.');
      return true;
    } catch (err) {
      setStatusIsError(true);
      setStatusMsg(`Invalid JSON: ${err instanceof Error ? err.message : 'Parse error'}`);
      return false;
    }
  };

  const handleGenerateAI = async () => {
    if (!aiPrompt.trim() || isGenerating) return;
    setIsGenerating(true);
    setStatusIsError(false);
    setStatusMsg('Generating 3D ranking project...');
    try {
      const res = await fetch('/api/generate-template', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: aiPrompt }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Template generation failed');
      }
      const checked = validateTemplateConfig(data);
      if (!checked.ok) {
        throw new Error(checked.error);
      }
      const nextConfig = studioDefault
        ? applyStudioDefaultToConfig(checked.data, studioDefault)
        : checked.data;
      updateConfig(nextConfig);
      if (studioDefault) {
        setAspectMode(studioDefault.aspectMode);
        handleMusicVolumeChange(studioDefault.musicVolume);
      }
      pbRef.current.time = 0;
      pbRef.current.playing = true;
      setIsPlaying(true);
      setStatusIsError(false);
      setStatusMsg(`Generated "${nextConfig.title}" (${nextConfig.items.length} pillars).`);
    } catch (err) {
      setStatusIsError(true);
      setStatusMsg(err instanceof Error ? err.message : 'Failed to generate template.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleImageUpload = (idx: number | 'spotlight', file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      preloadImage(dataUrl);
      mutateActiveProject((prev) => {
        const nextConfig = structuredClone(prev.config);
        if (idx === 'spotlight') nextConfig.spotlight.imageUrl = dataUrl;
        else nextConfig.items[idx].imageUrl = dataUrl;
        return { ...prev, config: nextConfig };
      });
    };
    reader.readAsDataURL(file);
  };

  const handleVideoUpload = (idx: number, file: File): string | null => {
    const check = validatePillarVideoFile(file);
    if (!check.ok) {
      return check.error;
    }
    const prevUrl = config.items[idx]?.videoUrl;
    if (prevUrl && createdVideoBlobUrlsRef.current.has(prevUrl)) {
      URL.revokeObjectURL(prevUrl);
      createdVideoBlobUrlsRef.current.delete(prevUrl);
    }
    const blobUrl = URL.createObjectURL(file);
    createdVideoBlobUrlsRef.current.add(blobUrl);
    mutateActiveProject((prev) => {
      const nextConfig = structuredClone(prev.config);
      nextConfig.items[idx] = {
        ...nextConfig.items[idx],
        mediaType: 'video',
        videoUrl: blobUrl,
        videoMuted: nextConfig.items[idx].videoMuted ?? true,
        videoFit: nextConfig.items[idx].videoFit ?? 'cover',
        videoLoop: nextConfig.items[idx].videoLoop ?? true,
      };
      return { ...prev, config: nextConfig };
    });
    return null;
  };

  const handleClearVideo = (idx: number) => {
    const prevUrl = config.items[idx]?.videoUrl;
    if (prevUrl && createdVideoBlobUrlsRef.current.has(prevUrl)) {
      URL.revokeObjectURL(prevUrl);
      createdVideoBlobUrlsRef.current.delete(prevUrl);
    }
    mutateActiveProject((prev) => {
      const nextConfig = structuredClone(prev.config);
      const copy = { ...nextConfig.items[idx] };
      delete copy.videoUrl;
      nextConfig.items[idx] = copy;
      return { ...prev, config: nextConfig };
    });
  };

  const handleMusicUpload = async (file: File) => {
    try {
      const ctx = ensureLiveAudio();
      const buf = await file.arrayBuffer();
      const decoded = await ctx.decodeAudioData(buf);
      bgMusicBufferRef.current = decoded;
      setBgMusicName(file.name);
      setStatusIsError(false);
      setStatusMsg(`Loaded soundtrack: ${file.name}`);
      if (isPlaying) syncLiveMusic(true, pbRef.current.time);
    } catch {
      setStatusIsError(true);
      setStatusMsg('Could not decode audio file. Please use a valid MP3 or WAV file.');
    }
  };

  const handleClearMusic = () => {
    bgMusicBufferRef.current = null;
    setBgMusicName('');
    syncLiveMusic(false, 0);
    setStatusIsError(false);
    setStatusMsg('Removed background soundtrack.');
  };

  // Export elapsed timer ticker for accurate live ETA
  useEffect(() => {
    if (!isExporting) return;
    const id = window.setInterval(() => {
      setExportElapsedSec((performance.now() - exportStartMsRef.current) / 1000);
    }, 500);
    return () => window.clearInterval(id);
  }, [isExporting]);

  const handleExportMP4 = async () => {
    const liveCanvas = displayCanvasRef.current;
    if (!liveCanvas || isExporting) return;

    const controller = new AbortController();
    exportAbortRef.current = controller;
    exportStartMsRef.current = performance.now();
    setIsExporting(true);
    setExportProgress(0);
    setExportElapsedSec(0);
    setExportCompleted(false);
    setExportStatusIsError(false);
    setIsPlaying(false);
    pbRef.current.playing = false;
    setStatusIsError(false);

    const targetDims = getExportDimensions(exportResolution, aspectMode);
    let offscreenEngine: VideoStudioEngine | null = null;
    let fallbackPumpId = 0;

    try {
      const initMsg = `Initializing Final quality ${exportResolution.toUpperCase()} (${targetDims.width}×${targetDims.height}) ${exportFps}fps render...`;
      setStatusMsg(initMsg);
      setExportStatusMsg(initMsg);
      const offCanvas = document.createElement('canvas');
      offCanvas.width = targetDims.width;
      offCanvas.height = targetDims.height;
      offscreenEngine = createVideoStudioEngine(
        offCanvas,
        config,
        targetDims.width,
        targetDims.height,
        imageCacheRef.current,
        'final',
        { isExport: true }
      );
      await offscreenEngine.whenReady();

      const exportCamCtrl = { ...cameraControlRef.current };
      offscreenEngine.setCameraControl(exportCamCtrl);

      await exportVideoToMP4(
        offCanvas,
        (frameT) => offscreenEngine!.renderAtTimeAsync(frameT, exportCamCtrl),
        config,
        aspectMode,
        bgMusicBufferRef.current,
        isMuted,
        {
          onStatus: (msg) => {
            setStatusMsg(msg);
            setExportStatusMsg(msg);
          },
          onProgress: (pct) => {
            setExportProgress(pct);
            setExportElapsedSec((performance.now() - exportStartMsRef.current) / 1000);
          },
          onFallbackPlaybackStart: () => {
            pbRef.current.time = 0;
            pbRef.current.playing = true;
            setIsPlaying(true);
            const pump = () => {
              if (!offscreenEngine || controller.signal.aborted) return;
              offscreenEngine.renderAtTime(pbRef.current.time, exportCamCtrl);
              fallbackPumpId = requestAnimationFrame(pump);
            };
            fallbackPumpId = requestAnimationFrame(pump);
          },
          getCurrentPlaybackTime: () => pbRef.current.time,
        },
        {
          resolution: exportResolution,
          fps: exportFps,
          segments: exportSegments,
          musicVolume: musicVolume / 100,
          signal: controller.signal,
        }
      );
      setExportCompleted(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'MP4 export failed.';
      setStatusIsError(true);
      setStatusMsg(msg);
      setExportStatusIsError(true);
      setExportStatusMsg(msg);
    } finally {
      cancelAnimationFrame(fallbackPumpId);
      offscreenEngine?.dispose();
      exportAbortRef.current = null;
      setIsExporting(false);
    }
  };

  const getRankRangeBounds = useCallback(
    (startRank: number, endRank: number) => {
      const n = config.items.length;
      if (n === 0) return { startTime: 0, endTime: timeline.totalDuration };
      const hiRank = Math.max(startRank, endRank);
      const loRank = Math.min(startRank, endRank);
      const firstIdx = Math.max(0, Math.min(n - 1, n - hiRank));
      const lastIdx = Math.max(0, Math.min(n - 1, n - loRank));
      const startTime = timeline.slotStarts[firstIdx] ?? 0;
      const rawEnd =
        lastIdx === n - 1
          ? Math.min(timeline.totalDuration, timeline.spotlightStart + Math.min(6.0, timeline.spotlightDur))
          : (timeline.slotStarts[lastIdx] ?? 0) + (timeline.slotDurs[lastIdx] ?? 3.5);
      return {
        startTime: Math.max(0, Math.min(timeline.totalDuration - 0.5, startTime)),
        endTime: Math.max(startTime + 0.5, Math.min(timeline.totalDuration, rawEnd)),
      };
    },
    [config.items.length, timeline]
  );

  const handleQuickTestExport = async (startRank: number, endRank: number) => {
    const liveCanvas = displayCanvasRef.current;
    if (!liveCanvas || isExporting) return;

    const { startTime, endTime } = getRankRangeBounds(startRank, endRank);
    const hiRank = Math.max(startRank, endRank);
    const loRank = Math.min(startRank, endRank);
    const testW = aspectMode === '9:16' ? 360 : 640;
    const testH = aspectMode === '9:16' ? 640 : 360;

    const controller = new AbortController();
    exportAbortRef.current = controller;
    exportStartMsRef.current = performance.now();
    setIsExporting(true);
    setExportProgress(0);
    setExportElapsedSec(0);
    setExportCompleted(false);
    setExportStatusIsError(false);
    setIsPlaying(false);
    pbRef.current.playing = false;
    setStatusIsError(false);

    let offscreenEngine: VideoStudioEngine | null = null;
    try {
      const initMsg = `Rendering Quick Test #${hiRank}–#${loRank} (${testW}×${testH}, 30fps)...`;
      setStatusMsg(initMsg);
      setExportStatusMsg(initMsg);
      const offCanvas = document.createElement('canvas');
      offCanvas.width = testW;
      offCanvas.height = testH;
      offscreenEngine = createVideoStudioEngine(
        offCanvas,
        config,
        testW,
        testH,
        imageCacheRef.current,
        'low',
        { isExport: true, isQuickTest: true }
      );
      await offscreenEngine.whenReady();

      const exportCamCtrl = { ...cameraControlRef.current };
      offscreenEngine.setCameraControl(exportCamCtrl);

      await exportVideoToMP4(
        offCanvas,
        (frameT) => offscreenEngine!.renderAtTimeAsync(frameT, exportCamCtrl),
        config,
        aspectMode,
        bgMusicBufferRef.current,
        true,
        {
          onStatus: (msg) => {
            setStatusMsg(msg);
            setExportStatusMsg(msg);
          },
          onProgress: (pct) => {
            setExportProgress(pct);
            setExportElapsedSec((performance.now() - exportStartMsRef.current) / 1000);
          },
          onFallbackPlaybackStart: () => {},
          getCurrentPlaybackTime: () => startTime,
        },
        {
          resolution: '720p',
          fps: 30,
          segments: 1,
          musicVolume: 0,
          signal: controller.signal,
          range: {
            startTime,
            endTime,
            label: `r${hiRank}-r${loRank}`,
            isQuickTest: true,
          },
        }
      );
      setExportCompleted(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Quick Test Export failed.';
      setStatusIsError(true);
      setStatusMsg(msg);
      setExportStatusIsError(true);
      setExportStatusMsg(msg);
    } finally {
      offscreenEngine?.dispose();
      exportAbortRef.current = null;
      setIsExporting(false);
    }
  };

  const handleCancelExport = () => {
    exportAbortRef.current?.abort();
  };

  const commitConfirmDialog = () => {
    if (!pendingConfirm) return;
    if (pendingConfirm.kind === 'deleteProject') {
      const target = pendingConfirm.project;
      setProjectsState((prev) => deleteProject(prev.projects, target.id, prev.activeProjectId));
      setStatusIsError(false);
      setStatusMsg(`Deleted project "${target.name}".`);
    } else if (pendingConfirm.kind === 'deleteItem') {
      const targetIdx = pendingConfirm.idx;
      if (config.items.length > 2) {
        const nextItems = config.items.filter((_, i) => i !== targetIdx);
        updateConfig({ ...config, items: nextItems });
      }
    } else if (pendingConfirm.kind === 'resetCamera') {
      handleCameraControlChange({ ...DEFAULT_CAMERA_CONTROL });
    }
    setPendingConfirm(null);
  };

  const confirmDialogProps = (() => {
    if (!pendingConfirm) return null;
    if (pendingConfirm.kind === 'deleteProject') {
      return {
        title: `Delete "${pendingConfirm.project.name}"?`,
        message:
          'This removes the project and its saved edits from your workspace. This action cannot be undone.',
        confirmLabel: 'Delete Project',
        destructive: true,
      };
    }
    if (pendingConfirm.kind === 'deleteItem') {
      return {
        title: `Remove "${pendingConfirm.itemName}"?`,
        message: 'This pillar will be removed from the project dataset.',
        confirmLabel: 'Remove Pillar',
        destructive: true,
      };
    }
    return {
      title: 'Reset camera settings?',
      message:
        'Restore zoom to 1.00x, angle and tilt to 0°, and switch back to Auto Path.',
      confirmLabel: 'Reset Camera',
      destructive: false,
    };
  })();

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#09090b] text-zinc-100 flex flex-col">
      {/* TOP BAR */}
      <header className="h-13 px-4 border-b border-zinc-800 bg-[#121215] flex items-center justify-between gap-4 shrink-0">
        {/* Left: Mobile Drawer Trigger + Brand Logo */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsMobileSidebarOpen(true)}
            aria-label="Open projects drawer"
            className="lg:hidden p-1.5 rounded-lg bg-[#18181c] border border-zinc-800 text-zinc-300 hover:text-white"
          >
            <FolderKanban className="w-4 h-4" />
          </button>

          <a
            href="/"
            className="flex items-center gap-2 text-sm font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            <span
              aria-hidden="true"
              className="w-5 h-5 rounded-md bg-[#dc2626] flex items-center justify-center text-[10px] font-bold text-white"
            >
              M
            </span>
            <span>Monolith Studio</span>
          </a>
        </div>

        {/* Center: Editable Active Project Name + Saved Status */}
        <div className="hidden sm:flex items-center justify-center gap-2.5 min-w-0 flex-1 max-w-md">
          {isEditingTopName ? (
            <input
              autoFocus
              aria-label="Rename active project"
              value={topNameDraft}
              onChange={(e) => setTopNameDraft(e.target.value)}
              onBlur={() => {
                if (topNameDraft.trim()) {
                  handleRenameProject(activeProject.id, topNameDraft.trim());
                }
                setIsEditingTopName(false);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (topNameDraft.trim()) {
                    handleRenameProject(activeProject.id, topNameDraft.trim());
                  }
                  setIsEditingTopName(false);
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  setIsEditingTopName(false);
                }
              }}
              className="bg-[#09090b] border border-zinc-600 rounded-lg px-2.5 py-1 text-xs font-semibold text-white text-center w-56 focus:outline-none focus:border-[#dc2626]"
            />
          ) : (
            <button
              type="button"
              onClick={() => {
                setTopNameDraft(activeProject.name);
                setIsEditingTopName(true);
              }}
              title="Click to rename active project"
              className="group px-2.5 py-1 rounded-lg hover:bg-[#18181c] border border-transparent hover:border-zinc-800 flex items-center gap-1.5 min-w-0 transition-colors"
            >
              <span
                data-testid="active-project-name"
                className="text-xs font-semibold text-zinc-100 truncate"
              >
                {activeProject.name}
              </span>
              <Pencil className="w-3 h-3 text-zinc-500 opacity-0 group-hover:opacity-100 shrink-0 transition-opacity" />
            </button>
          )}

          <span
            data-testid="autosave-status"
            className="hidden sm:inline-flex items-center gap-1 text-[11px] text-zinc-400 shrink-0"
          >
            {saveBadgeState === 'saving' ? (
              <>
                <Loader2 className="w-3 h-3 animate-spin text-zinc-400" />
                <span>Saving...</span>
              </>
            ) : (
              <>
                <Check className="w-3 h-3 text-zinc-400" />
                <span>Saved</span>
              </>
            )}
          </span>
        </div>

        {/* Right: Mobile Inspector + General Actions + Thumbnail Maker + Export */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setIsMobileInspectorOpen(true)}
            aria-label="Open inspector drawer"
            className="lg:hidden p-1.5 rounded-lg bg-[#18181c] border border-zinc-800 text-zinc-300 hover:text-white"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>

          {studioDefault && !isActiveMatchingDefault && (
            <button
              type="button"
              data-testid="apply-default-btn"
              onClick={handleApplySavedDefault}
              aria-label="Apply Default"
              title={`Apply saved studio defaults (from ${studioDefault.sourceProjectName}) to this project`}
              className="bg-[#18181c] hover:bg-zinc-800 border border-zinc-800 text-zinc-200 px-2.5 py-1.5 rounded-lg font-medium text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5 text-zinc-400" />
              <span className="hidden md:inline">Apply Default</span>
            </button>
          )}

          <button
            type="button"
            data-testid="set-as-default-btn"
            onClick={handleSetAsDefault}
            aria-label={defaultSavedFlash ? 'Saved as Default' : 'Set as Default'}
            title="Save current design, camera, layout, and scale settings as the studio default"
            className={`border px-3 py-1.5 rounded-lg font-medium text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
              defaultSavedFlash
                ? 'bg-emerald-950/50 border-emerald-700/70 text-emerald-200'
                : 'bg-[#18181c] hover:bg-zinc-800 border-zinc-800 text-zinc-100'
            }`}
          >
            {defaultSavedFlash ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <BookmarkCheck
                className={`w-3.5 h-3.5 ${
                  isActiveMatchingDefault ? 'text-[#dc2626]' : 'text-zinc-400'
                }`}
              />
            )}
            <span className="hidden sm:inline">
              {defaultSavedFlash ? 'Default Saved' : 'Set as Default'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setIsThumbnailMakerOpen(true)}
            className="bg-[#18181c] hover:bg-zinc-800 border border-zinc-800 text-zinc-100 px-3 py-1.5 rounded-lg font-medium text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <ImagePlus className="w-3.5 h-3.5 text-zinc-400" />
            <span className="hidden sm:inline">Thumbnail Maker</span>
          </button>

          <button
            type="button"
            data-testid="open-export-btn"
            onClick={() => {
              if (!isExporting) {
                setExportCompleted(false);
                setExportStatusMsg('');
                setExportStatusIsError(false);
              }
              setIsExportDialogOpen(true);
            }}
            className="bg-[#dc2626] hover:bg-red-500 text-white px-3.5 py-1.5 rounded-lg font-semibold text-xs flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            {isExporting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Film className="w-3.5 h-3.5" />
            )}
            <span>{isExporting ? `Exporting ${exportProgress}%` : 'Export'}</span>
          </button>
        </div>
      </header>

      {/* 3-COLUMN STUDIO WORKSPACE (Single Screen, Independent Scrolling) */}
      <main className="flex-1 min-h-0 flex overflow-hidden">
        <ProjectsSidebar
          projects={projectsState.projects}
          activeProjectId={activeProject.id}
          isCollapsed={isSidebarCollapsed}
          isMobileOpen={isMobileSidebarOpen}
          onToggleCollapse={() => setIsSidebarCollapsed((c) => !c)}
          onCloseMobile={() => setIsMobileSidebarOpen(false)}
          onSelectProject={handleSelectProject}
          onCreateBlank={handleCreateBlankProject}
          onDuplicateProject={handleDuplicateProject}
          onRenameProject={handleRenameProject}
          onTogglePin={handleTogglePinProject}
          onRequestDelete={(project) => setPendingConfirm({ kind: 'deleteProject', project })}
          onReorderProjects={handleReorderProjects}
        />

        <VideoViewport
          canvasRef={displayCanvasRef}
          scrubberRef={scrubberRef}
          timeLabelRef={timeLabelRef}
          aspectMode={aspectMode}
          isExporting={isExporting}
          isPlaying={isPlaying}
          isMuted={isMuted}
          speed={speed}
          previewQuality={previewQuality}
          cameraOnlyPreview={cameraOnlyPreview}
          cameraControl={cameraControl}
          cameraStyle={config.cameraStyle ?? 'smoothPan'}
          showCameraPath={showCameraPath}
          compiledPath={compiledPath}
          keyframes={config.cameraKeyframes}
          selectedKeyframeId={selectedKeyframeId}
          getCurrentTime={getCurrentTime}
          timeline={timeline}
          items={config.items}
          adaptiveNotice={adaptiveNotice}
          statusMsg={statusMsg}
          statusIsError={statusIsError}
          onAspectModeChange={setAspectMode}
          onTogglePlay={handleTogglePlay}
          onRestart={() => {
            ensureLiveAudio();
            pbRef.current.time = 0;
            playAnchorRef.current = {
              wallMs: performance.now(),
              timeSec: 0,
              speed: pbRef.current.speed,
            };
            pbRef.current.playing = true;
            setIsPlaying(true);
          }}
          onToggleMute={() => setIsMuted((m) => !m)}
          onSpeedChange={setSpeed}
          onPreviewQualityChange={handlePreviewQualityChange}
          onToggleCameraOnlyPreview={setCameraOnlyPreview}
          onDismissAdaptiveNotice={() => setAdaptiveNotice(null)}
          onCameraControlChange={handleCameraControlChange}
          onSelectKeyframeId={setSelectedKeyframeId}
          onUpdateKeyframe={handleUpdateKeyframe}
          onJumpToTime={handleJumpToTime}
          onScrub={handleScrub}
        />

        <StudioInspector
          projectName={activeProject.name}
          config={config}
          aspectMode={aspectMode}
          cameraControl={cameraControl}
          showCameraPath={showCameraPath}
          selectedKeyframeId={selectedKeyframeId}
          getCurrentTime={getCurrentTime}
          activeTab={activeTab}
          jsonText={jsonText}
          aiPrompt={aiPrompt}
          isGenerating={isGenerating}
          bgMusicName={bgMusicName}
          musicVolume={musicVolume}
          isMuted={isMuted}
          isMobileOpen={isMobileInspectorOpen}
          onCloseMobile={() => setIsMobileInspectorOpen(false)}
          onTabChange={setActiveTab}
          onConfigChange={updateConfig}
          onCameraControlChange={handleCameraControlChange}
          onToggleShowCameraPath={setShowCameraPath}
          onSelectKeyframeId={setSelectedKeyframeId}
          onJumpToTime={handleJumpToTime}
          onRequestResetCamera={() => setPendingConfirm({ kind: 'resetCamera' })}
          onRequestDeleteItem={(idx, itemName) =>
            setPendingConfirm({ kind: 'deleteItem', idx, itemName })
          }
          onJsonTextChange={setJsonText}
          onApplyJson={handleApplyJson}
          onAiPromptChange={setAiPrompt}
          onGenerateAI={handleGenerateAI}
          onImageUpload={handleImageUpload}
          onVideoUpload={handleVideoUpload}
          onClearVideo={handleClearVideo}
          onMusicUpload={handleMusicUpload}
          onClearMusic={handleClearMusic}
          onMusicVolumeChange={handleMusicVolumeChange}
          onToggleMute={() => setIsMuted((m) => !m)}
        />
      </main>

      <ExportDialog
        isOpen={isExportDialogOpen}
        projectName={activeProject.name}
        pillarCount={config.items.length}
        totalDurationSec={timeline.totalDuration}
        hasSoundtrack={Boolean(bgMusicName)}
        isMuted={isMuted}
        aspectMode={aspectMode}
        resolution={exportResolution}
        fps={exportFps}
        segments={exportSegments}
        isMobileDevice={isMobileDevice}
        isExporting={isExporting}
        progressPct={exportProgress}
        elapsedSec={exportElapsedSec}
        statusMsg={exportStatusMsg}
        statusIsError={exportStatusIsError}
        exportCompleted={exportCompleted}
        onResolutionChange={setExportResolution}
        onFpsChange={setExportFps}
        onAspectModeChange={setAspectMode}
        onSegmentsChange={setExportSegments}
        onStartExport={handleExportMP4}
        onStartQuickTestExport={handleQuickTestExport}
        getRangeDurationSec={(hi, lo) => {
          const b = getRankRangeBounds(hi, lo);
          return Math.max(0, b.endTime - b.startTime);
        }}
        onCancelExport={handleCancelExport}
        onClose={() => setIsExportDialogOpen(false)}
      />

      <ThumbnailMakerModal
        isOpen={isThumbnailMakerOpen}
        currentConfig={config}
        projects={projectsState.projects}
        activeProjectId={activeProject.id}
        imageCache={imageCacheRef.current}
        onClose={() => setIsThumbnailMakerOpen(false)}
      />

      {confirmDialogProps && (
        <ConfirmDialog
          isOpen={Boolean(pendingConfirm)}
          title={confirmDialogProps.title}
          message={confirmDialogProps.message}
          confirmLabel={confirmDialogProps.confirmLabel}
          destructive={confirmDialogProps.destructive}
          onConfirm={commitConfirmDialog}
          onCancel={() => setPendingConfirm(null)}
        />
      )}
    </div>
  );
}
