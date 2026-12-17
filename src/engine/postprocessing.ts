import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/examples/jsm/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type { PerformancePreset } from '../types/template';
import { getPerformancePresetSpec } from './performance';

/**
 * Layer 0 = world, pillars, sky, floor, glowing #1/#2/#3 ranks, bright 3D numbers, emissive accents
 * Layer 1 = crisp flags, item/country names, unit labels, callout cards (excluded from bloom & always razor-sharp)
 */
export const CRISP_OVERLAY_LAYER = 1;

export interface Vec3Like {
  x: number;
  y: number;
  z: number;
}

/**
 * Computes positive world-space depth along the camera's forward axis to keep
 * the focused pillar, recessed flag screen, and attached card inside the zero-CoC plane.
 */
export function computeBokehFocusDistance(
  cameraPos: Vec3Like,
  cameraDir: Vec3Like,
  targetPos: Vec3Like
): number {
  const dx = targetPos.x - cameraPos.x;
  const dy = targetPos.y - cameraPos.y;
  const dz = targetPos.z - cameraPos.z;
  const alongView = dx * cameraDir.x + dy * cameraDir.y + dz * cameraDir.z;
  return Math.max(4.0, alongView);
}

/**
 * Linear-HDR filmic color grading (gentle contrast S-curve, subtle warm-highlight /
 * cool-shadow split toning, clean vibrance), soft optical radial vignette, and gentle
 * highlight shoulder clamp so sky, floor, and white surfaces never clip flat white.
 * Runs strictly prior to OutputPass ACESFilmicToneMapping & SRGB transfer.
 */
