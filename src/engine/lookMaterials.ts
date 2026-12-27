import * as THREE from 'three';
import type {
  PillarColorMode,
  PillarGraniteVariant,
  PillarMarbleVariant,
  PillarMetalVariant,
  PillarSolidFinish,
  PillarStyleId,
  PreviewQuality,
} from '../types/template';
import { createBeveledPillarShaftGeometry } from './architecture';
import {
  DEFAULT_PILLAR_BRUSHED_TOP_BAND,
  DEFAULT_PILLAR_GRANITE_VARIANT,
  DEFAULT_PILLAR_MARBLE_VARIANT,
  DEFAULT_PILLAR_METAL_VARIANT,
  DEFAULT_PILLAR_MICRO_DETAIL,
  DEFAULT_PILLAR_SOLID_FINISH,
  FLOOR_STYLE_MAP,
  METAL_VARIANT_OPTIONS,
  PILLAR_STYLE_MAP,
  SOLID_FINISH_OPTIONS,
  type FloorStyleDef,
  type PillarStyleDef,
} from './lookStyles';
import {
  createBoldTilesTopCapTexture,
  createNormalMapFromHeightCanvas,
  createThemePillarTextures,
  type ThemeSurfaceSet,
} from './textures';

function hash2D(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

const FLOOR_MODE_INDEX: Record<FloorStyleDef['id'], number> = {
  glossyTiles: 0,
  darkMirror: 1,
  wetConcrete: 2,
  checkerboard: 3,
  sandDunes: 4,
  water: 5,
  grassField: 6,
  cityRooftop: 7,
  snowIce: 8,
  studioCyc: 9,
};

export function createUnifiedFloorReflectorShader(
  floorDef: FloorStyleDef,
  reflectionPct: number,
  aspect: number,
  quality: PreviewQuality = 'high'
) {
  const modeIdx = FLOOR_MODE_INDEX[floorDef.id] ?? 0;
  const isFast = quality === 'low' || quality === 'medium' ? 1.0 : 0.0;
  const reflStrength = THREE.MathUtils.clamp(reflectionPct / 100, 0, 0.6);

  const sunSpecIntensity =
    floorDef.id === 'water' || floorDef.id === 'wetConcrete'
      ? 0.85
      : floorDef.id === 'glossyTiles' || floorDef.id === 'checkerboard' || floorDef.id === 'snowIce' || floorDef.id === 'darkMirror'
        ? 0.62
        : floorDef.id === 'cityRooftop'
          ? 0.45
          : 0.18;

  return {
    name: 'UnifiedLookFloorShader',
    uniforms: {
      color: { value: new THREE.Color(0xffffff) },
      tDiffuse: { value: null as THREE.Texture | null },
      textureMatrix: { value: new THREE.Matrix4() },
      uFloorMode: { value: modeIdx },
      uBaseColor: { value: new THREE.Color(floorDef.baseHex) },
      uSecondaryColor: { value: new THREE.Color(floorDef.secondaryHex) },
      uAccentColor: { value: new THREE.Color(floorDef.accentHex) },
      uHorizonColor: { value: new THREE.Color(floorDef.fogColor) },
      uSunDir: { value: new THREE.Vector3(...floorDef.sunDir).normalize() },
      uSunColor: { value: new THREE.Color(floorDef.sunColor) },
      uSunSpecIntensity: { value: sunSpecIntensity },
      uAspect: { value: aspect },
      uReflectionStrength: { value: reflStrength },
      uReflFadeStart: { value: 26.0 },
      uReflFadeEnd: { value: 118.0 },
      uHorizonFadeStart: { value: floorDef.id === 'studioCyc' ? 52.0 : 120.0 },
      uHorizonFadeEnd: { value: floorDef.id === 'studioCyc' ? 185.0 : 520.0 },
      uTime: { value: 0.0 },
      uFastMode: { value: isFast },
      uHasReflectionTex: { value: reflStrength > 0.002 ? 1.0 : 0.0 },
      uBloomExtract: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      uniform mat4 textureMatrix;
      varying vec4 vUv;
      varying vec3 vWorldPos;

      #include <common>
      #include <logdepthbuf_pars_vertex>

      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;
        vUv = textureMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * viewMatrix * worldPos;
        #include <logdepthbuf_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform int uFloorMode;
      uniform vec3 uBaseColor;
      uniform vec3 uSecondaryColor;
      uniform vec3 uAccentColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uSunSpecIntensity;
      uniform float uAspect;
      uniform float uReflectionStrength;
      uniform float uReflFadeStart;
      uniform float uReflFadeEnd;
      uniform float uHorizonFadeStart;
      uniform float uHorizonFadeEnd;
      uniform float uTime;
      uniform float uFastMode;
      uniform float uHasReflectionTex;
      uniform float uBloomExtract;
      varying vec4 vUv;
      varying vec3 vWorldPos;

      #include <logdepthbuf_pars_fragment>

      float fHash(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      float fNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(fHash(i), fHash(i + vec2(1.0, 0.0)), u.x),
          mix(fHash(i + vec2(0.0, 1.0)), fHash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fFbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
        for (int i = 0; i < 4; i++) {
          v += a * fNoise(p);
          p = rot * p * 2.02 + vec2(7.1, 3.9);
          a *= 0.5;
        }
        return v;
      }

      vec3 samplePlanarRefl(vec2 projUv, float camDist, float blurMul, float fastMode) {
        if (uHasReflectionTex < 0.5) {
          return uHorizonColor * 0.72;
        }
        float blurT = smoothstep(5.0, 74.0, camDist);
        if (blurMul <= 0.08) {
          return texture2D(tDiffuse, clamp(projUv, vec2(0.002), vec2(0.998))).rgb;
        }
        if (fastMode > 0.5) {
          // Crisp 5-tap cross filter eliminates pixel stair-stepping on half-res targets while keeping reflections sharp
          float rFast = mix(0.00045, 0.0026, blurT) * blurMul;
          vec2 s = vec2(rFast / max(0.5, uAspect), rFast);
          vec3 c = texture2D(tDiffuse, clamp(projUv, vec2(0.002), vec2(0.998))).rgb * 0.44;
          c += texture2D(tDiffuse, clamp(projUv + vec2(s.x, 0.0), 0.001, 0.999)).rgb * 0.14;
          c += texture2D(tDiffuse, clamp(projUv - vec2(s.x, 0.0), 0.001, 0.999)).rgb * 0.14;
          c += texture2D(tDiffuse, clamp(projUv + vec2(0.0, s.y), 0.001, 0.999)).rgb * 0.14;
          c += texture2D(tDiffuse, clamp(projUv - vec2(0.0, s.y), 0.001, 0.999)).rgb * 0.14;
          return c;
        }
        float radius = mix(0.00028, 0.0044, blurT) * blurMul;
        vec2 stepUv = vec2(radius / max(0.5, uAspect), radius);
        vec3 refl = texture2D(tDiffuse, projUv).rgb * 0.32;
        refl += texture2D(tDiffuse, clamp(projUv + vec2(stepUv.x, 0.0), 0.001, 0.999)).rgb * 0.11;
        refl += texture2D(tDiffuse, clamp(projUv - vec2(stepUv.x, 0.0), 0.001, 0.999)).rgb * 0.11;
        refl += texture2D(tDiffuse, clamp(projUv + vec2(0.0, stepUv.y), 0.001, 0.999)).rgb * 0.11;
        refl += texture2D(tDiffuse, clamp(projUv - vec2(0.0, stepUv.y), 0.001, 0.999)).rgb * 0.11;
        refl += texture2D(tDiffuse, clamp(projUv + vec2(stepUv.x, stepUv.y) * 0.72, 0.001, 0.999)).rgb * 0.06;
        refl += texture2D(tDiffuse, clamp(projUv + vec2(-stepUv.x, stepUv.y) * 0.72, 0.001, 0.999)).rgb * 0.06;
        refl += texture2D(tDiffuse, clamp(projUv + vec2(stepUv.x, -stepUv.y) * 0.72, 0.001, 0.999)).rgb * 0.06;
        refl += texture2D(tDiffuse, clamp(projUv - vec2(stepUv.x, stepUv.y) * 0.72, 0.001, 0.999)).rgb * 0.06;
        return refl;
      }

      void main() {
        #include <logdepthbuf_fragment>

        vec2 projUv = clamp(vUv.xy / max(0.0001, vUv.w), vec2(0.002), vec2(0.998));
        vec3 toCam = cameraPosition - vWorldPos;
        float camDist = length(toCam);
        vec3 viewDir = toCam / max(0.0001, camDist);
        float fresnel = pow(1.0 - clamp(viewDir.y, 0.0, 1.0), 2.1);
        float distFade = 1.0 - smoothstep(uReflFadeStart, uReflFadeEnd, camDist) * 0.85;
        float reflBudget = clamp(uReflectionStrength, 0.0, 0.60);

        vec3 floorRgb = uBaseColor;

        if (uFloorMode == 0) {
          // 1. Glossy Architectural Porcelain Slabs (chamfered bevels, stone veining, per-tile tonal variation, matte grout)
          vec2 tileCoord = vWorldPos.xz * 0.25;
          vec2 tileId = floor(tileCoord);
          vec2 tileLocal = fract(tileCoord);
          vec2 tileDeriv = max(vec2(0.0001), fwidth(tileCoord));
          float maxDeriv = max(tileDeriv.x, tileDeriv.y);
          // Nyquist-aware distance fade eliminates mid-distance dark grid moiré cleanly
          float seamFade = (1.0 - smoothstep(0.025, 0.115, maxDeriv)) * (1.0 - smoothstep(42.0, 135.0, camDist));
          float detailFade = 1.0 - smoothstep(0.022, 0.13, maxDeriv);
          float microFade = 1.0 - smoothstep(14.0, 75.0, camDist);

          // Fine crisp antialiased recessed grout line
          vec2 edgeDist = min(tileLocal, 1.0 - tileLocal);
          float groutW = max(0.0075, maxDeriv * 0.92);
          float seamX = 1.0 - smoothstep(groutW * 0.4, groutW * 1.25, edgeDist.x);
          float seamY = 1.0 - smoothstep(groutW * 0.4, groutW * 1.25, edgeDist.y);
          float seam = max(seamX, seamY) * seamFade;

          // Analytic chamfered bevel normal around each slab edge
          float bevelW = 0.042;
          vec2 bDir = vec2(0.0);
          if (edgeDist.x < bevelW) {
            bDir.x = (tileLocal.x < 0.5 ? -1.0 : 1.0) * (1.0 - edgeDist.x / bevelW);
          }
          if (edgeDist.y < bevelW) {
            bDir.y = (tileLocal.y < 0.5 ? -1.0 : 1.0) * (1.0 - edgeDist.y / bevelW);
          }
          vec3 tileN = normalize(vec3(bDir.x * 0.30 * detailFade, 1.0, bDir.y * 0.30 * detailFade));
          vec3 nSun = normalize(uSunDir);
          float bevelLit = clamp(dot(tileN, nSun) / max(0.25, nSun.y), 0.80, 1.20);
          // Subtle inner edge ambient occlusion recess next to grout
          float edgeAo = smoothstep(groutW * 0.8, groutW + 0.038, min(edgeDist.x, edgeDist.y));

          // Per-tile hash tonal + subtle warm/cool variation (no repetitive flat checker)
          float checker = mod(tileId.x + tileId.y, 2.0);
          float tileHash = fHash(tileId + vec2(17.3, 41.9));
          float tileTint = fHash(tileId * 1.7 + vec2(5.1, 29.3));
          vec3 baseSlab = mix(uBaseColor * 0.94, uBaseColor * 1.05, checker * 0.4 + tileHash * 0.6);
          baseSlab *= mix(vec3(0.965, 0.985, 1.02), vec3(1.02, 1.0, 0.97), tileTint);

          // Multi-scale honed stone / porcelain veining & mineral speckle
          vec2 stoneUv = vWorldPos.xz * 0.45 + tileId * vec2(2.71, 1.93);
          float veinWarp = fFbm(stoneUv * 0.65);
          float vein = sin(stoneUv.x * 2.1 + stoneUv.y * 1.3 + veinWarp * 4.2) * 0.5 + 0.5;
          float fineVein = smoothstep(0.62, 0.96, vein) * 0.06;
          float macroCloud = (fFbm(stoneUv * 0.35 + vec2(8.1, -3.4)) - 0.5) * 0.085;
          float mineralGrain = (fNoise(vWorldPos.xz * 10.5) - 0.5) * 0.04 * microFade;
          vec3 slabCol = baseSlab * (1.0 + (macroCloud + fineVein + mineralGrain) * detailFade);

          // Apply chamfer directional lighting & gentle edge AO
          slabCol *= mix(1.0, bevelLit, detailFade * 0.78) * mix(0.91, 1.0, mix(1.0, edgeAo, seamFade));

          // Refined architectural light-slate matte grout
          vec3 groutCol = uBaseColor * 0.70 * mix(0.94, 1.05, fNoise(vWorldPos.xz * 18.0) * microFade);
          vec3 litTiles = mix(slabCol, groutCol, seam * 0.78);

          // Honed gloss variation: matte grout receives zero sharp mirror reflection
          float polishBreakup = mix(0.86, 1.10, fFbm(stoneUv * 0.9 + vec2(-4.2, 6.7)));
          float maskGloss = (1.0 - seam * 0.95) * polishBreakup;
          vec3 refl = samplePlanarRefl(projUv + bDir * 0.0018 * detailFade, camDist, 0.68, uFastMode);
          float reflMix = mix(reflBudget * 0.84, min(0.6, reflBudget * 1.15), fresnel) * maskGloss;
          floorRgb = mix(litTiles, refl, clamp(reflMix * distFade, 0.0, 0.58));

          // Crisp sunlit glint along slab bevel edges
          vec3 hVec = normalize(nSun + viewDir);
          float bevelGlint = pow(max(0.0, dot(tileN, hVec)), 52.0) * 0.20 * (1.0 - seam) * detailFade;
          floorRgb += uSunColor * bevelGlint;
        } else if (uFloorMode == 1) {
          // 2. Dark Mirror (near-black glossy floor + thin neon-blue grid lines)
          vec2 gridMajor = vWorldPos.xz * 0.28;
          vec2 derivMajor = max(vec2(0.0001), fwidth(gridMajor));
          vec2 distMajor = abs(fract(gridMajor - 0.5) - 0.5) / derivMajor;
          float majorLine = 1.0 - min(min(distMajor.x, distMajor.y), 1.0);
          float lineFade = 1.0 - smoothstep(32.0, 190.0, camDist);

          vec2 gridMinor = vWorldPos.xz * 1.4;
          vec2 derivMinor = max(vec2(0.0001), fwidth(gridMinor));
          vec2 distMinor = abs(fract(gridMinor - 0.5) - 0.5) / derivMinor;
          float minorLine = (1.0 - min(min(distMinor.x, distMinor.y), 1.0)) * (1.0 - smoothstep(14.0, 52.0, camDist));

          vec3 obsidian = mix(uBaseColor, uSecondaryColor, 0.35 * fresnel);
          vec3 gridLit = obsidian + uAccentColor * (majorLine * 0.68 * lineFade + minorLine * 0.14);
          vec3 refl = samplePlanarRefl(projUv, camDist, 0.22, uFastMode);
          float reflMix = clamp(reflBudget * mix(0.68, 1.12, fresnel) * distFade, 0.0, 0.62);
          floorRgb = mix(gridLit, refl, reflMix);
          floorRgb += uAccentColor * majorLine * 0.22 * lineFade;
        } else if (uFloorMode == 2) {
          // 3. Wet Concrete (troweled aggregate grey concrete with roughness variation & sharp puddles)
          float grain = fFbm(vWorldPos.xz * 0.45);
          float fineGrain = fNoise(vWorldPos.xz * 6.5);
          float puddleField = fFbm(vWorldPos.xz * 0.095 + vec2(3.1, -1.7));
          float puddleMask = smoothstep(0.49, 0.555, puddleField);
          float jointDeriv = max(0.0001, max(fwidth(vWorldPos.x * 0.14), fwidth(vWorldPos.z * 0.14)));
          vec2 jointLocal = abs(fract(vWorldPos.xz * 0.14 - 0.5) - 0.5) / jointDeriv;
          float expJoint = (1.0 - min(min(jointLocal.x, jointLocal.y), 1.0)) * (1.0 - smoothstep(32.0, 140.0, camDist));
          vec3 dryConc = mix(uBaseColor * 0.86, uBaseColor * 1.12, grain * 0.62 + fineGrain * 0.38);
          dryConc = mix(dryConc, uBaseColor * 0.56, expJoint * 0.65);
          vec3 wetConc = dryConc * 0.50;
          vec3 concreteBase = mix(dryConc, wetConc, puddleMask * 0.88);

          vec3 reflDry = samplePlanarRefl(projUv, camDist, 1.05, uFastMode);
          vec3 reflPuddle = samplePlanarRefl(projUv, camDist, 0.10, uFastMode);
          float dampRefl = reflBudget * mix(0.16, 0.32, fresnel) * (1.0 - puddleMask) * (1.0 - expJoint * 0.85);
          float puddleRefl = reflBudget * mix(0.92, 1.25, fresnel) * puddleMask;
          vec3 reflCol = mix(reflDry, reflPuddle, puddleMask);
          floorRgb = mix(concreteBase, reflCol, clamp((dampRefl + puddleRefl) * distFade, 0.0, 0.64));
        } else if (uFloorMode == 3) {
          // 4. Checkerboard Classic (polished marble black & white slabs with bevels & micro-grout)
          vec2 sq = vWorldPos.xz * 0.25;
          vec2 tileId = floor(sq);
          vec2 tileLocal = fract(sq);
          vec2 deriv = max(vec2(0.0001), fwidth(sq));
          float maxDeriv = max(deriv.x, deriv.y);
          float detailFade = 1.0 - smoothstep(0.04, 0.25, maxDeriv);

          vec2 fw = clamp(deriv * 1.25, vec2(0.0), vec2(0.5));
          vec2 p = smoothstep(vec2(0.5) - fw, vec2(0.5) + fw, tileLocal);
          float checker = mix(p.x, 1.0 - p.x, p.y);
          // Subtle marble veining inside each stone square
          vec2 mUv = vWorldPos.xz * 0.65 + tileId * vec2(1.9, 3.1);
          float mVein = smoothstep(0.52, 0.94, sin(mUv.x * 2.4 + mUv.y * 1.5 + fFbm(mUv * 0.7) * 4.5) * 0.5 + 0.5);
          vec3 lightMarble = mix(uBaseColor * 0.94, uBaseColor * 1.03, fFbm(mUv * 0.45)) * (1.0 - mVein * 0.11 * detailFade);
          vec3 darkMarble = mix(uSecondaryColor * 0.92, uSecondaryColor * 1.28, mVein * 0.42 * detailFade);
          vec3 checkerCol = mix(darkMarble, lightMarble, checker);

          vec2 edgeDist = min(tileLocal, 1.0 - tileLocal);
          float seam = (1.0 - smoothstep(0.006, max(0.015, maxDeriv * 1.1), min(edgeDist.x, edgeDist.y))) * detailFade;
          checkerCol = mix(checkerCol, mix(uSecondaryColor, uBaseColor, 0.28) * 0.75, seam * 0.72);

          vec3 refl = samplePlanarRefl(projUv, camDist, 0.52, uFastMode);
          float reflMix = clamp(reflBudget * mix(0.65, 1.05, fresnel) * distFade * (1.0 - seam * 0.88), 0.0, 0.6);
          floorRgb = mix(checkerCol, refl, reflMix);
        } else if (uFloorMode == 4) {
          // 5. Sand Dunes (warm desert sand, wind ripples & sunset directional slope shading)
          vec2 wp = vWorldPos.xz;
          float macroWave = sin(wp.x * 0.09 + wp.y * 0.04 + fFbm(wp * 0.045) * 3.0);
          float ripplePhase = wp.x * 2.2 + wp.y * 0.85 + fFbm(wp * 0.25) * 4.4;
          float rippleWave = sin(ripplePhase);
          float rippleDx = cos(ripplePhase) * 0.28 + cos(wp.x * 0.09 + wp.y * 0.04) * 0.14;
          float grain = (fNoise(wp * 12.0) - 0.5) * 0.05;
          vec3 sandN = normalize(vec3(-rippleDx, 1.0, -cos(ripplePhase) * 0.1));
          float nDotL = clamp(dot(sandN, normalize(uSunDir)), 0.18, 1.0);
          vec3 sandTint = mix(uSecondaryColor, uBaseColor, 0.55 + macroWave * 0.25 + rippleWave * 0.18) + grain;
          floorRgb = sandTint * mix(0.68, 1.14, nDotL) + uSunColor * (pow(nDotL, 5.0) * 0.08);
          if (reflBudget > 0.005) {
            vec3 refl = samplePlanarRefl(projUv, camDist, 1.4, uFastMode);
            floorRgb = mix(floorRgb, refl, clamp(reflBudget * 0.6 * distFade, 0.0, 0.4));
          }
        } else if (uFloorMode == 5) {
          // 6. Water (calm shallow water with gentle ripples & clear reflections)
          vec2 wp = vWorldPos.xz;
          float tShift = uTime * 0.55;
          float w1 = sin(wp.x * 1.15 + wp.y * 0.55 + tShift) * cos(wp.y * 0.9 - tShift * 0.7);
          float w2 = sin(wp.x * 2.3 - wp.y * 1.6 - tShift * 1.1) * 0.45;
          float wNoise = (fFbm(wp * 0.35 + vec2(tShift * 0.18, -tShift * 0.12)) - 0.5) * 0.9;
          vec2 wavePerturb = vec2(w1 + w2 * 0.6 + wNoise, w2 - w1 * 0.6 + wNoise) * 0.0085;
          vec3 waterDepthCol = mix(uSecondaryColor, uBaseColor, 0.5 + 0.35 * fFbm(wp * 0.14));
          float caustic = smoothstep(0.55, 0.92, fNoise(wp * 0.9 + wavePerturb * 14.0)) * 0.12;
          vec3 shallowCol = waterDepthCol + uAccentColor * caustic;

          vec3 refl = samplePlanarRefl(clamp(projUv + wavePerturb, vec2(0.002), vec2(0.998)), camDist, 0.16, uFastMode);
          float waterReflMix = clamp(reflBudget * mix(0.75, 1.25, fresnel) * distFade, 0.0, 0.68);
          floorRgb = mix(shallowCol, refl, waterReflMix);
        } else if (uFloorMode == 6) {
          // 7. Grass Field (short green turf + faint mowing stripes + optional subtle chalk line)
          vec2 wp = vWorldPos.xz;
          float stripeBand = smoothstep(-0.08, 0.08, sin(wp.x * 0.3927)); // 8m wide mowing bands
          float microBlade = fNoise(wp * 9.5) * 0.5 + fNoise(wp * 24.0) * 0.5;
          float pitchPatch = fFbm(wp * 0.085);
          vec3 turfCol = mix(uSecondaryColor, uBaseColor, stripeBand * 0.72 + 0.14);
          turfCol = mix(turfCol * 0.92, turfCol * 1.07, microBlade * 0.6 + pitchPatch * 0.4);

          // Crisp subtle stadium field line along Z = -8 and X grid every 24m
          float zLineCoord = abs(fract((wp.y + 4.0) / 28.0) - 0.5) * 28.0;
          float chalkW = max(0.08, fwidth(wp.y) * 1.6);
          float chalkLine = 1.0 - smoothstep(0.04, chalkW + 0.06, zLineCoord);
          float chalkFade = 1.0 - smoothstep(45.0, 180.0, camDist);
          floorRgb = mix(turfCol, vec3(0.88, 0.92, 0.88), chalkLine * 0.45 * chalkFade);
          if (reflBudget > 0.005) {
            vec3 refl = samplePlanarRefl(projUv, camDist, 1.5, uFastMode);
            floorRgb = mix(floorRgb, refl, clamp(reflBudget * 0.55 * distFade, 0.0, 0.38));
          }
        } else if (uFloorMode == 7) {
          // 8. City Rooftop (dark asphalt aggregate + painted rooftop markings)
          vec2 wp = vWorldPos.xz;
          float aggregate = fNoise(wp * 14.0) * 0.45 + fFbm(wp * 0.35) * 0.55;
          vec3 asphalt = mix(uBaseColor, uSecondaryColor, aggregate);
          // Crisp painted yellow lane divider along X = 0 / +-12m & white perimeter dashes
          float laneDist = abs(fract((wp.y + 5.5) / 22.0) - 0.5) * 22.0;
          float dash = smoothstep(-0.15, 0.15, sin(wp.x * 1.4));
          float paintW = max(0.09, fwidth(wp.y) * 1.6);
          float yellowLine = (1.0 - smoothstep(0.06, paintW + 0.08, laneDist)) * dash;
          float curbLine = 1.0 - smoothstep(0.09, paintW + 0.1, abs(fract((wp.y - 3.5) / 36.0) - 0.5) * 36.0);
          float lineFade = 1.0 - smoothstep(38.0, 170.0, camDist);
          asphalt = mix(asphalt, uAccentColor, yellowLine * 0.85 * lineFade);
          asphalt = mix(asphalt, vec3(0.78, 0.82, 0.88), curbLine * 0.52 * lineFade);

          vec3 refl = samplePlanarRefl(projUv, camDist, 1.25, uFastMode);
          float reflMix = clamp(reflBudget * mix(0.45, 0.9, fresnel) * distFade, 0.0, 0.42);
          floorRgb = mix(asphalt, refl, reflMix);
        } else if (uFloorMode == 8) {
          // 9. Snow / Ice (white-blue ice with crisp multi-scale cracks & strong glossy reflections)
          vec2 wp = vWorldPos.xz;
          float snowDrift = fFbm(wp * 0.14);
          float crack1 = 1.0 - smoothstep(0.0, 0.018, abs(fFbm(wp * 0.42 + vec2(4.2, -1.9)) - 0.5));
          float crack2 = 1.0 - smoothstep(0.0, 0.012, abs(fFbm(wp * 1.15 - vec2(1.7, 3.1)) - 0.5));
          float crackFade = 1.0 - smoothstep(26.0, 115.0, camDist);
          float crackMask = clamp(crack1 * 0.8 + crack2 * 0.48, 0.0, 1.0) * crackFade;
          vec3 iceBase = mix(uSecondaryColor, uBaseColor, 0.35 + snowDrift * 0.65);
          iceBase = mix(iceBase, uAccentColor * 0.72, crackMask * 0.62);
          float frostSparkle = smoothstep(0.78, 0.98, fNoise(wp * 14.0)) * 0.16 * crackFade;
          iceBase += vec3(0.88, 0.95, 1.0) * frostSparkle;

          vec3 refl = samplePlanarRefl(projUv, camDist, 0.24, uFastMode);
          float iceGloss = mix(0.68, 1.18, fresnel) * (1.0 - snowDrift * 0.22);
          float reflMix = clamp(reflBudget * iceGloss * distFade, 0.0, 0.62);
          floorRgb = mix(iceBase, refl, reflMix);
        } else {
          // 10. Studio Cyc (seamless matte grey infinity floor with subtle overhead softbox pool)
          float pool = 1.0 - smoothstep(8.0, 92.0, camDist);
          vec3 cyc = mix(uHorizonColor, uBaseColor, 0.25 + pool * 0.75);
          floorRgb = cyc;
          if (reflBudget > 0.005) {
            vec3 refl = samplePlanarRefl(projUv, camDist, 1.15, uFastMode);
            floorRgb = mix(floorRgb, refl, clamp(reflBudget * mix(0.4, 0.85, fresnel) * distFade, 0.0, 0.48));
          }
        }

        float horizonBlend = smoothstep(uHorizonFadeStart, uHorizonFadeEnd, camDist);

        // Soft warm specular streak along sun azimuth across reflective / semi-gloss floor
        vec3 nSunDir = normalize(uSunDir);
        vec3 reflRay = normalize(vec3(-viewDir.x, max(0.02, viewDir.y), -viewDir.z));
        float alignSun = max(0.0, dot(normalize(vec2(reflRay.x, reflRay.z) + vec2(0.0001)), normalize(vec2(nSunDir.x, nSunDir.z) + vec2(0.0001))));
        float elevMatch = exp(-pow((reflRay.y - max(0.08, nSunDir.y * 0.85)) * 3.8, 2.0));
        float sunSpec = (pow(alignSun, 26.0) * 0.36 + pow(alignSun, 7.0) * 0.12) * elevMatch * mix(0.35, 1.0, fresnel) * uSunSpecIntensity * (1.0 - horizonBlend);
        floorRgb += uSunColor * sunSpec;

        floorRgb = mix(floorRgb, uHorizonColor, horizonBlend * (uFloorMode == 9 ? 1.0 : 0.92));

        if (uBloomExtract > 0.5) {
          // Only bright neon floor lines (Dark Mirror) and genuine HDR specular highlights bloom; diffuse snow/tiles never wash out
          vec3 bloomFloor = max(floorRgb - vec3(0.92), vec3(0.0));
          if (uFloorMode == 1) {
            vec2 gMaj = vWorldPos.xz * 0.28;
            vec2 dMaj = max(vec2(0.0001), fwidth(gMaj));
            vec2 distM = abs(fract(gMaj - 0.5) - 0.5) / dMaj;
            float mLine = 1.0 - min(min(distM.x, distM.y), 1.0);
            float lFade = 1.0 - smoothstep(32.0, 190.0, camDist);
            bloomFloor += uAccentColor * (mLine * 1.15 * lFade) * (1.0 - horizonBlend);
          }
          gl_FragColor = vec4(bloomFloor, 1.0);
        } else {
          gl_FragColor = vec4(max(floorRgb, vec3(0.0)), 1.0);
        }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  };
}

/**
 * Builds an atmospheric ring of distant blurred-edge skyscraper silhouettes for the City Rooftop floor style.
 */
export function createCityRooftopSkyline(fogColorHex: string): {
  group: THREE.Group;
  dispose: () => void;
} {
  const group = new THREE.Group();
  const radius = 295;
  const count = 88;
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const bldgMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#2d3e58').lerp(new THREE.Color(fogColorHex), 0.42),
    fog: true,
    transparent: true,
    opacity: 0.78,
  });

  const mesh = new THREE.InstancedMesh(boxGeo, bldgMat, count);
  mesh.frustumCulled = false;
  const dummy = new THREE.Object3D();

  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + (hash2D(i, 3) - 0.5) * 0.05;
    const dist = radius + (hash2D(i, 11) - 0.5) * 65;
    const w = 14 + hash2D(i, 17) * 26;
    const d = 14 + hash2D(i, 23) * 22;
    const h = 16 + Math.pow(hash2D(i, 29), 1.45) * 76;
    dummy.position.set(Math.cos(angle) * dist, h * 0.5 - 1.5, Math.sin(angle) * dist);
    dummy.rotation.set(0, -angle, 0);
    dummy.scale.set(w, h, d);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;

  // Soft misty skyline base band along horizon
  const mistGeo = new THREE.CylinderGeometry(radius - 35, radius - 35, 34, 48, 1, true);
  const mistMat = new THREE.MeshBasicMaterial({
    color: fogColorHex,
    side: THREE.BackSide,
    transparent: true,
    opacity: 0.46,
    depthWrite: false,
    fog: false,
  });
  const mistMesh = new THREE.Mesh(mistGeo, mistMat);
  mistMesh.position.y = 14;

  group.add(mesh, mistMesh);

  return {
    group,
    dispose: () => {
      boxGeo.dispose();
      bldgMat.dispose();
      mistGeo.dispose();
      mistMat.dispose();
    },
  };
}

export interface PillarPoolOptions {
  metalVariant?: PillarMetalVariant;
  marbleVariant?: PillarMarbleVariant;
  graniteVariant?: PillarGraniteVariant;
}

export interface PillarMicroVariation {
  uvOffset: [number, number];
  uvAngle: number;
  brightnessJitter: number; // -0.015..+0.015
  hueJitter: number; // always 0 to prevent artificial hue shifts across pillars
  roughnessJitter: number; // -0.03..+0.03
}

/**
 * Deterministic per-pillar micro-variation derived strictly from pillar index so
 * no two pillars share identical texture coordinates while preserving exact chosen hue.
 */
export function computePillarMicroSeed(pillarIndex: number): PillarMicroVariation {
  const s = Math.max(0, Math.floor(pillarIndex)) + 1;
  const r1 = hash2D(s * 1.37, 11.73);
  const r2 = hash2D(s * 2.91, 47.19);
  const r3 = hash2D(s * 4.13, 83.41);
  const r4 = hash2D(s * 5.77, 19.83);
  return {
    uvOffset: [r1, r2],
    uvAngle: r3 * Math.PI * 2,
    brightnessJitter: (r4 - 0.5) * 0.03, // ±1.5% subtle tonal variance
    hueJitter: 0, // Zero hue drift: preserve exact chosen or per-item pillar hue
    roughnessJitter: (hash2D(s * 8.41, 29.13) - 0.5) * 0.06, // ±0.03 subtle sheen variance
  };
}

export interface ResolvedPillarMaterialSpec {
  styleId: PillarStyleId;
  textureSize: 512 | 1024;
  anisotropy: number;
  roughness: number;
  metalness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  envMapIntensity: number;
  opacity: number;
  transparent: boolean;
  isMetallicSurface: boolean;
  baseHex: string;
  accentHex: string;
  bottomHex: string;
  tileWorldSpan: number;
  normalScale: number;
  emissiveHex: string | null;
  emissiveIntensity: number;
  brushedTopBand: boolean;
}

export function resolvePillarMaterialSpec(params: {
  styleId: PillarStyleId;
  primaryHex: string;
  bottomHex: string;
  colorMode: PillarColorMode;
  quality?: PreviewQuality;
  maxAnisotropy?: number;
  roughnessOffset?: number;
  metalnessOffset?: number;
  textureScale?: number;
  solidFinish?: PillarSolidFinish;
  metalVariant?: PillarMetalVariant;
  marbleVariant?: PillarMarbleVariant;
  graniteVariant?: PillarGraniteVariant;
  brushedTopBand?: boolean;
  boostHighlight?: boolean;
  isThumbnail?: boolean;
}): ResolvedPillarMaterialSpec {
  const {
    styleId,
    primaryHex,
    bottomHex,
    colorMode,
    quality = 'high',
    maxAnisotropy = 4,
    roughnessOffset = 0,
    metalnessOffset = 0,
    textureScale = 1.0,
    solidFinish = DEFAULT_PILLAR_SOLID_FINISH,
    metalVariant = DEFAULT_PILLAR_METAL_VARIANT,
    marbleVariant = DEFAULT_PILLAR_MARBLE_VARIANT,
    graniteVariant = DEFAULT_PILLAR_GRANITE_VARIANT,
    brushedTopBand = DEFAULT_PILLAR_BRUSHED_TOP_BAND,
    boostHighlight = false,
    isThumbnail = false,
  } = params;

  const def: PillarStyleDef = PILLAR_STYLE_MAP[styleId] ?? PILLAR_STYLE_MAP.graniteSpeckle;
  const textureSize: 512 | 1024 = quality === 'low' ? 512 : 1024;
  const anisotropy = Math.min(4, Math.max(1, maxAnisotropy));
  void graniteVariant;

  let baseRoughness = def.roughness;
  let baseMetalness = def.metalness;
  let clearcoat = def.clearcoat;
  let clearcoatRoughness = def.clearcoatRoughness;
  let baseEnvIntensity = def.envMapIntensity;

  if (styleId === 'solidColor') {
    const fin = SOLID_FINISH_OPTIONS.find((f) => f.id === solidFinish) ?? SOLID_FINISH_OPTIONS[1];
    baseRoughness = fin.roughness;
    baseMetalness = fin.metalness;
    clearcoat = fin.clearcoat;
    clearcoatRoughness = fin.clearcoatRoughness;
    baseEnvIntensity = fin.envMapIntensity;
  }

  const clampNum = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  const roughness = clampNum(baseRoughness + clampNum(roughnessOffset, -0.4, 0.4), 0.04, 0.98);
  const metalness = clampNum(baseMetalness + clampNum(metalnessOffset, -0.5, 0.5), 0.0, 1.0);
  const isMetallicSurface =
    styleId === 'brushedSteel' || styleId === 'polishedMetal' || metalness >= 0.35;

  // Prompt constraint: Low preset -> no environment reflections on metals
  let envMapIntensity =
    quality === 'low' && isMetallicSurface
      ? 0
      : isThumbnail && styleId === 'boldTiles'
        ? 0.18
        : baseEnvIntensity;

  const accentCol = new THREE.Color(primaryHex);
  const bottomCol = new THREE.Color(bottomHex);
  let topCol = accentCol.clone();
  let botCol = bottomCol.clone();

  if (styleId === 'graniteSpeckle') {
    // Architectural mineral granite preserving chosen pillar color without cartoon oversaturation
    topCol = accentCol.clone();
    botCol = bottomCol.clone();
  } else if (styleId === 'glossyPlain') {
    topCol = accentCol.clone();
    botCol = bottomCol.clone();
  } else if (styleId === 'brushedSteel') {
    const isPerItem = colorMode === 'perItem';
    topCol = brushedTopBand
      ? new THREE.Color('#dce2ea').lerp(accentCol, isPerItem ? 0.28 : 0.16)
      : new THREE.Color('#ccd5e0').lerp(accentCol, isPerItem ? 0.36 : 0.22);
    botCol = brushedTopBand
      ? new THREE.Color('#d2dae4').lerp(bottomCol, isPerItem ? 0.28 : 0.16)
      : new THREE.Color('#c2ccd8').lerp(bottomCol, isPerItem ? 0.36 : 0.22);
  } else if (styleId === 'moneyStack') {
    // Keep cotton banknote stacks believable ivory/sage paper while preserving subtle per-item identity
    const tint = colorMode === 'perItem' ? 0.27 : 0.1;
    topCol = new THREE.Color('#f7f4ea').lerp(accentCol, tint);
    botCol = new THREE.Color('#f7f4ea').lerp(bottomCol, tint);
  } else if (styleId === 'grayTiles') {
    // Keep architectural grey tiles consistently grey with restrained subtle per-item accent wash
    const tint = colorMode === 'perItem' ? 0.27 : 0.12;
    topCol = new THREE.Color('#dde2e8').lerp(accentCol, tint);
    botCol = new THREE.Color('#dde2e8').lerp(bottomCol, tint);
  } else if (styleId === 'polishedMetal') {
    const mDef =
      METAL_VARIANT_OPTIONS.find((m) => m.id === metalVariant) ?? METAL_VARIANT_OPTIONS[0];
    const tint = colorMode === 'perItem' ? 0.35 : 0.16;
    topCol = new THREE.Color(mDef.hex).lerp(accentCol, tint);
    botCol = new THREE.Color(mDef.hex).lerp(bottomCol, tint);
  } else if (styleId === 'marble') {
    const tint = colorMode === 'perItem' ? 0.32 : 0.14;
    topCol = new THREE.Color('#f8f9fb').lerp(accentCol, tint);
    botCol = new THREE.Color('#f8f9fb').lerp(bottomCol, tint);
  } else if (styleId === 'carbonFibre') {
    const tint = colorMode === 'perItem' ? 0.36 : colorMode === 'singleAccent' ? 0.24 : 0.18;
    topCol = new THREE.Color('#d6dde6').lerp(accentCol, tint);
    botCol = new THREE.Color('#d6dde6').lerp(bottomCol, tint);
  } else if (styleId === 'concrete') {
    const tint = colorMode === 'perItem' ? 0.28 : 0.14;
    topCol = new THREE.Color('#e6eaef').lerp(accentCol, tint);
    botCol = new THREE.Color('#e6eaef').lerp(bottomCol, tint);
  } else if (styleId === 'frostedGlass') {
    const glassBase = new THREE.Color('#8cd1f6');
    topCol =
      colorMode === 'perItem'
        ? glassBase.clone().lerp(accentCol, 0.56)
        : glassBase.clone().lerp(accentCol, 0.42);
    botCol =
      colorMode === 'twoToneGradient'
        ? glassBase.clone().lerp(bottomCol, 0.45)
        : topCol.clone().lerp(new THREE.Color('#3b82c4'), 0.3);
  } else if (styleId === 'neonGrid') {
    const tint = colorMode === 'perItem' ? 0.48 : 0.24;
    topCol = new THREE.Color('#dce3ec').lerp(accentCol, tint);
    botCol = new THREE.Color('#dce3ec').lerp(bottomCol, tint);
  }

  if (boostHighlight && styleId !== 'moneyStack' && styleId !== 'marble') {
    topCol.offsetHSL(0, 0, 0.03);
  }

  const baseSpan =
    styleId === 'graniteSpeckle'
      ? 2.0
      : styleId === 'glossyPlain'
        ? 2.4
        : styleId === 'moneyStack'
          ? 2.2
          : styleId === 'brushedSteel'
            ? 2.2
            : styleId === 'grayTiles'
              ? 1.8
              : styleId === 'solidColor'
                ? 2.4
                : styleId === 'polishedMetal'
                  ? 2.4
                  : styleId === 'marble'
                    ? 3.2
                    : styleId === 'carbonFibre'
                      ? 0.95
                      : styleId === 'concrete'
                        ? 2.6
                        : styleId === 'frostedGlass'
                          ? 2.4
                          : styleId === 'neonGrid'
                            ? 1.8
                            : isThumbnail
                              ? 1.05
                              : 1.6;
  const tileWorldSpan = baseSpan * clampNum(textureScale, 0.4, 2.5);

  const normalScale =
    styleId === 'graniteSpeckle'
      ? 0.38
      : styleId === 'glossyPlain'
        ? 0.06
        : styleId === 'moneyStack'
          ? 0.68
          : styleId === 'carbonFibre'
            ? 0.82
            : styleId === 'grayTiles'
              ? 0.62
              : styleId === 'concrete'
                ? 0.56
                : styleId === 'brushedSteel'
                  ? 0.34
                  : styleId === 'polishedMetal'
                    ? 0.1
                    : styleId === 'solidColor'
                      ? solidFinish === 'gloss'
                        ? 0.04
                        : 0.1
                      : 0.58;

  let emissiveHex: string | null = null;
  let emissiveIntensity = 0;
  if (styleId === 'neonGrid') {
    emissiveHex = `#${accentCol.getHexString()}`;
    emissiveIntensity = 1.45;
  } else if (boostHighlight) {
    emissiveHex = `#${accentCol.getHexString()}`;
    emissiveIntensity = 0.14;
  }

  if (quality === 'low' && isMetallicSurface) {
    envMapIntensity = 0;
  }

  return {
    styleId,
    textureSize,
    anisotropy,
    roughness,
    metalness,
    clearcoat,
    clearcoatRoughness,
    envMapIntensity,
    opacity: def.opacity,
    transparent: def.transparent,
    isMetallicSurface,
    baseHex: `#${topCol.getHexString()}`,
    accentHex: `#${accentCol.getHexString()}`,
    bottomHex: `#${botCol.getHexString()}`,
    tileWorldSpan,
    normalScale,
    emissiveHex,
    emissiveIntensity,
    brushedTopBand: styleId === 'brushedSteel' ? brushedTopBand : false,
  };
}

/**
 * Generates a stylized, strictly fictional generic banknote face (never copies any real currency)
 * for the top face of Money Stack pillars.
 */
function createMoneyStackBanknoteTexture(
  textureSize: number,
  anisotropy: number
): THREE.CanvasTexture {
  const size = textureSize <= 512 ? 512 : 1024;
  const s = size / 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Soft green-linen banknote paper base
  const paperGrad = ctx.createRadialGradient(
    size * 0.5,
    size * 0.5,
    size * 0.08,
    size * 0.5,
    size * 0.5,
    size * 0.72
  );
  paperGrad.addColorStop(0, '#dde7cf');
  paperGrad.addColorStop(0.62, '#c5d6b4');
  paperGrad.addColorStop(1, '#9ab68d');
  ctx.fillStyle = paperGrad;
  ctx.fillRect(0, 0, size, size);

  // Subtle vertical + horizontal paper security fibers
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = i % 3 === 0 ? 'rgba(25, 66, 40, 0.06)' : 'rgba(255, 255, 255, 0.14)';
    ctx.fillRect(
      hash2D(i, 3) * size,
      hash2D(i, 11) * size,
      (6 + hash2D(i, 19) * 14) * s,
      1.5 * s
    );
  }

  // Deep sage-green engraved guilloche outer frame
  const pad = 42 * s;
  const bw = size - pad * 2;
  const bh = size - pad * 2;
  ctx.strokeStyle = '#1f4d32';
  ctx.lineWidth = 26 * s;
  ctx.strokeRect(pad, pad, bw, bh);

  // Intricate sinusoidal guilloche wave trace around border
  ctx.strokeStyle = '#cfe0c0';
  ctx.lineWidth = 3.2 * s;
  ctx.beginPath();
  for (let p = 0; p <= 400; p++) {
    const t = p / 400;
    const wave = Math.sin(t * Math.PI * 56) * 7.5 * s;
    let x = pad;
    let y = pad;
    if (t < 0.25) {
      x = pad + (t / 0.25) * bw;
      y = pad + wave;
    } else if (t < 0.5) {
      x = pad + bw + wave;
      y = pad + ((t - 0.25) / 0.25) * bh;
    } else if (t < 0.75) {
      x = pad + bw - ((t - 0.5) / 0.25) * bw;
      y = pad + bh + wave;
    } else {
      x = pad + wave;
      y = pad + bh - ((t - 0.75) / 0.25) * bh;
    }
    if (p === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // Inner fine engraved frame
  ctx.strokeStyle = '#255c3b';
  ctx.lineWidth = 5 * s;
  ctx.strokeRect(pad + 34 * s, pad + 34 * s, bw - 68 * s, bh - 68 * s);

  // Fine lathe background circles
  ctx.strokeStyle = 'rgba(34, 84, 54, 0.14)';
  ctx.lineWidth = 2 * s;
  for (let r = 130; r <= 380; r += 26) {
    ctx.beginPath();
    ctx.arc(size * 0.5, size * 0.5, r * s, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Fine horizontal engraved lines across inner body
  ctx.fillStyle = 'rgba(32, 76, 48, 0.08)';
  for (let y = pad + 54 * s; y < size - pad - 54 * s; y += 12 * s) {
    ctx.fillRect(pad + 48 * s, y, bw - 96 * s, 2.2 * s);
  }

  // Central ornate oval medallion
  ctx.save();
  ctx.translate(size * 0.5, size * 0.5);
  ctx.fillStyle = '#e7efdb';
  ctx.beginPath();
  ctx.ellipse(0, 0, 178 * s, 232 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1e4a30';
  ctx.lineWidth = 10 * s;
  ctx.stroke();

  ctx.setLineDash([8 * s, 6 * s]);
  ctx.strokeStyle = '#2f6b47';
  ctx.lineWidth = 4 * s;
  ctx.beginPath();
  ctx.ellipse(0, 0, 158 * s, 210 * s, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Neutral geometric bust/column silhouette emblem (purely fictional, non-political, generic)
  ctx.fillStyle = '#255237';
  ctx.beginPath();
  ctx.arc(0, -52 * s, 44 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-78 * s, 118 * s);
  ctx.quadraticCurveTo(-68 * s, 18 * s, 0, 14 * s);
  ctx.quadraticCurveTo(68 * s, 18 * s, 78 * s, 118 * s);
  ctx.closePath();
  ctx.fill();
  // Subtle geometric star crown watermark above emblem
  ctx.fillStyle = '#387551';
  ctx.beginPath();
  for (let k = 0; k < 8; k++) {
    const ang = (k / 8) * Math.PI * 2;
    const rad = (k % 2 === 0 ? 22 : 10) * s;
    const px = Math.cos(ang) * rad;
    const py = -142 * s + Math.sin(ang) * rad;
    if (k === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Top & bottom engraved ribbon banners
  const drawBanner = (cy: number, txt: string) => {
    const w = 440 * s;
    const h = 54 * s;
    ctx.fillStyle = '#1f4d32';
    ctx.beginPath();
    ctx.roundRect(size * 0.5 - w * 0.5, cy - h * 0.5, w, h, 8 * s);
    ctx.fill();
    ctx.strokeStyle = '#d8e6ca';
    ctx.lineWidth = 3 * s;
    ctx.strokeRect(size * 0.5 - w * 0.5 + 6 * s, cy - h * 0.5 + 6 * s, w - 12 * s, h - 12 * s);
    ctx.fillStyle = '#eff5e6';
    ctx.font = `900 ${Math.round(28 * s)}px Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, size * 0.5, cy + 1 * s);
  };
  drawBanner(pad + 96 * s, 'RESERVE NOTE');
  drawBanner(size - pad - 96 * s, 'ONE HUNDRED');

  // Four large crisp corner numerals ("100") with cream halo
  const corners: Array<[number, number]> = [
    [pad + 136 * s, pad + 114 * s],
    [size - pad - 136 * s, pad + 114 * s],
    [pad + 136 * s, size - pad - 114 * s],
    [size - pad - 136 * s, size - pad - 114 * s],
  ];
  ctx.font = `900 ${Math.round(92 * s)}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const [cx, cy] of corners) {
    ctx.strokeStyle = '#eff5e6';
    ctx.lineWidth = 10 * s;
    ctx.strokeText('100', cx, cy);
    ctx.fillStyle = '#183f28';
    ctx.fillText('100', cx, cy);
  }

  // Stylized fictional serial mark
  ctx.fillStyle = '#1d4d32';
  ctx.font = `700 ${Math.round(24 * s)}px monospace`;
  ctx.fillText('NX 00482910 A', size * 0.28, size * 0.5);
  ctx.fillText('NX 00482910 A', size * 0.72, size * 0.5);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.min(4, Math.max(1, anisotropy));
  return tex;
}

function createPillarStyleSurfaceSet(
  styleId: PillarStyleId,
  maxAnisotropy = 4,
  textureSize: 512 | 1024 = 1024,
  options: PillarPoolOptions = {}
): ThemeSurfaceSet {
  const aniso = Math.min(4, Math.max(1, maxAnisotropy));
  if (styleId === 'boldTiles') {
    return createThemePillarTextures('boldTiles', aniso, '#0ea5e9', textureSize);
  }

  const size = textureSize <= 512 ? 512 : 1024;
  const s = size / 1024;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = size;
  cCanvas.height = size;
  const ctx = cCanvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d', { willReadFrequently: true })!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = 512;
  rCanvas.height = 512;
  const rCtx = rCanvas.getContext('2d')!;

  rCtx.fillStyle = '#909090';
  rCtx.fillRect(0, 0, 512, 512);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  let eCanvas: HTMLCanvasElement | null = null;
  let normalStrength = 2.0;

  if (styleId === 'graniteSpeckle') {
    const isCoarse = options.graniteVariant === 'coarse';
    ctx.fillStyle = '#e5e9ee';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#929292';
    rCtx.fillRect(0, 0, 512, 512);

    // Subtle feathered natural mineral tonal variation (no hard circular polka-dots)
    const cloudCount = isCoarse ? 80 : 60;
    for (let i = 0; i < cloudCount; i++) {
      const cx = hash2D(i, 3) * size;
      const cy = hash2D(i, 11) * size;
      const rad = (isCoarse ? 26 + hash2D(i, 17) * 58 : 20 + hash2D(i, 17) * 44) * s;
      const cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
      if (i % 2 === 0) {
        cg.addColorStop(0, 'rgba(255,255,255,0.055)');
        cg.addColorStop(1, 'rgba(255,255,255,0)');
      } else {
        cg.addColorStop(0, 'rgba(28,36,46,0.05)');
        cg.addColorStop(1, 'rgba(28,36,46,0)');
      }
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();

      const rRad = (rad / size) * 512;
      const rg = rCtx.createRadialGradient((cx / size) * 512, (cy / size) * 512, 0, (cx / size) * 512, (cy / size) * 512, rRad);
      rg.addColorStop(0, i % 2 === 0 ? 'rgba(132,132,132,0.14)' : 'rgba(164,164,164,0.14)');
      rg.addColorStop(1, 'rgba(146,146,146,0)');
      rCtx.fillStyle = rg;
      rCtx.beginPath();
      rCtx.arc((cx / size) * 512, (cy / size) * 512, rRad, 0, Math.PI * 2);
      rCtx.fill();
    }

    // Fine interlocking natural stone micro-grain (batched per mineral class to avoid 22,000 state changes)
    const count = isCoarse ? 6800 : 11000;
    const colorStyles = [
      'rgba(34, 41, 50, 0.19)', // subtle dark biotite mica
      'rgba(255, 253, 248, 0.20)', // fine quartz crystal
      'rgba(128, 136, 146, 0.14)', // feldspar mid-grain
      'rgba(216, 222, 228, 0.12)',
    ];
    const bumpStyles = ['#6c6c6c', '#9a9a9a', '#787878', '#8c8c8c'];
    const buckets: number[][] = [[], [], [], []];
    for (let i = 0; i < count; i++) {
      const px = hash2D(i * 1.13, 29) * size;
      const py = hash2D(i * 1.71, 41) * size;
      const gw = (isCoarse ? 1.6 + hash2D(i, 53) * 3.8 : 0.9 + hash2D(i, 53) * 1.9) * s;
      const gh = gw * (0.72 + hash2D(i, 67) * 0.56);
      const kind = i % 6;
      const bucket = kind === 0 ? 0 : kind === 1 ? 1 : kind === 2 || kind === 3 ? 2 : 3;
      buckets[bucket].push(px, py, gw, gh);
    }
    for (let bk = 0; bk < 4; bk++) {
      const arr = buckets[bk];
      ctx.fillStyle = colorStyles[bk];
      ctx.beginPath();
      for (let j = 0; j < arr.length; j += 4) {
        ctx.rect(arr[j], arr[j + 1], arr[j + 2], arr[j + 3]);
      }
      ctx.fill();

      bCtx.fillStyle = bumpStyles[bk];
      bCtx.beginPath();
      for (let j = 0; j < arr.length; j += 4) {
        bCtx.rect(arr[j], arr[j + 1], arr[j + 2], arr[j + 3]);
      }
      bCtx.fill();
    }
    normalStrength = isCoarse ? 1.35 : 0.85;
  } else if (styleId === 'glossyPlain') {
    // Ultra-clean glossy base with soft vertical sheen variation
    const g = ctx.createLinearGradient(0, 0, 0, size);
    g.addColorStop(0, '#fcfdfe');
    g.addColorStop(0.55, '#f4f6f9');
    g.addColorStop(1, '#e6ebf1');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#d8d8d8';
    rCtx.fillRect(0, 0, 512, 512);
    normalStrength = 0.2;
  } else if (styleId === 'brushedSteel') {
    // Fine directional satin brushed metal with seamless edge wrapping & realistic sheen
    const g = ctx.createLinearGradient(0, 0, 0, size);
    g.addColorStop(0, '#d2d9e1');
    g.addColorStop(0.32, '#c5cdd7');
    g.addColorStop(0.68, '#cfd6de');
    g.addColorStop(1, '#c2cad4');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#5c5c5c'; // controlled satin roughness baseline
    rCtx.fillRect(0, 0, 512, 512);

    // Dense fine directional horizontal brushed grain streaks with seamless wrapping
    for (let i = 0; i < 2600; i++) {
      const y = hash2D(i, 3) * size;
      const x = hash2D(i, 7) * size;
      const len = (140 + hash2D(i, 11) * 520) * s;
      const thick = (0.55 + hash2D(i, 13) * 0.95) * s;
      const light = i % 2 === 0;
      const alpha = 0.045 + hash2D(i, 19) * 0.045;
      ctx.fillStyle = light ? `rgba(255,255,255,${alpha.toFixed(3)})` : `rgba(28,36,48,${(alpha * 0.9).toFixed(3)})`;
      ctx.fillRect(x, y, len, thick);
      if (x + len > size) {
        ctx.fillRect(0, y, x + len - size, thick);
      }

      bCtx.fillStyle = light ? '#909090' : '#707070';
      bCtx.fillRect(x, y, len, thick);
      if (x + len > size) {
        bCtx.fillRect(0, y, x + len - size, thick);
      }

      rCtx.fillStyle = light ? '#525252' : '#656565';
      const rx = (x / size) * 512;
      const rw = (len / size) * 512;
      const ry = (y / size) * 512;
      const rh = Math.max(0.75, (thick / size) * 512);
      rCtx.fillRect(rx, ry, rw, rh);
      if (rx + rw > 512) {
        rCtx.fillRect(0, ry, rx + rw - 512, rh);
      }
    }
    // Restrained machined plate horizontal seam line
    ctx.fillStyle = 'rgba(22, 30, 42, 0.11)';
    ctx.fillRect(0, size * 0.5 - 1 * s, size, 2 * s);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.fillRect(0, size * 0.5 + 1 * s, size, 1 * s);
    bCtx.fillStyle = '#505050';
    bCtx.fillRect(0, size * 0.5 - 1.5 * s, size, 3 * s);
    normalStrength = 1.25;
  } else if (styleId === 'moneyStack') {
    // Realistic stacked cotton-paper banknote edges with restrained cream/sage strata & clean micro depth
    ctx.fillStyle = '#d5d8ca';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#787878';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#c8c8c8'; // believable matte paper roughness
    rCtx.fillRect(0, 0, 512, 512);

    const sheetRows = 96;
    const rowH = size / sheetRows;
    for (let r = 0; r < sheetRows; r++) {
      const y = r * rowH;
      const seed = hash2D(r + 1, 7);
      const tone = Math.round((seed - 0.5) * 10);
      const sageEdge = r % 8 === 0;
      const rr = (sageEdge ? 202 : 224) + tone;
      const gg = (sageEdge ? 212 : 224) + tone;
      const bb = (sageEdge ? 192 : 208) + tone;
      ctx.fillStyle = `rgb(${rr}, ${gg}, ${bb})`;
      ctx.fillRect(0, y, size, rowH * 0.74);

      // Restrained bill shadow crevice (stronger every 16 sheets to read like stacked packs)
      ctx.fillStyle = r % 16 === 0 ? 'rgba(38, 52, 42, 0.36)' : 'rgba(66, 74, 62, 0.20)';
      ctx.fillRect(0, y + rowH * 0.74, size, Math.max(1, rowH * 0.26));

      // Subtle paper fiber / ink edge variations
      for (let k = 0; k < 5; k++) {
        const nx = hash2D(r * 13 + k, 17) * size;
        const nw = (22 + hash2D(r + k, 23) * 58) * s;
        ctx.fillStyle = k % 2 === 0 ? 'rgba(46, 68, 50, 0.08)' : 'rgba(255, 253, 245, 0.14)';
        ctx.fillRect(nx, y, nw, rowH * 0.72);
      }

      bCtx.fillStyle = r % 16 === 0 ? '#444444' : '#c4c4c4';
      bCtx.fillRect(0, y, size, rowH * 0.74);
      bCtx.fillStyle = '#5c5c5c';
      bCtx.fillRect(0, y + rowH * 0.74, size, Math.max(1, rowH * 0.26));
    }
    normalStrength = 2.05;
  } else if (styleId === 'grayTiles') {
    // Consistent architectural porcelain-grey tiles with believable grout & subtle imperfections
    ctx.fillStyle = '#4f565f'; // Natural recessed cement grout
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#2c2c2c';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#dcdcdc'; // Matte grout seams
    rCtx.fillRect(0, 0, 512, 512);

    const gridN = 4;
    const cell = size / gridN;
    const grout = Math.max(2, Math.round(5 * s));
    for (let r = 0; r < gridN; r++) {
      for (let c = 0; c < gridN; c++) {
        const x = c * cell + grout * 0.5;
        const y = r * cell + grout * 0.5;
        const tw = cell - grout;
        const th = cell - grout;

        // Tight realistic batch variation across architectural tiles (±7 luminance)
        const delta = Math.round((hash2D(c + 5, r + 13) - 0.5) * 14);
        const hi = Math.min(220, 168 + delta);
        const lo = Math.max(115, 154 + delta);
        const tg = ctx.createLinearGradient(x, y, x + tw, y + th);
        tg.addColorStop(0, `rgb(${hi}, ${hi + 2}, ${hi + 4})`);
        tg.addColorStop(1, `rgb(${lo}, ${lo + 2}, ${lo + 5})`);
        ctx.fillStyle = tg;
        ctx.fillRect(x, y, tw, th);

        // Subtle ceramic micro-imperfections inside each tile
        for (let k = 0; k < 28; k++) {
          const sx = x + hash2D(r * 31 + c * 17 + k, 7) * tw;
          const sy = y + hash2D(r * 19 + c * 29 + k, 13) * th;
          const sr = (1.5 + hash2D(k, c + r) * 3.5) * s;
          ctx.fillStyle = k % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(30,36,44,0.04)';
          ctx.fillRect(sx, sy, sr, sr);
        }

        // Restrained chamfer catch along top/left and hairline shadow on bottom/right
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.fillRect(x, y, tw, 1.5 * s);
        ctx.fillRect(x, y, 1.5 * s, th);
        ctx.fillStyle = 'rgba(20,26,34,0.10)';
        ctx.fillRect(x, y + th - 1.5 * s, tw, 1.5 * s);
        ctx.fillRect(x + tw - 1.5 * s, y, 1.5 * s, th);

        bCtx.fillStyle = '#c8c8c8';
        bCtx.fillRect(x, y, tw, th);
        bCtx.fillStyle = '#dfdfdf';
        bCtx.fillRect(x + 3 * s, y + 3 * s, tw - 6 * s, th - 6 * s);

        const roughTone = Math.round(168 + (hash2D(c + 23, r + 41) - 0.5) * 18);
        rCtx.fillStyle = `rgb(${roughTone},${roughTone},${roughTone})`;
        rCtx.fillRect((x / size) * 512, (y / size) * 512, (tw / size) * 512, (th / size) * 512);
      }
    }
    normalStrength = 1.75;
  } else if (styleId === 'solidColor') {
    // Clean, rich manufactured pigment surface with ultra-fine matte/satin micro-texture
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#f8f8f8';
    rCtx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 3200; i++) {
      const px = hash2D(i * 1.17, 1) * size;
      const py = hash2D(i * 1.43, 2) * size;
      const sz = (1.0 + hash2D(i, 3) * 1.8) * s;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.012)' : 'rgba(0,0,0,0.012)';
      ctx.fillRect(px, py, sz, sz);
      bCtx.fillStyle = i % 2 === 0 ? '#868686' : '#7a7a7a';
      bCtx.fillRect(px, py, sz, sz);
    }
    normalStrength = 0.25;
  } else if (styleId === 'polishedMetal') {
    // Mirror-grade smooth metal with faint precision anisotropy
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#202020';
    rCtx.fillRect(0, 0, 512, 512);

    for (let i = 0; i < 240; i++) {
      const y = hash2D(i, 5) * size;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(15,23,42,0.03)';
      ctx.fillRect(0, y, size, 2 * s);
    }
    normalStrength = 0.5;
  } else if (styleId === 'marble') {
    const isBlack = options.marbleVariant === 'black';
    ctx.fillStyle = isBlack ? '#13161f' : '#f1f3f7';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#dcdcdc';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = isBlack ? '#343434' : '#3a3a3a';
    rCtx.fillRect(0, 0, 512, 512);

    // Soft cloudy mineral depth blobs
    for (let i = 0; i < 90; i++) {
      const cx = hash2D(i, 3) * size;
      const cy = hash2D(i, 7) * size;
      const rad = (70 + hash2D(i, 11) * 160) * s;
      const cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
      if (isBlack) {
        cg.addColorStop(0, i % 3 === 0 ? 'rgba(42, 46, 58, 0.25)' : 'rgba(10, 12, 18, 0.28)');
        cg.addColorStop(1, 'rgba(19, 22, 31, 0)');
      } else {
        cg.addColorStop(0, i % 2 === 0 ? 'rgba(195, 204, 218, 0.22)' : 'rgba(255, 255, 255, 0.24)');
        cg.addColorStop(1, 'rgba(241, 243, 247, 0)');
      }
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    // Organic fractal marble veins (wrap seamlessly across edges by drawing periodic offsets)
    const veinCount = 16;
    for (let v = 0; v < veinCount; v++) {
      const startY = (v / veinCount) * size;
      const slope = (hash2D(v, 19) - 0.5) * 0.85;
      const isPrimary = v % 3 === 0;
      const pts: Array<[number, number]> = [];
      for (let step = 0; step <= 48; step++) {
        const t = step / 48;
        const x = t * size;
        const warp =
          Math.sin(t * Math.PI * 4 + v * 1.9) * 34 * s +
          Math.sin(t * Math.PI * 10 + v * 3.7) * 14 * s +
          Math.cos(t * Math.PI * 22 + v * 5.3) * 5 * s;
        const y = startY + t * slope * size + warp;
        pts.push([x, y]);
      }

      for (const offsetY of [-size, 0, size]) {
        ctx.beginPath();
        pts.forEach(([x, y], idx) => {
          if (idx === 0) ctx.moveTo(x, y + offsetY);
          else ctx.lineTo(x, y + offsetY);
        });
        if (isBlack) {
          ctx.strokeStyle = isPrimary ? 'rgba(226, 178, 62, 0.88)' : 'rgba(182, 138, 44, 0.52)';
        } else {
          ctx.strokeStyle = isPrimary ? 'rgba(98, 108, 124, 0.62)' : 'rgba(148, 158, 174, 0.42)';
        }
        ctx.lineWidth = (isPrimary ? 5.5 : 2.4) * s;
        ctx.stroke();

        // Crisp inner hairline vein + normal micro fissure
        ctx.strokeStyle = isBlack ? 'rgba(253, 230, 138, 0.82)' : 'rgba(72, 82, 98, 0.48)';
        ctx.lineWidth = (isPrimary ? 1.8 : 0.9) * s;
        ctx.stroke();

        bCtx.beginPath();
        pts.forEach(([x, y], idx) => {
          if (idx === 0) bCtx.moveTo(x, y + offsetY);
          else bCtx.lineTo(x, y + offsetY);
        });
        bCtx.strokeStyle = '#9e9e9e';
        bCtx.lineWidth = 3 * s;
        bCtx.stroke();
      }
    }
    normalStrength = 1.4;
  } else if (styleId === 'carbonFibre') {
    // Diagonal 2x2 twill carbon weave
    ctx.fillStyle = '#151922';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#505050';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#4a4a4a';
    rCtx.fillRect(0, 0, 512, 512);

    const cells = 16; // 16x16 woven cells per tile
    const step = size / cells;
    for (let r = 0; r < cells; r++) {
      for (let c = 0; c < cells; c++) {
        // 2x2 twill pattern: diagonal phase (r + c) % 4 < 2 => horizontal warp, else vertical weft
        const isWarp = (r + c) % 4 < 2;
        const x = c * step + 1.5 * s;
        const y = r * step + 1.5 * s;
        const w = step - 3 * s;
        const h = step - 3 * s;

        const g = isWarp
          ? ctx.createLinearGradient(x, y, x, y + h)
          : ctx.createLinearGradient(x, y, x + w, y);
        g.addColorStop(0, '#1e2430');
        g.addColorStop(0.5, isWarp ? '#3c4659' : '#303949');
        g.addColorStop(1, '#161b24');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 4 * s);
        ctx.fill();

        // Micro filament highlight lines inside each tow bundle
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        if (isWarp) {
          ctx.fillRect(x + 2 * s, y + h * 0.35, w - 4 * s, 2.5 * s);
        } else {
          ctx.fillRect(x + w * 0.35, y + 2 * s, 2.5 * s, h - 4 * s);
        }

        bCtx.fillStyle = isWarp ? '#e2e2e2' : '#bcbcbc';
        bCtx.beginPath();
        bCtx.roundRect(x, y, w, h, 4 * s);
        bCtx.fill();

        rCtx.fillStyle = isWarp ? '#343434' : '#585858';
        rCtx.fillRect((x / size) * 512, (y / size) * 512, (w / size) * 512, (h / size) * 512);
      }
    }
    normalStrength = 2.8;
  } else if (styleId === 'concrete') {
    // Clean, fine-grain, slightly rough architectural poured concrete
    ctx.fillStyle = '#b4bcc6';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#888888';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#e4e4e4';
    rCtx.fillRect(0, 0, 512, 512);

    // Subtle aggregate mottling clouds
    for (let i = 0; i < 650; i++) {
      const px = hash2D(i, 7) * size;
      const py = hash2D(i, 13) * size;
      const rad = (4 + hash2D(i, 19) * 20) * s;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(65,75,88,0.06)' : 'rgba(255,255,255,0.07)';
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    // Fine sand mineral stipple & micro-pores
    for (let i = 0; i < 2200; i++) {
      const px = hash2D(i, 29) * size;
      const py = hash2D(i, 37) * size;
      const rad = (0.9 + hash2D(i, 41) * 2.2) * s;
      const dark = i % 3 === 0;
      ctx.fillStyle = dark ? 'rgba(42,49,58,0.20)' : 'rgba(245,248,252,0.16)';
      ctx.fillRect(px, py, rad * 1.4, rad * 1.4);
      bCtx.fillStyle = dark ? '#585858' : '#b8b8b8';
      bCtx.fillRect(px, py, rad * 1.4, rad * 1.4);
    }
    // Faint architectural panel seam
    ctx.strokeStyle = 'rgba(72, 82, 94, 0.28)';
    ctx.lineWidth = 3 * s;
    ctx.strokeRect(1.5 * s, 1.5 * s, size - 3 * s, size * 0.5 - 3 * s);
    ctx.strokeRect(1.5 * s, size * 0.5 + 1.5 * s, size - 3 * s, size * 0.5 - 3 * s);
    bCtx.strokeStyle = '#3c3c3c';
    bCtx.lineWidth = 4 * s;
    bCtx.strokeRect(2 * s, 2 * s, size - 4 * s, size * 0.5 - 4 * s);
    normalStrength = 1.9;
  } else if (styleId === 'frostedGlass') {
    // Blue-tinted frosted micro-etch grain for cheap translucent glass (Fresnel rim + gradient in shader)
    const g = ctx.createLinearGradient(0, 0, size, size);
    g.addColorStop(0, '#eef8ff');
    g.addColorStop(0.5, '#d6eefc');
    g.addColorStop(1, '#bfe3f9');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);

    bCtx.fillStyle = '#848484';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#484848';
    rCtx.fillRect(0, 0, 512, 512);

    // Fine frosted silica micro-grain
    for (let i = 0; i < 2000; i++) {
      const px = hash2D(i, 5) * size;
      const py = hash2D(i, 17) * size;
      const sz = (1.5 + hash2D(i, 29) * 3.5) * s;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(59,130,200,0.08)';
      ctx.fillRect(px, py, sz, sz);
      bCtx.fillStyle = i % 2 === 0 ? '#a8a8a8' : '#646464';
      bCtx.fillRect(px, py, sz, sz);
    }
    normalStrength = 0.85;
  } else {
    // neonGrid: dark obsidian tech body with crisp glowing grid lines (tinted by pillar accent colour)
    ctx.fillStyle = '#0c1220';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#909090';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#686868';
    rCtx.fillRect(0, 0, 512, 512);

    eCanvas = document.createElement('canvas');
    eCanvas.width = 512;
    eCanvas.height = 512;
    const eCtx = eCanvas.getContext('2d')!;
    eCtx.fillStyle = '#000000';
    eCtx.fillRect(0, 0, 512, 512);

    const gridN = 4;
    const step = size / gridN;
    for (let r = 0; r < gridN; r++) {
      for (let c = 0; c < gridN; c++) {
        const px = c * step;
        const py = r * step;
        ctx.fillStyle = '#11192b';
        ctx.fillRect(px + 6 * s, py + 6 * s, step - 12 * s, step - 12 * s);
        bCtx.fillStyle = '#cfcfcf';
        bCtx.fillRect(px + 6 * s, py + 6 * s, step - 12 * s, step - 12 * s);
      }
    }

    // Crisp major + subtle minor emissive grid lines
    eCtx.strokeStyle = '#ffffff';
    eCtx.lineWidth = 6;
    ctx.strokeStyle = '#9fb4d0';
    ctx.lineWidth = 6 * s;
    for (let i = 0; i <= gridN; i++) {
      const p = i * step;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, size);
      ctx.moveTo(0, p);
      ctx.lineTo(size, p);
      ctx.stroke();

      const ep = (i / gridN) * 512;
      eCtx.beginPath();
      eCtx.moveTo(ep, 0);
      eCtx.lineTo(ep, 512);
      eCtx.moveTo(0, ep);
      eCtx.lineTo(512, ep);
      eCtx.stroke();
    }

    // Faint sub-grid lines
    eCtx.strokeStyle = '#585858';
    eCtx.lineWidth = 2;
    for (let i = 0; i < gridN * 2; i++) {
      if (i % 2 === 0) continue;
      const ep = (i / (gridN * 2)) * 512;
      eCtx.beginPath();
      eCtx.moveTo(ep, 0);
      eCtx.lineTo(ep, 512);
      eCtx.moveTo(0, ep);
      eCtx.lineTo(512, ep);
      eCtx.stroke();
    }
    normalStrength = 2.0;
  }

  const map = new THREE.CanvasTexture(cCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.generateMipmaps = true;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.magFilter = THREE.LinearFilter;
  map.anisotropy = aniso;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.generateMipmaps = true;
  bumpMap.minFilter = THREE.LinearMipmapLinearFilter;
  bumpMap.magFilter = THREE.LinearFilter;
  bumpMap.anisotropy = aniso;

  const normalMap = createNormalMapFromHeightCanvas(bCanvas, normalStrength, 1, aniso);

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.generateMipmaps = true;
  roughnessMap.minFilter = THREE.LinearMipmapLinearFilter;
  roughnessMap.magFilter = THREE.LinearFilter;
  roughnessMap.anisotropy = aniso;

  let emissiveMap: THREE.CanvasTexture | undefined;
  if (eCanvas) {
    emissiveMap = new THREE.CanvasTexture(eCanvas);
    emissiveMap.wrapS = THREE.RepeatWrapping;
    emissiveMap.wrapT = THREE.RepeatWrapping;
    emissiveMap.colorSpace = THREE.SRGBColorSpace;
    emissiveMap.generateMipmaps = true;
    emissiveMap.minFilter = THREE.LinearMipmapLinearFilter;
    emissiveMap.magFilter = THREE.LinearFilter;
    emissiveMap.anisotropy = aniso;
  }

  return { map, bumpMap, normalMap, roughnessMap, emissiveMap };
}

function createSharedMicroDetailTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;

  // R: fine granite speckle noise (albedo ±6% & bump 0.15)
  // G: soft blotchy roughness variation (±0.12)
  // B: medium mineral cluster variation
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const nx = x / size;
      const ny = y / size;
      const speckle = hash2D(x * 1.13 + 3.7, y * 1.71 + 9.2);
      const med =
        (Math.sin(nx * Math.PI * 10 + Math.cos(ny * Math.PI * 8) * 1.7) * 0.5 + 0.5) * 0.5 +
        hash2D(Math.floor(x / 8) * 2.1, Math.floor(y / 8) * 3.3) * 0.5;
      const blotch =
        (Math.sin(nx * Math.PI * 4 + 0.7) * Math.cos(ny * Math.PI * 4 - 0.5) * 0.5 + 0.5) * 0.45 +
        (Math.sin((nx + ny) * Math.PI * 6 - 1.1) * 0.5 + 0.5) * 0.35 +
        hash2D(Math.floor(x / 16) * 5.3, Math.floor(y / 16) * 7.1) * 0.2;

      d[idx] = Math.round(speckle * 255);
      d[idx + 1] = Math.round(blotch * 255);
      d[idx + 2] = Math.round(med * 255);
      d[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.min(4, Math.max(1, anisotropy));
  return tex;
}

export interface PillarBaseTexturePool {
  surfaceSet: ThemeSurfaceSet;
  topCapTex: THREE.CanvasTexture;
  microDetailTex: THREE.CanvasTexture;
  textureSize: 512 | 1024;
  anisotropy: number;
  dispose: () => void;
}

export function createPillarStyleBasePool(
  styleId: PillarStyleId,
  maxAnisotropy = 4,
  quality: PreviewQuality = 'high',
  options: PillarPoolOptions = {}
): PillarBaseTexturePool {
  const textureSize: 512 | 1024 = quality === 'low' ? 512 : 1024;
  const anisotropy = Math.min(4, Math.max(1, maxAnisotropy));
  const surfaceSet = createPillarStyleSurfaceSet(styleId, anisotropy, textureSize, options);
  const microDetailTex = createSharedMicroDetailTexture(anisotropy);

  let topCapTex: THREE.CanvasTexture;
  if (styleId === 'moneyStack') {
    topCapTex = createMoneyStackBanknoteTexture(textureSize, anisotropy);
  } else if (styleId === 'boldTiles') {
    topCapTex = createBoldTilesTopCapTexture(anisotropy, textureSize);
  } else {
    // Share the crisp material surface pattern on top caps cleanly (no stretched separate clone)
    const cloneCanvas = document.createElement('canvas');
    const src = surfaceSet.map.image as HTMLCanvasElement;
    cloneCanvas.width = src.width;
    cloneCanvas.height = src.height;
    cloneCanvas.getContext('2d')!.drawImage(src, 0, 0);
    topCapTex = new THREE.CanvasTexture(cloneCanvas);
    topCapTex.wrapS = THREE.RepeatWrapping;
    topCapTex.wrapT = THREE.RepeatWrapping;
    topCapTex.colorSpace = THREE.SRGBColorSpace;
    topCapTex.generateMipmaps = true;
    topCapTex.minFilter = THREE.LinearMipmapLinearFilter;
    topCapTex.magFilter = THREE.LinearFilter;
    topCapTex.anisotropy = anisotropy;
  }

  return {
    surfaceSet,
    topCapTex,
    microDetailTex,
    textureSize,
    anisotropy,
    dispose: () => {
      surfaceSet.map.dispose();
      surfaceSet.bumpMap.dispose();
      surfaceSet.normalMap.dispose();
      surfaceSet.roughnessMap.dispose();
      surfaceSet.emissiveMap?.dispose();
      topCapTex.dispose();
      microDetailTex.dispose();
    },
  };
}

interface PillarFaceUniforms {
  uFaceRepeat: { value: THREE.Vector2 };
  uCurHeight: { value: number };
  uSideShadeMul: { value: number };
}

/**
 * Configures world-scale UV scaling (on shared GPU textures with zero texture cloning),
 * optional brushedSteel coloured top collar, moneyStack world-centered belly strap,
 * frostedGlass cheap Fresnel rim + edge frosting, and optional two-tone gradient.
 */
function configureWorldScalePillarMaterial(params: {
  mat: THREE.MeshPhysicalMaterial;
  styleId: PillarStyleId;
  isRoof: boolean;
  isTwoTone: boolean;
  bottomColor: THREE.Color;
  topColor: THREE.Color;
  accentColor: THREE.Color;
  sideScale: number;
  brushedTopBand: boolean;
  microDetailTex: THREE.CanvasTexture;
  microStrength: number; // 0..1 (0 in low preset)
  microSeed: PillarMicroVariation;
  worldSpaceUv?: boolean;
}): PillarFaceUniforms {
  const {
    mat,
    styleId,
    isRoof,
    isTwoTone,
    bottomColor,
    topColor,
    accentColor,
    sideScale,
    brushedTopBand,
    microDetailTex,
    microStrength,
    microSeed,
    worldSpaceUv = false,
  } = params;

  const uFaceRepeat = { value: new THREE.Vector2(1, 1) };
  const uCurHeight = { value: 10.0 };
  const uSideShadeMul = { value: 1.0 };
  const uUseWorldUv = { value: worldSpaceUv && !isRoof ? 1.0 : 0.0 };

  const hasTopBand = styleId === 'brushedSteel' && brushedTopBand && !isRoof;
  const hasMoneyStrap = styleId === 'moneyStack' && !isRoof;
  const isFrosted = styleId === 'frostedGlass';
  const isGlossyPlain = styleId === 'glossyPlain' && !isRoof;
  const cosA = Math.cos(microSeed.uvAngle);
  const sinA = Math.sin(microSeed.uvAngle);

  mat.userData.pillarUniforms = { uFaceRepeat, uCurHeight, uSideShadeMul, uUseWorldUv };
  mat.customProgramCacheKey = () =>
    `pillar_v4_${styleId}_${isRoof ? 'roof' : 'side'}_${isTwoTone ? '2t' : '1c'}_${
      hasTopBand ? 'tb' : 'nb'
    }_${worldSpaceUv && !isRoof ? 'wuv' : 'nuv'}`;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uFaceRepeat = uFaceRepeat;
    shader.uniforms.uCurHeight = uCurHeight;
    shader.uniforms.uSideShadeMul = uSideShadeMul;
    shader.uniforms.uUseWorldUv = uUseWorldUv;
    shader.uniforms.uGradBottom = { value: bottomColor.clone().multiplyScalar(sideScale) };
    shader.uniforms.uGradTop = { value: topColor.clone().multiplyScalar(sideScale) };
    shader.uniforms.uAccentCol = { value: accentColor.clone() };
    shader.uniforms.uSideMul = { value: sideScale };
    shader.uniforms.uMicroTex = { value: microDetailTex };
    shader.uniforms.uMicroStrength = { value: microStrength };
    shader.uniforms.uMicroOffset = { value: new THREE.Vector2(microSeed.uvOffset[0], microSeed.uvOffset[1]) };
    shader.uniforms.uMicroRot = { value: new THREE.Vector2(cosA, sinA) };
    shader.uniforms.uApplyAO = { value: isRoof ? 0.0 : 1.0 };

    shader.vertexShader =
      'uniform vec2 uFaceRepeat;\nuniform float uCurHeight;\nuniform float uUseWorldUv;\nvarying float vLocalY;\nvarying vec2 vBaseUv;\nvarying vec2 vMicroUv;\nvarying vec3 vGlassNormal;\nvarying vec3 vGlassViewPos;\n' +
      shader.vertexShader;

    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vLocalY = uUseWorldUv > 0.5 ? (position.y / max(0.001, uCurHeight) - 0.5) : position.y;
      vBaseUv = uUseWorldUv > 0.5 ? vec2(uv.x, clamp(position.y / max(0.001, uCurHeight), 0.0, 1.0)) : uv;
      vMicroUv = uv * uFaceRepeat * 3.1;
      vGlassNormal = normalize(normalMatrix * normal);
      vGlassViewPos = (modelViewMatrix * vec4(transformed, 1.0)).xyz;`
    );

    shader.vertexShader = shader.vertexShader.replace(
      '#include <uv_vertex>',
      `#include <uv_vertex>
      #ifdef USE_MAP
        vMapUv *= uFaceRepeat;
      #endif
      #ifdef USE_NORMALMAP
        vNormalMapUv *= uFaceRepeat;
      #endif
      #ifdef USE_ROUGHNESSMAP
        vRoughnessMapUv *= uFaceRepeat;
      #endif
      #ifdef USE_EMISSIVEMAP
        vEmissiveMapUv *= uFaceRepeat;
      #endif
      #ifdef USE_BUMPMAP
        vBumpMapUv *= uFaceRepeat;
      #endif`
    );

    shader.fragmentShader =
      'uniform float uCurHeight;\nuniform float uSideShadeMul;\nuniform vec3 uGradBottom;\nuniform vec3 uGradTop;\nuniform vec3 uAccentCol;\nuniform float uSideMul;\nuniform sampler2D uMicroTex;\nuniform float uMicroStrength;\nuniform vec2 uMicroOffset;\nuniform vec2 uMicroRot;\nuniform float uApplyAO;\nvarying float vLocalY;\nvarying vec2 vBaseUv;\nvarying vec2 vMicroUv;\nvarying vec3 vGlassNormal;\nvarying vec3 vGlassViewPos;\n' +
      shader.fragmentShader;

    let colorInjection = `
      vec2 mUv = vec2(
        vMicroUv.x * uMicroRot.x - vMicroUv.y * uMicroRot.y,
        vMicroUv.x * uMicroRot.y + vMicroUv.y * uMicroRot.x
      ) + uMicroOffset;
      vec3 mSample = texture2D(uMicroTex, mUv).rgb;
      if (uMicroStrength > 0.001) {
        // Restrained fine micro-grain albedo variation (±2.5%) + gentle micro bump shading (0.06)
        float lumVar = (mSample.r * 0.65 + mSample.b * 0.35 - 0.5) * 0.05 * uMicroStrength;
        float bumpGrad = (texture2D(uMicroTex, mUv + vec2(0.015, 0.0)).r - mSample.r) * 0.06 * uMicroStrength;
        diffuseColor.rgb *= (1.0 + lumVar + bumpGrad);
      }
      if (uApplyAO > 0.5 && uMicroStrength > 0.001) {
        // Soft bottom 8% ambient occlusion gradient + corner AO
        float bottomAo = mix(0.76, 1.0, smoothstep(0.0, 0.08, vLocalY + 0.5));
        float edgeDistX = min(vBaseUv.x, 1.0 - vBaseUv.x);
        float cornerAo = mix(0.90, 1.0, smoothstep(0.0, 0.065, edgeDistX));
        diffuseColor.rgb *= mix(1.0, bottomAo * cornerAo, min(1.0, 0.55 + uMicroStrength * 0.45));
      }
    `;
    if (isGlossyPlain) {
      colorInjection += `
      float gpT = smoothstep(-0.5, 0.5, vLocalY);
      diffuseColor.rgb *= mix(0.88, 1.08, gpT);
      `;
    }
    if (isTwoTone) {
      colorInjection += `
      float gradT = clamp(vLocalY + 0.5, 0.0, 1.0);
      vec3 twoToneCol = mix(uGradBottom, uGradTop, smoothstep(0.05, 0.95, gradT)) * uSideShadeMul;
      diffuseColor.rgb *= twoToneCol;
      `;
    }
    if (hasTopBand) {
      colorInjection += `
      float distFromTopW = (0.5 - vLocalY) * max(0.5, uCurHeight);
      float bandH = min(0.62, max(0.22, uCurHeight * 0.14));
      float seamLine = smoothstep(bandH - 0.04, bandH, distFromTopW) * (1.0 - smoothstep(bandH, bandH + 0.05, distFromTopW));
      float inBand = 1.0 - smoothstep(bandH - 0.025, bandH + 0.025, distFromTopW);
      vec3 bandCol = uAccentCol * uSideMul * uSideShadeMul;
      diffuseColor.rgb = mix(diffuseColor.rgb, bandCol, inBand * 0.88);
      diffuseColor.rgb *= (1.0 - seamLine * 0.52);
      `;
    }
    if (hasMoneyStrap) {
      colorInjection += `
      float midDistW = abs(vLocalY) * max(0.5, uCurHeight);
      float strapHalf = clamp(uCurHeight * 0.085, 0.16, 0.44);
      float strapMask = 1.0 - smoothstep(strapHalf - 0.02, strapHalf + 0.02, midDistW);
      float edgeDist = abs(midDistW - strapHalf * 0.72);
      float stripeMask = (1.0 - smoothstep(0.015, 0.035, edgeDist)) * strapMask;
      vec3 creamStrap = vec3(0.95, 0.91, 0.79) * uSideMul * uSideShadeMul;
      vec3 accentStripe = mix(vec3(0.82, 0.62, 0.14), uAccentCol, 0.45) * uSideMul * uSideShadeMul;
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(creamStrap, accentStripe, stripeMask * 0.82), strapMask * 0.94);
      `;
    }
    if (isFrosted) {
      colorInjection += `
      float edgeX = min(vBaseUv.x, 1.0 - vBaseUv.x);
      float edgeY = min(vBaseUv.y, 1.0 - vBaseUv.y);
      float borderFrost = 1.0 - smoothstep(0.0, 0.14, min(edgeX, edgeY));
      float vertGrad = smoothstep(-0.5, 0.5, vLocalY);
      vec3 gradFrost = mix(uGradBottom, uGradTop, vertGrad);
      diffuseColor.rgb = mix(diffuseColor.rgb * gradFrost, vec3(0.86, 0.95, 1.0), borderFrost * 0.34);
      `;
    }

    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>\n${colorInjection}`
    );

    // Subtle roughness breakup (±0.055 around base value)
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      `#include <roughnessmap_fragment>
      if (uMicroStrength > 0.001) {
        roughnessFactor = clamp(roughnessFactor + (mSample.g - 0.5) * 0.11 * uMicroStrength, 0.04, 0.98);
      }`
    );

    if (isFrosted) {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        vec3 gViewDir = normalize(-vGlassViewPos);
        float gFresnel = pow(1.0 - clamp(abs(dot(gViewDir, normalize(vGlassNormal))), 0.0, 1.0), 2.1);
        float edgeGlow = 1.0 - smoothstep(0.0, 0.10, min(min(vBaseUv.x, 1.0 - vBaseUv.x), min(vBaseUv.y, 1.0 - vBaseUv.y)));
        vec3 rimCol = vec3(0.66, 0.88, 1.0);
        totalEmissiveRadiance += rimCol * (gFresnel * 0.42 + edgeGlow * 0.16 + 0.08);`
      );
    }
  };

  return { uFaceRepeat, uCurHeight, uSideShadeMul };
}

export interface PillarMaterialInstanceSet {
  frontMat: THREE.MeshPhysicalMaterial;
  sideMat: THREE.MeshPhysicalMaterial;
  roofMat: THREE.MeshPhysicalMaterial;
  bevelMat: THREE.MeshPhysicalMaterial;
  materialsArray: THREE.Material[];
  clonedFrontMaps: THREE.Texture[];
  clonedSideMaps: THREE.Texture[];
  clonedRoofMaps: THREE.Texture[];
  /** Non-tiled repeat multiplier in world space for the selected pillar style */
  tileWorldSpan: number;
  needsOpaqueBackingForPanel: boolean;
  updateRepeat: (width: number, depth: number, height: number, chamfer: number) => void;
  setSideDarknessMultiplier: (mul: number) => void;
  setBloomExtractMode: (extracting: boolean) => void;
  dispose: () => void;
}

export function createStyledPillarMaterials(params: {
  styleId: PillarStyleId;
  pool: PillarBaseTexturePool;
  primaryHex: string;
  bottomHex: string;
  colorMode: PillarColorMode;
  sideScale?: number;
  boostHighlight?: boolean;
  isThumbnail?: boolean;
  quality?: PreviewQuality;
  roughnessOffset?: number;
  metalnessOffset?: number;
  textureScale?: number;
  solidFinish?: PillarSolidFinish;
  metalVariant?: PillarMetalVariant;
  marbleVariant?: PillarMarbleVariant;
  graniteVariant?: PillarGraniteVariant;
  microDetail?: number; // 0..100, default 60 (disabled on 'low' preset)
  pillarIndex?: number; // deterministic per-pillar jitter seed
  brushedTopBand?: boolean;
  worldSpaceUv?: boolean;
}): PillarMaterialInstanceSet {
  const {
    styleId,
    pool,
    primaryHex,
    bottomHex,
    colorMode,
    sideScale = 0.56,
    boostHighlight = false,
    isThumbnail = false,
    quality = 'high',
    roughnessOffset = 0,
    metalnessOffset = 0,
    textureScale = 1.0,
    solidFinish = DEFAULT_PILLAR_SOLID_FINISH,
    metalVariant = DEFAULT_PILLAR_METAL_VARIANT,
    marbleVariant = DEFAULT_PILLAR_MARBLE_VARIANT,
    graniteVariant = DEFAULT_PILLAR_GRANITE_VARIANT,
    microDetail = DEFAULT_PILLAR_MICRO_DETAIL,
    pillarIndex = 0,
    brushedTopBand = DEFAULT_PILLAR_BRUSHED_TOP_BAND,
    worldSpaceUv = false,
  } = params;

  const microSeed = computePillarMicroSeed(pillarIndex);
  const microStrength =
    quality === 'low' ? 0 : Math.max(0, Math.min(1, microDetail / 100));

  const spec = resolvePillarMaterialSpec({
    styleId,
    primaryHex,
    bottomHex,
    colorMode,
    quality,
    maxAnisotropy: pool.anisotropy,
    roughnessOffset: roughnessOffset + (microStrength > 0 ? microSeed.roughnessJitter : 0),
    metalnessOffset,
    textureScale,
    solidFinish,
    metalVariant,
    marbleVariant,
    graniteVariant,
    brushedTopBand,
    boostHighlight,
    isThumbnail,
  });

  const isTwoTone = colorMode === 'twoToneGradient' && (PILLAR_STYLE_MAP[styleId]?.supportsAccent ?? false);
  const accentColor = new THREE.Color(primaryHex);
  const effectiveTopColor = new THREE.Color(spec.baseHex);
  const effectiveBottomColor = new THREE.Color(spec.bottomHex);

  // Deterministic luminance-only micro-variation (±1.5%), zero hue drift
  if (microStrength > 0) {
    effectiveTopColor.offsetHSL(
      0,
      0,
      microSeed.brightnessJitter * microStrength
    );
    effectiveBottomColor.offsetHSL(
      0,
      0,
      microSeed.brightnessJitter * microStrength
    );
  }

  // Use shared GPU textures directly across ALL pillars (zero per-pillar texture cloning!)
  const sharedMap = pool.surfaceSet.map;
  const sharedNorm = pool.surfaceSet.normalMap;
  const sharedRough = pool.surfaceSet.roughnessMap;
  const sharedEmissive = pool.surfaceSet.emissiveMap;
  const sharedRoofTex = pool.topCapTex;

  const frontMatColor =
    isTwoTone ? new THREE.Color('#ffffff') : effectiveTopColor.clone();
  const sideMatColor =
    isTwoTone ? new THREE.Color('#ffffff') : effectiveTopColor.clone().multiplyScalar(sideScale);

  const frontMat = new THREE.MeshPhysicalMaterial({
    color: frontMatColor,
    map: sharedMap,
    normalMap: sharedNorm,
    normalScale: new THREE.Vector2(spec.normalScale, spec.normalScale),
    roughnessMap: sharedRough,
    metalness: spec.metalness,
    roughness: spec.roughness,
    clearcoat: spec.clearcoat,
    clearcoatRoughness: spec.clearcoatRoughness,
    envMapIntensity: spec.envMapIntensity,
    transparent: spec.transparent,
    opacity: spec.opacity,
    depthWrite: true,
    ...(sharedEmissive
      ? {
          emissive: accentColor.clone(),
          emissiveMap: sharedEmissive,
          emissiveIntensity: spec.emissiveIntensity,
        }
      : spec.emissiveHex
        ? { emissive: new THREE.Color(spec.emissiveHex), emissiveIntensity: spec.emissiveIntensity }
        : {}),
  });

  const sideEnvIntensity =
    spec.envMapIntensity === 0
      ? 0
      : styleId === 'polishedMetal' || styleId === 'brushedSteel'
        ? spec.envMapIntensity * 0.72
        : spec.envMapIntensity * 0.55;

  const sideMat = new THREE.MeshPhysicalMaterial({
    color: sideMatColor,
    map: sharedMap,
    normalMap: sharedNorm,
    normalScale: new THREE.Vector2(spec.normalScale, spec.normalScale),
    roughnessMap: sharedRough,
    metalness: spec.metalness,
    roughness: Math.min(0.98, spec.roughness + 0.05),
    clearcoat: spec.clearcoat * 0.85,
    clearcoatRoughness: Math.min(0.95, spec.clearcoatRoughness + 0.05),
    envMapIntensity: sideEnvIntensity,
    transparent: spec.transparent,
    opacity: spec.opacity,
    depthWrite: true,
    ...(sharedEmissive
      ? {
          emissive: accentColor.clone(),
          emissiveMap: sharedEmissive,
          emissiveIntensity: spec.emissiveIntensity * 0.78,
        }
      : spec.emissiveHex
        ? {
            emissive: new THREE.Color(spec.emissiveHex),
            emissiveIntensity: spec.emissiveIntensity * 0.65,
          }
        : {}),
  });

  const roofColor =
    styleId === 'brushedSteel' && brushedTopBand
      ? new THREE.Color('#dbe4ef').lerp(accentColor, 0.35)
      : styleId === 'neonGrid'
        ? new THREE.Color('#131b2e')
        : effectiveTopColor.clone();

  const roofEnvIntensity =
    spec.envMapIntensity === 0 ? 0 : Math.max(0.2, spec.envMapIntensity);

  const roofMat = new THREE.MeshPhysicalMaterial({
    color: roofColor,
    map: sharedRoofTex,
    metalness: spec.metalness,
    roughness: spec.roughness,
    clearcoat: spec.clearcoat,
    clearcoatRoughness: spec.clearcoatRoughness,
    envMapIntensity: roofEnvIntensity,
    transparent: spec.transparent,
    opacity: spec.opacity,
    depthWrite: true,
  });

  const bevelColor =
    styleId === 'neonGrid'
      ? accentColor.clone().multiplyScalar(0.85)
      : effectiveTopColor.clone().multiplyScalar(0.94);

  const bevelMat = new THREE.MeshPhysicalMaterial({
    color: bevelColor,
    map: sharedMap,
    normalMap: sharedNorm,
    normalScale: new THREE.Vector2(spec.normalScale * 0.6, spec.normalScale * 0.6),
    roughnessMap: sharedRough,
    metalness: styleId === 'neonGrid' ? Math.max(0.35, spec.metalness) : spec.metalness,
    roughness: Math.max(0.06, spec.roughness - 0.03),
    clearcoat: Math.max(0.3, spec.clearcoat),
    clearcoatRoughness: Math.max(0.06, spec.clearcoatRoughness),
    envMapIntensity: spec.envMapIntensity === 0 ? 0 : Math.max(0.28, spec.envMapIntensity),
    transparent: spec.transparent,
    opacity: spec.transparent ? Math.min(0.9, spec.opacity + 0.08) : 1,
    depthWrite: true,
    ...(styleId === 'neonGrid'
      ? { emissive: accentColor.clone(), emissiveIntensity: 0.55 }
      : {}),
  });

  const frontUniforms = configureWorldScalePillarMaterial({
    mat: frontMat,
    styleId,
    isRoof: false,
    isTwoTone,
    bottomColor: effectiveBottomColor,
    topColor: effectiveTopColor,
    accentColor,
    sideScale: 1.0,
    brushedTopBand: spec.brushedTopBand,
    microDetailTex: pool.microDetailTex,
    microStrength,
    microSeed,
    worldSpaceUv,
  });
  const sideUniforms = configureWorldScalePillarMaterial({
    mat: sideMat,
    styleId,
    isRoof: false,
    isTwoTone,
    bottomColor: effectiveBottomColor,
    topColor: effectiveTopColor,
    accentColor,
    sideScale,
    brushedTopBand: spec.brushedTopBand,
    microDetailTex: pool.microDetailTex,
    microStrength,
    microSeed,
    worldSpaceUv,
  });
  const roofUniforms = configureWorldScalePillarMaterial({
    mat: roofMat,
    styleId,
    isRoof: true,
    isTwoTone: false,
    bottomColor: effectiveBottomColor,
    topColor: effectiveTopColor,
    accentColor,
    sideScale: 1.0,
    brushedTopBand: false,
    microDetailTex: pool.microDetailTex,
    microStrength,
    microSeed,
    worldSpaceUv: false,
  });
  const bevelUniforms = configureWorldScalePillarMaterial({
    mat: bevelMat,
    styleId,
    isRoof: false,
    isTwoTone,
    bottomColor: effectiveBottomColor,
    topColor: effectiveTopColor,
    accentColor,
    sideScale: 0.94,
    brushedTopBand: spec.brushedTopBand,
    microDetailTex: pool.microDetailTex,
    microStrength,
    microSeed,
    worldSpaceUv,
  });

  const tileWorldSpan = spec.tileWorldSpan;

  const updateRepeat = (width: number, depth: number, height: number, chamfer: number) => {
    const frontW = Math.max(0.4, width - chamfer * 2);
    const sideD = Math.max(0.4, depth - chamfer * 2);
    const bevelW = Math.max(0.08, Math.SQRT2 * chamfer);

    const repFX = Math.max(0.35, frontW / tileWorldSpan);
    const repSX = Math.max(0.35, sideD / tileWorldSpan);
    const repBX = Math.max(0.06, bevelW / tileWorldSpan);
    // For dynamic world-space UV geometry, uv.y is already in world units [0..height]
    const repY = worldSpaceUv ? 1 / tileWorldSpan : Math.max(0.25, height / tileWorldSpan);

    frontUniforms.uFaceRepeat.value.set(repFX, repY);
    frontUniforms.uCurHeight.value = height;

    sideUniforms.uFaceRepeat.value.set(repSX, repY);
    sideUniforms.uCurHeight.value = height;

    bevelUniforms.uFaceRepeat.value.set(repBX, repY);
    bevelUniforms.uCurHeight.value = height;

    // Money Stack top cap displays EXACTLY ONE bill without repeating across the cap
    if (styleId === 'moneyStack') {
      roofUniforms.uFaceRepeat.value.set(1, 1);
    } else {
      roofUniforms.uFaceRepeat.value.set(
        Math.max(0.35, frontW / tileWorldSpan),
        Math.max(0.35, sideD / tileWorldSpan)
      );
    }
    roofUniforms.uCurHeight.value = height;
  };

  const baseFrontColor = frontMat.color.clone();
  const baseSideColor = sideMat.color.clone();
  const baseRoofColor = roofMat.color.clone();
  const baseBevelColor = bevelMat.color.clone();
  let currentSideMul = 1.0;

  const setSideDarknessMultiplier = (mul: number) => {
    currentSideMul = mul;
    sideUniforms.uSideShadeMul.value = mul;
    if (!isTwoTone) {
      sideMat.color.copy(baseSideColor).multiplyScalar(mul);
    }
  };

  const isEmissiveOrMetallicStyle =
    styleId === 'polishedMetal' ||
    styleId === 'brushedSteel' ||
    styleId === 'neonGrid' ||
    styleId === 'frostedGlass';

  const setBloomExtractMode = (extracting: boolean) => {
    if (extracting) {
      if (!isEmissiveOrMetallicStyle) {
        frontMat.color.copy(baseFrontColor).multiplyScalar(0.54);
        roofMat.color.copy(baseRoofColor).multiplyScalar(0.54);
        bevelMat.color.copy(baseBevelColor).multiplyScalar(0.54);
        if (isTwoTone) {
          sideUniforms.uSideShadeMul.value = currentSideMul * 0.54;
        } else {
          sideMat.color.copy(baseSideColor).multiplyScalar(currentSideMul * 0.54);
        }
      }
    } else {
      frontMat.color.copy(baseFrontColor);
      roofMat.color.copy(baseRoofColor);
      bevelMat.color.copy(baseBevelColor);
      sideUniforms.uSideShadeMul.value = currentSideMul;
      if (!isTwoTone) {
        sideMat.color.copy(baseSideColor).multiplyScalar(currentSideMul);
      }
    }
  };

  return {
    frontMat,
    sideMat,
    roofMat,
    bevelMat,
    materialsArray: [sideMat, sideMat, roofMat, roofMat, frontMat, sideMat, bevelMat],
    clonedFrontMaps: [],
    clonedSideMaps: [],
    clonedRoofMaps: [],
    tileWorldSpan,
    needsOpaqueBackingForPanel: styleId === 'frostedGlass' || styleId === 'neonGrid',
    updateRepeat,
    setSideDarknessMultiplier,
    setBloomExtractMode,
    dispose: () => {
      frontMat.dispose();
      sideMat.dispose();
      roofMat.dispose();
      bevelMat.dispose();
    },
  };
}

/**
 * Adds style-authentic lightweight 3D accents (glowing edge wireframe on Neon Grid).
 */
export function attachPillarStyle3DAccents(params: {
  styleId: PillarStyleId;
  root: THREE.Group;
  topAssembly: THREE.Group;
  width: number;
  depth: number;
  chamfer: number;
  accentHex: string;
  quality: PreviewQuality;
  disposables: Array<{ dispose: () => void }>;
}): { syncBodyHeight: (curH: number) => void } {
  const { styleId, root, width, depth, chamfer, accentHex, quality, disposables } = params;
  let wireframeGroup: THREE.Group | null = null;

  if (styleId === 'neonGrid') {
    const unitGeo = createBeveledPillarShaftGeometry(width + 0.014, depth + 0.014, chamfer);
    const edgesGeo = new THREE.EdgesGeometry(unitGeo, 18);
    unitGeo.dispose();

    const lineMat = new THREE.LineBasicMaterial({
      color: new THREE.Color(accentHex),
      toneMapped: false,
      transparent: true,
      opacity: quality === 'low' ? 0.85 : 0.95,
    });
    const lineSegs = new THREE.LineSegments(edgesGeo, lineMat);

    const rimGeo = new THREE.EdgesGeometry(
      new THREE.BoxGeometry(width - 0.14, 0.02, depth - 0.14),
      20
    );
    const rimSegs = new THREE.LineSegments(rimGeo, lineMat);
    rimSegs.position.y = 0.495;

    wireframeGroup = new THREE.Group();
    wireframeGroup.add(lineSegs, rimSegs);
    root.add(wireframeGroup);
    disposables.push(edgesGeo, rimGeo, lineMat);
  }

  return {
    syncBodyHeight: (curH: number) => {
      if (wireframeGroup) {
        wireframeGroup.scale.y = curH;
        wireframeGroup.position.y = curH * 0.5;
      }
    },
  };
}

export function getFloorStyleDef(id: FloorStyleDef['id']) {
  return FLOOR_STYLE_MAP[id];
}