export const CinematicGradeVignetteShader = {
  name: 'CinematicGradeVignetteShader',
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uContrast: { value: 1.07 },
    uVibrance: { value: 1.05 },
    uWarmth: { value: 0.028 },
    uCoolShadows: { value: 0.016 },
    uVignetteStrength: { value: 0.15 },
    uHighlightKnee: { value: 1.65 },
    uSunScreenPos: { value: new THREE.Vector2(0.16, 0.82) },
    uSunRaysStrength: { value: 0.0 },
    uSunRayColor: { value: new THREE.Color('#FFD9A0') },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uContrast;
    uniform float uVibrance;
    uniform float uWarmth;
    uniform float uCoolShadows;
    uniform float uVignetteStrength;
    uniform float uHighlightKnee;
    uniform vec2 uSunScreenPos;
    uniform float uSunRaysStrength;
    uniform vec3 uSunRayColor;
    varying vec2 vUv;

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = max(texel.rgb, vec3(0.0));

      // Filmic S-curve contrast & crisp shadow toe in linear HDR space
      vec3 mid = vec3(0.18);
      vec3 graded = mid * pow(max(col / mid, vec3(0.0001)), vec3(uContrast));
      col = mix(graded, col, smoothstep(0.85, 2.5, max(col.r, max(col.g, col.b))));

      float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));

      // Gentle vibrance boost weighted toward less-saturated tones so flags stay true
      float maxC = max(col.r, max(col.g, col.b));
      float minC = min(col.r, min(col.g, col.b));
      float sat = maxC > 0.0001 ? (maxC - minC) / maxC : 0.0;
      float vibAmt = mix(uVibrance, 1.0, smoothstep(0.35, 0.92, sat));
      col = mix(vec3(lum), col, vibAmt);

      // Subtle cinematic split-grade: warm sunlit highlights, cool architectural shadows
      float hiMask = smoothstep(0.22, 0.95, lum);
      float shMask = (1.0 - smoothstep(0.02, 0.36, lum)) * smoothstep(0.0, 0.05, lum);
      col += vec3(uWarmth, uWarmth * 0.45, -uWarmth * 0.65) * hiMask * max(lum, 0.25);
      col += vec3(-uCoolShadows * 0.4, 0.0, uCoolShadows) * shMask * 0.25;

      // Subtle screen-space radial sun rays (reuses tDiffuse, zero extra render targets)
      if (uSunRaysStrength > 0.001) {
        vec2 rayDelta = (uSunScreenPos - vUv) * (0.30 / 8.0);
        vec2 rayUv = vUv;
        float rayAccum = 0.0;
        for (int i = 0; i < 8; i++) {
          rayUv = clamp(rayUv + rayDelta, vec2(0.002), vec2(0.998));
          vec3 sCol = texture2D(tDiffuse, rayUv).rgb;
          float sLum = dot(sCol, vec3(0.2126, 0.7152, 0.0722));
          rayAccum += smoothstep(0.58, 1.35, sLum) * (1.0 - float(i) / 8.5);
        }
        float dSun = length((vUv - uSunScreenPos) * vec2(1.35, 1.0));
        float sunFalloff = exp(-dSun * 2.0);
        col += uSunRayColor * (rayAccum / 8.0) * sunFalloff * uSunRaysStrength * 1.35;
      }

      // Soft optical edge vignette keeping 5%-safe-zone HUD corners clean
      vec2 centered = (vUv - 0.5) * vec2(1.08, 1.02);
      float dist = length(centered);
      float vig = smoothstep(0.38, 0.84, dist);
      col *= 1.0 - vig * uVignetteStrength;

      // Smooth highlight shoulder roll-off so bloom + bright sky/floor never clip to flat white
      float peak = max(col.r, max(col.g, col.b));
      if (peak > uHighlightKnee) {
        float compressed = uHighlightKnee + (peak - uHighlightKnee) / (1.0 + (peak - uHighlightKnee) * 1.15);
        col *= compressed / max(peak, 0.0001);
      }

      gl_FragColor = vec4(max(col, vec3(0.0)), texel.a);
    }
  `,
};

export const VelocityMotionBlurShader = {
  name: 'VelocityMotionBlurShader',
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uVelocity: { value: new THREE.Vector2(0, 0) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uVelocity;
    varying vec2 vUv;
    void main() {
      vec2 vel = clamp(uVelocity, vec2(-0.032), vec2(0.032));
      if (dot(vel, vel) < 0.0000004) {
        gl_FragColor = texture2D(tDiffuse, vUv);
        return;
      }
      vec4 sum = vec4(0.0);
      for (int i = 0; i < 7; i++) {
        float offset = (float(i) / 6.0) - 0.5;
        vec2 sampleUv = clamp(vUv + vel * offset, vec2(0.001), vec2(0.999));
        sum += texture2D(tDiffuse, sampleUv);
      }
      gl_FragColor = sum / 7.0;
    }
  `,
};

export interface PostProcessFrameParams {
  focusTarget: THREE.Vector3;
  enableDof: boolean;
  dofAperture?: number;
  dofMaxBlur?: number;
  isNight: boolean;
  isBoldTiles?: boolean;
  enableRestrainedBloom?: boolean;
  bloomEnabled?: boolean;
  bloomStrength?: number;
  bloomRadius?: number;
  bloomThreshold?: number;
  gradeContrast?: number;
  gradeVibrance?: number;
  gradeWarmth?: number;
  gradeCoolShadows?: number;
  gradeVignetteStrength?: number;
  sunScreenPos?: [number, number];
  sunRaysStrength?: number;
  sunRayColorHex?: string;
  motionBlurVelocity?: [number, number];
  isPlayingPlayback?: boolean;
  isExport?: boolean;
  onPrepareBloomExtract?: (extracting: boolean) => void;
}

export interface PostProcessingPipeline {
  render: (params: PostProcessFrameParams) => void;
  whenReady: () => Promise<void>;
  dispose: () => void;
}

export function markCrispOverlaySubtree(obj: THREE.Object3D): void {
  obj.userData.crispOverlay = true;
  obj.layers.set(CRISP_OVERLAY_LAYER);
  obj.traverse((child) => {
    child.userData.crispOverlay = true;
    child.layers.set(CRISP_OVERLAY_LAYER);
  });
}

export function createPostProcessingPipeline(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  width: number,
  height: number,
  pixelRatio = 1,
  options?: {
    lightweight?: boolean;
    disableSmaa?: boolean;
    performancePreset?: PerformancePreset;
    bloomScale?: number;
    dofScale?: number;
    smaaScale?: number;
  }
): PostProcessingPipeline {
  const lightweight = Boolean(options?.lightweight);
  const presetSpec = options?.performancePreset
    ? getPerformancePresetSpec(options.performancePreset)
    : null;
  const bloomScale = options?.bloomScale ?? presetSpec?.bloomScale ?? (lightweight ? 0.35 : 1.0);
  const dofScale = options?.dofScale ?? presetSpec?.dofScale ?? (lightweight ? 0 : 1.0);
  const smaaScale = options?.smaaScale ?? presetSpec?.smaaScale ?? (options?.disableSmaa ? 0 : 1.0);
  const disableSmaa = lightweight || Boolean(options?.disableSmaa) || smaaScale <= 0;
  const scaledW = Math.max(1, Math.round(width * pixelRatio));
  const scaledH = Math.max(1, Math.round(height * pixelRatio));

  const hdrTarget = new THREE.WebGLRenderTarget(scaledW, scaledH, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: true,
  });
  hdrTarget.texture.colorSpace = THREE.LinearSRGBColorSpace;
  hdrTarget.texture.name = 'StudioComposer.HDR';

  const composer = new EffectComposer(renderer, hdrTarget);
  composer.setPixelRatio(pixelRatio);
  composer.setSize(width, height);

  // 1. Primary Linear HDR Scene Render (Layer 0 only when selective bloom runs; all layers when bloom is 0%)
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  // 2. Very Light Depth of Field (legacy High/Medium themes only; scaled by dofScale)
  const bokehPass =
    !lightweight && dofScale > 0
      ? new BokehPass(scene, camera, {
          focus: 18.0,
          aperture: 0.000052,
          maxblur: 0.0014,
        })
      : null;
  const bokehInternal = bokehPass
    ? (bokehPass as unknown as {
        _materialDepth: THREE.MeshDepthMaterial;
        uniforms: Record<string, { value: number }>;
      })
    : null;
  if (bokehPass && bokehInternal) {
    bokehPass.setSize(
      Math.max(64, Math.round(scaledW * dofScale)),
      Math.max(64, Math.round(scaledH * dofScale))
    );
    bokehInternal._materialDepth.side = THREE.DoubleSide;
    const originalBokehRender = bokehPass.render.bind(bokehPass);
    const hiddenForDepth: THREE.Object3D[] = [];
    bokehPass.render = (ren, writeBuf, readBuf, delta, maskActive) => {
      hiddenForDepth.length = 0;
      scene.traverse((obj) => {
        if (obj.visible && obj.userData?.skipDofDepth) {
          obj.visible = false;
          hiddenForDepth.push(obj);
        }
      });
      try {
        originalBokehRender(ren, writeBuf, readBuf, delta, maskActive);
      } finally {
        for (let i = 0; i < hiddenForDepth.length; i++) {
          hiddenForDepth[i].visible = true;
        }
        hiddenForDepth.length = 0;
      }
    };
    composer.addPass(bokehPass);
  }

  // 3. Selective HDR Bloom (0% cost when disabled; scaled by preset bloomScale)
  let currentBloomScale = lightweight ? 0.35 : Math.max(0.25, Math.min(1.0, bloomScale || 1.0));
  let currentBloomW = Math.max(64, Math.round(scaledW * currentBloomScale));
  let currentBloomH = Math.max(64, Math.round(scaledH * currentBloomScale));

  const bloomSourceTarget = new THREE.WebGLRenderTarget(currentBloomW, currentBloomH, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: true,
  });
  bloomSourceTarget.texture.colorSpace = THREE.LinearSRGBColorSpace;
  bloomSourceTarget.texture.name = 'StudioBloom.Source';

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(currentBloomW, currentBloomH),
    0.0,
    0.5,
    0.85
  );

  // Soft-clamped additive bloom composite shader (writes directly onto composer.readBuffer with needsSwap=false)
  const bloomBlendGeo = new THREE.PlaneGeometry(2, 2);
  const bloomBlendMat = new THREE.ShaderMaterial({
    uniforms: {
      tBloom: { value: null as THREE.Texture | null },
      uBloomMaxAdd: { value: 1.15 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tBloom;
      uniform float uBloomMaxAdd;
      varying vec2 vUv;
      void main() {
        vec3 b = max(texture2D(tBloom, vUv).rgb, vec3(0.0));
        float bMag = max(b.r, max(b.g, b.b));
        b *= smoothstep(0.015, 0.085, bMag);
        // Soft shoulder clamp per-channel so glow halos never blow out to solid white
        b = (b * uBloomMaxAdd) / (vec3(uBloomMaxAdd) + b * 0.72);
        gl_FragColor = vec4(b, 1.0);
      }
    `,
    blending: THREE.AdditiveBlending,
    depthTest: false,
    depthWrite: false,
    transparent: true,
  });
  const bloomBlendQuad = new THREE.Mesh(bloomBlendGeo, bloomBlendMat);
  const bloomBlendScene = new THREE.Scene();
  bloomBlendScene.add(bloomBlendQuad);
  const bloomBlendCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  const blackOccluderMat = new THREE.MeshBasicMaterial({
    color: '#000000',
    toneMapped: false,
  });

  // 4. Crisp Layer 1 Overlay Pass (flags, names, units, callouts) drawn AFTER bloom with Layer 0 depth intact
  const overlayPass = new RenderPass(scene, camera);
  overlayPass.clear = false;
  overlayPass.clearDepth = false;
  overlayPass.needsSwap = false;

  // Hook into RenderPass execution via thin wrapper passes inside composer
  const bloomCompositePass = new ShaderPass({
    uniforms: {},
    vertexShader: 'void main(){ gl_Position = vec4(0.0); }',
    fragmentShader: 'void main(){ gl_FragColor = vec4(0.0); }',
  });
  bloomCompositePass.needsSwap = false;
  bloomCompositePass.clear = false;

  let frameState: PostProcessFrameParams | null = null;
  let selectiveActiveThisFrame = false;

  const origRenderPassExec = renderPass.render.bind(renderPass);
  renderPass.render = (ren, writeBuf, readBuf, delta, maskActive) => {
    if (selectiveActiveThisFrame) {
      camera.layers.set(0);
    } else {
      camera.layers.enableAll();
    }
    try {
      origRenderPassExec(ren, writeBuf, readBuf, delta, maskActive);
    } finally {
      camera.layers.enableAll();
    }
  };

  const bloomInternal = bloomPass as unknown as {
    _fsQuad: { material: THREE.Material | null; render: (r: THREE.WebGLRenderer) => void };
    highPassUniforms: Record<string, { value: unknown }>;
    materialHighPassFilter: THREE.ShaderMaterial;
    renderTargetBright: THREE.WebGLRenderTarget;
    separableBlurMaterials: THREE.ShaderMaterial[];
    renderTargetsHorizontal: THREE.WebGLRenderTarget[];
    renderTargetsVertical: THREE.WebGLRenderTarget[];
    nMips: number;
    compositeMaterial: THREE.ShaderMaterial;
    bloomTintColors: THREE.Vector3[];
    clearColor: THREE.Color;
    _oldClearColor: THREE.Color;
    _oldClearAlpha: number;
  };

  const savedLayer1Mats: Array<{ mesh: THREE.Mesh; mat: THREE.Material | THREE.Material[] }> = [];
  const bloomBlurDirX = new THREE.Vector2(1, 0);
  const bloomBlurDirY = new THREE.Vector2(0, 1);

  bloomCompositePass.render = (ren, _writeBuf, readBuf) => {
    if (!selectiveActiveThisFrame || !frameState) return;
    const p = frameState;

    const desiredScale = lightweight
      ? 0.35
      : bloomScale < 0.99
        ? Math.max(0.25, bloomScale)
        : p.isPlayingPlayback && !p.isExport
          ? 0.5
          : 1.0;
    const targetBW = Math.max(64, Math.round(scaledW * desiredScale));
    const targetBH = Math.max(64, Math.round(scaledH * desiredScale));
    if (targetBW !== currentBloomW || targetBH !== currentBloomH) {
      currentBloomScale = desiredScale;
      currentBloomW = targetBW;
      currentBloomH = targetBH;
      bloomSourceTarget.setSize(targetBW, targetBH);
      bloomPass.setSize(targetBW, targetBH);
    }

    const strength = Math.max(0, p.bloomStrength ?? 0);
    const radius = p.bloomRadius ?? 0.5;
    const threshold = p.bloomThreshold ?? 0.85;

    bloomPass.strength = strength;
    bloomPass.radius = radius;
    bloomPass.threshold = threshold;

    // Step A: Render bloom-source buffer (Layer 0 brights; Layer 1 crisp overlays as pure black occluders)
    ren.getClearColor(bloomInternal._oldClearColor);
    bloomInternal._oldClearAlpha = ren.getClearAlpha();
    const oldAutoClear = ren.autoClear;
    const savedBg = scene.background;
    const savedFog = scene.fog;

    savedLayer1Mats.length = 0;
    scene.traverse((obj) => {
      if (obj.userData?.crispOverlay && (obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        savedLayer1Mats.push({ mesh, mat: mesh.material });
        mesh.material = blackOccluderMat;
      }
    });

    scene.background = null;
    scene.fog = null;
    scene.userData.isBloomExtract = true;
    p.onPrepareBloomExtract?.(true);
    const prevShadowAutoUpdate = ren.shadowMap.autoUpdate;
    ren.shadowMap.autoUpdate = false;

    try {
      camera.layers.enableAll();
      ren.autoClear = true;
      ren.setClearColor(bloomInternal.clearColor, 1);
      ren.setRenderTarget(bloomSourceTarget);
      ren.clear();
      ren.render(scene, camera);
    } finally {
      ren.shadowMap.autoUpdate = prevShadowAutoUpdate;
      scene.userData.isBloomExtract = false;
      p.onPrepareBloomExtract?.(false);
      scene.background = savedBg;
      scene.fog = savedFog;
      for (let i = 0; i < savedLayer1Mats.length; i++) {
        savedLayer1Mats[i].mesh.material = savedLayer1Mats[i].mat;
      }
      savedLayer1Mats.length = 0;
    }

    // Step B: Run UnrealBloomPass high-pass extract + 5-mip Gaussian blur + mip composite (skip redundant readBuffer overwrite)
    ren.autoClear = false;
    ren.setClearColor(bloomInternal.clearColor, 0);

    bloomInternal.highPassUniforms['tDiffuse'].value = bloomSourceTarget.texture;
    bloomInternal.highPassUniforms['luminosityThreshold'].value = threshold;
    bloomInternal._fsQuad.material = bloomInternal.materialHighPassFilter;
    ren.setRenderTarget(bloomInternal.renderTargetBright);
    ren.clear();
    bloomInternal._fsQuad.render(ren);

    let inputRT = bloomInternal.renderTargetBright;
    for (let i = 0; i < bloomInternal.nMips; i++) {
      const blurMat = bloomInternal.separableBlurMaterials[i];
      bloomInternal._fsQuad.material = blurMat;
      blurMat.uniforms['colorTexture'].value = inputRT.texture;
      blurMat.uniforms['direction'].value = bloomBlurDirX;
      ren.setRenderTarget(bloomInternal.renderTargetsHorizontal[i]);
      ren.clear();
      bloomInternal._fsQuad.render(ren);

      blurMat.uniforms['colorTexture'].value = bloomInternal.renderTargetsHorizontal[i].texture;
      blurMat.uniforms['direction'].value = bloomBlurDirY;
      ren.setRenderTarget(bloomInternal.renderTargetsVertical[i]);
      ren.clear();
      bloomInternal._fsQuad.render(ren);

      inputRT = bloomInternal.renderTargetsVertical[i];
    }

    bloomInternal._fsQuad.material = bloomInternal.compositeMaterial;
    bloomInternal.compositeMaterial.uniforms['bloomStrength'].value = strength;
    bloomInternal.compositeMaterial.uniforms['bloomRadius'].value = radius;
    bloomInternal.compositeMaterial.uniforms['bloomTintColors'].value =
      bloomInternal.bloomTintColors;
    ren.setRenderTarget(bloomInternal.renderTargetsHorizontal[0]);
    ren.clear();
    bloomInternal._fsQuad.render(ren);

    // Step C: Soft-clamped additive composite onto composer.readBuffer (preserving Layer 0 depth buffer!)
    bloomBlendMat.uniforms.tBloom.value = bloomInternal.renderTargetsHorizontal[0].texture;
    ren.setRenderTarget(readBuf);
    ren.render(bloomBlendScene, bloomBlendCam);

    ren.setClearColor(bloomInternal._oldClearColor, bloomInternal._oldClearAlpha);
    ren.autoClear = oldAutoClear;
  };

  const origOverlayExec = overlayPass.render.bind(overlayPass);
  overlayPass.render = (ren, writeBuf, readBuf, delta, maskActive) => {
    if (!selectiveActiveThisFrame) return;
    const savedBg = scene.background;
    const prevShadowAutoUpdate = ren.shadowMap.autoUpdate;
    scene.background = null;
    ren.shadowMap.autoUpdate = false;
    camera.layers.set(CRISP_OVERLAY_LAYER);
    try {
      origOverlayExec(ren, writeBuf, readBuf, delta, maskActive);
    } finally {
      ren.shadowMap.autoUpdate = prevShadowAutoUpdate;
      scene.background = savedBg;
      camera.layers.enableAll();
    }
  };

  composer.addPass(bloomCompositePass);
  composer.addPass(overlayPass);

  // 4b. Deterministic Camera Velocity Motion Blur (off unless enabled)
  const motionBlurPass = new ShaderPass(VelocityMotionBlurShader);
  motionBlurPass.enabled = false;
  composer.addPass(motionBlurPass);

  // 5. Filmic Color Grading, Soft Vignette & Highlight Shoulder Roll-Off
  const gradePass = new ShaderPass(CinematicGradeVignetteShader);
  composer.addPass(gradePass);

  // 6. Subpixel Morphological Anti-Aliasing (omitted in Low or software GL, scaled in Medium, full in High/Final)
  const smaaPass = !disableSmaa ? new SMAAPass() : null;
  if (smaaPass) {
    smaaPass.setSize(
      Math.max(1, Math.round(scaledW * Math.max(0.25, Math.min(1.0, smaaScale)))),
      Math.max(1, Math.round(scaledH * Math.max(0.25, Math.min(1.0, smaaScale))))
    );
    composer.addPass(smaaPass);
  }

  // 7. Single ACESFilmicToneMapping + SRGBColorSpace Output Transform
  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  const camDir = new THREE.Vector3();

  const render = (params: PostProcessFrameParams) => {
    const {
      focusTarget,
      enableDof,
      isNight,
      isBoldTiles,
      bloomEnabled,
      bloomStrength = 0,
    } = params;

    frameState = params;
    selectiveActiveThisFrame = Boolean(bloomEnabled && bloomStrength > 0.001);
    bloomCompositePass.enabled = selectiveActiveThisFrame;
    overlayPass.enabled = selectiveActiveThisFrame;

    if (params.motionBlurVelocity) {
      const [vx, vy] = params.motionBlurVelocity;
      const mag = Math.hypot(vx, vy);
      motionBlurPass.enabled = mag > 0.0008;
      if (motionBlurPass.enabled) {
        motionBlurPass.uniforms.uVelocity.value.set(vx, vy);
      }
    } else {
      motionBlurPass.enabled = false;
    }

    if (bokehPass && bokehInternal) {
      const useDof = enableDof && (!isBoldTiles || typeof params.dofMaxBlur === 'number') && !selectiveActiveThisFrame;
      bokehPass.enabled = useDof;
      if (useDof) {
        camera.getWorldDirection(camDir);
        bokehInternal.uniforms.focus.value = computeBokehFocusDistance(
          camera.position,
          camDir,
          focusTarget
        );
        bokehInternal.uniforms.aperture.value = params.dofAperture ?? 0.000052;
        bokehInternal.uniforms.maxblur.value = params.dofMaxBlur ?? 0.0014;
      }
    }

    if (lightweight) {
      gradePass.uniforms.uContrast.value = 1.0;
      gradePass.uniforms.uVibrance.value = 1.0;
      gradePass.uniforms.uWarmth.value = 0.0;
      gradePass.uniforms.uCoolShadows.value = 0.0;
      gradePass.uniforms.uVignetteStrength.value = 0.0;
      gradePass.uniforms.uHighlightKnee.value = 1.55;
      gradePass.uniforms.uSunRaysStrength.value = 0.0;
    } else {
      gradePass.uniforms.uContrast.value = params.gradeContrast ?? (isBoldTiles ? 1.07 : 1.13);
      gradePass.uniforms.uVibrance.value = params.gradeVibrance ?? (isBoldTiles ? 1.05 : 1.09);
      gradePass.uniforms.uWarmth.value = params.gradeWarmth ?? (isNight ? 0.006 : 0.025);
      gradePass.uniforms.uCoolShadows.value = params.gradeCoolShadows ?? (isNight ? 0.02 : 0.018);
      gradePass.uniforms.uVignetteStrength.value = params.gradeVignetteStrength ?? (isNight ? 0.2 : 0.15);
      gradePass.uniforms.uHighlightKnee.value = isNight ? 1.75 : 1.65;
      if (params.sunScreenPos) {
        gradePass.uniforms.uSunScreenPos.value.set(
          params.sunScreenPos[0],
          params.sunScreenPos[1]
        );
      }
      if (params.sunRayColorHex) {
        gradePass.uniforms.uSunRayColor.value.set(params.sunRayColorHex);
      }
      gradePass.uniforms.uSunRaysStrength.value = isNight ? 0.0 : (params.sunRaysStrength ?? 0.0);
    }

    composer.render();
    frameState = null;
  };

  const whenReady = async () => {
    if (!smaaPass) return;
    const smaaInternal = smaaPass as unknown as {
      _areaTexture?: THREE.Texture;
      _searchTexture?: THREE.Texture;
    };
    const waitTex = (tex?: THREE.Texture) =>
      new Promise<void>((resolve) => {
        const img = tex?.image as HTMLImageElement | undefined;
        if (!img || img.complete) {
          resolve();
          return;
        }
        img.addEventListener('load', () => resolve(), { once: true });
        img.addEventListener('error', () => resolve(), { once: true });
      });
    await Promise.all([waitTex(smaaInternal._areaTexture), waitTex(smaaInternal._searchTexture)]);
  };

  const dispose = () => {
    renderPass.dispose();
    bokehPass?.dispose();
    bloomPass.dispose();
    bloomCompositePass.dispose();
    overlayPass.dispose();
    motionBlurPass.dispose();
    bloomSourceTarget.dispose();
    bloomBlendGeo.dispose();
    bloomBlendMat.dispose();
    blackOccluderMat.dispose();
    gradePass.dispose();
    smaaPass?.dispose();
    outputPass.dispose();
    composer.dispose();
    hdrTarget.dispose();
  };

  return {
    render,
    whenReady,
    dispose,
  };
}
