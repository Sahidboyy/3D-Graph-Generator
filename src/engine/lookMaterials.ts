import * as THREE from 'three';
import type { PillarColorMode, PillarStyleId, PreviewQuality } from '../types/template';
import { createBeveledPillarShaftGeometry } from './architecture';
import {
  FLOOR_STYLE_MAP,
  type FloorStyleDef,
  type PillarStyleDef,
  PILLAR_STYLE_MAP,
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

function createPillarStyleSurfaceSet(
  styleId: PillarStyleId,
  maxAnisotropy = 4
): ThemeSurfaceSet {
  if (styleId === 'boldTiles') {
    return createThemePillarTextures('boldTiles', maxAnisotropy);
  }
  if (styleId === 'glassSkyscraper') {
    return createThemePillarTextures('skyscraper', maxAnisotropy);
  }

  const size = 1024;
  const cCanvas = document.createElement('canvas');
  cCanvas.width = size;
  cCanvas.height = size;
  const ctx = cCanvas.getContext('2d')!;

  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = 512;
  rCanvas.height = 512;
  const rCtx = rCanvas.getContext('2d')!;

  rCtx.fillStyle = '#a0a0a0';
  rCtx.fillRect(0, 0, 512, 512);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  let eCanvas: HTMLCanvasElement | null = null;

  if (styleId === 'goldBars') {
    // Brushed gold bullion ingots (4x6 crisp beveled bullion blocks with subtle seam shadow & specular relief)
    ctx.fillStyle = '#b48216';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#202020';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#484848';
    rCtx.fillRect(0, 0, 512, 512);

    const cols = 2;
    const rows = 6;
    const w = size / cols;
    const h = size / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const bx = c * w + 10;
        const by = r * h + 10;
        const bw = w - 20;
        const bh = h - 20;

        const g = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
        g.addColorStop(0.0, '#fff2ad');
        g.addColorStop(0.32, '#f5c438');
        g.addColorStop(0.7, '#d99612');
        g.addColorStop(1.0, '#fde067');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, 14);
        ctx.fill();

        // Subtle brushed horizontal hairline grain
        for (let y = by + 6; y < by + bh - 6; y += 5) {
          ctx.fillStyle = y % 10 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(113,63,18,0.06)';
          ctx.fillRect(bx + 10, y, bw - 20, 1.5);
        }

        // Crisp engraved bullion bevel rectangle inside each ingot
        ctx.strokeStyle = 'rgba(120, 68, 12, 0.42)';
        ctx.lineWidth = 4;
        ctx.strokeRect(bx + 24, by + 20, bw - 48, bh - 40);
        ctx.strokeStyle = 'rgba(255, 250, 210, 0.52)';
        ctx.lineWidth = 2;
        ctx.strokeRect(bx + 28, by + 24, bw - 56, bh - 48);

        bCtx.fillStyle = '#d8d8d8';
        bCtx.beginPath();
        bCtx.roundRect(bx, by, bw, bh, 14);
        bCtx.fill();
        bCtx.strokeStyle = '#686868';
        bCtx.lineWidth = 8;
        bCtx.strokeRect(bx + 24, by + 20, bw - 48, bh - 40);

        rCtx.fillStyle = '#2d2d2d';
        rCtx.fillRect((bx / size) * 512, (by / size) * 512, (bw / size) * 512, (bh / size) * 512);
      }
    }
  } else if (styleId === 'neonWireframe') {
    // Dark obsidian core with subtle recessed tech grid plates (bright neon glow handled by LineSegments edges)
    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#383838';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#8a8a8a';
    rCtx.fillRect(0, 0, 512, 512);

    const cells = 4;
    const step = size / cells;
    for (let r = 0; r < cells; r++) {
      for (let c = 0; c < cells; c++) {
        const px = c * step + 8;
        const py = r * step + 8;
        const pw = step - 16;
        const ph = step - 16;
        ctx.fillStyle = '#111827';
        ctx.fillRect(px, py, pw, ph);
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 3;
        ctx.strokeRect(px + 2, py + 2, pw - 4, ph - 4);
        bCtx.fillStyle = '#c4c4c4';
        bCtx.fillRect(px, py, pw, ph);
      }
    }
  } else if (styleId === 'brick') {
    // Warm red-brown staggered masonry running-bond brick + crisp matte recessed mortar
    ctx.fillStyle = '#bdb4a8'; // Light stone mortar
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#1e1e1e'; // Deep mortar groove
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#f0f0f0'; // Very matte mortar
    rCtx.fillRect(0, 0, 512, 512);

    const rows = 8;
    const cols = 4;
    const rowH = size / rows;
    const colW = size / cols;
    const mortar = 10;

    for (let r = 0; r < rows; r++) {
      const offset = r % 2 === 1 ? colW * 0.5 : 0;
      for (let c = -1; c <= cols; c++) {
        const bx = c * colW + offset + mortar * 0.5;
        const by = r * rowH + mortar * 0.5;
        const bw = colW - mortar;
        const bh = rowH - mortar;

        const seed = hash2D(((c + cols) % cols) + 1, r + 3);
        const shade = (seed - 0.5) * 32;
        const rr = Math.min(255, Math.max(95, Math.round(176 + shade)));
        const gg = Math.min(255, Math.max(45, Math.round(74 + shade * 0.45)));
        const bb = Math.min(255, Math.max(38, Math.round(56 + shade * 0.35)));

        const bg = ctx.createLinearGradient(bx, by, bx, by + bh);
        bg.addColorStop(0, `rgb(${Math.min(255, rr + 18)}, ${Math.min(255, gg + 12)}, ${Math.min(255, bb + 10)})`);
        bg.addColorStop(0.5, `rgb(${rr}, ${gg}, ${bb})`);
        bg.addColorStop(1, `rgb(${Math.round(rr * 0.82)}, ${Math.round(gg * 0.8)}, ${Math.round(bb * 0.8)})`);
        ctx.fillStyle = bg;
        ctx.fillRect(bx, by, bw, bh);

        // Micro clay texture speckles
        for (let k = 0; k < 14; k++) {
          const sx = bx + hash2D(c * 13 + k, r * 7 + 1) * bw;
          const sy = by + hash2D(c * 5 + 2, r * 17 + k) * bh;
          ctx.fillStyle = k % 2 === 0 ? 'rgba(0,0,0,0.1)' : 'rgba(255,220,190,0.08)';
          ctx.fillRect(sx, sy, 8, 4);
        }

        bCtx.fillStyle = '#dedede';
        bCtx.fillRect(bx + 2, by + 2, bw - 4, bh - 4);
        rCtx.fillStyle = '#dcdcdc';
        rCtx.fillRect((bx / size) * 512, (by / size) * 512, (bw / size) * 512, (bh / size) * 512);
      }
    }
  } else if (styleId === 'stoneMonolith') {
    // Dark basalt quarry stone with chiselled seams & pitted volcanic grain
    ctx.fillStyle = '#181c22';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#2c2c2c';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#d4d4d4';
    rCtx.fillRect(0, 0, 512, 512);

    const rows = 4;
    const cols = 2;
    const rowH = size / rows;
    const colW = size / cols;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const bx = c * colW + 6;
        const by = r * rowH + 6;
        const bw = colW - 12;
        const bh = rowH - 12;
        const tone = Math.round((hash2D(c * 7 + 2, r * 11 + 5) - 0.5) * 22);
        const baseR = 62 + tone;
        const baseG = 69 + tone;
        const baseB = 82 + tone;
        const sg = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
        sg.addColorStop(0, `rgb(${baseR + 16}, ${baseG + 16}, ${baseB + 18})`);
        sg.addColorStop(0.5, `rgb(${baseR}, ${baseG}, ${baseB})`);
        sg.addColorStop(1, `rgb(${baseR - 14}, ${baseG - 14}, ${baseB - 14})`);
        ctx.fillStyle = sg;
        ctx.fillRect(bx, by, bw, bh);

        // Chiselled stone top-left catch & bottom-right shadow
        ctx.fillStyle = 'rgba(205, 222, 245, 0.24)';
        ctx.fillRect(bx, by, bw, 5);
        ctx.fillRect(bx, by, 5, bh);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
        ctx.fillRect(bx, by + bh - 5, bw, 5);

        bCtx.fillStyle = '#cfcfcf';
        bCtx.fillRect(bx + 3, by + 3, bw - 6, bh - 6);
      }
    }
    // Pitted basalt pores for rich rough normal relief
    for (let i = 0; i < 1600; i++) {
      const px = hash2D(i, 1) * size;
      const py = hash2D(i, 2) * size;
      const rad = 2 + hash2D(i, 3) * 7;
      const dark = i % 3 !== 0;
      ctx.fillStyle = dark ? 'rgba(8,10,14,0.22)' : 'rgba(140,155,175,0.1)';
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fill();

      bCtx.fillStyle = dark ? '#585858' : '#efefef';
      bCtx.beginPath();
      bCtx.arc(px, py, rad, 0, Math.PI * 2);
      bCtx.fill();
    }
  } else if (styleId === 'concreteBrutalist') {
    // Pale architectural poured-concrete panels with recessed formwork seams & tie holes
    ctx.fillStyle = '#7e8792';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#363636';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#ebebeb';
    rCtx.fillRect(0, 0, 512, 512);

    const rows = 4;
    const cols = 2;
    const rowH = size / rows;
    const colW = size / cols;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const bx = c * colW + 4;
        const by = r * rowH + 4;
        const bw = colW - 8;
        const bh = rowH - 8;
        const shift = Math.round((hash2D(c + 5, r + 9) - 0.5) * 14);
        const g = ctx.createLinearGradient(bx, by, bx, by + bh);
        g.addColorStop(0, `rgb(${198 + shift}, ${204 + shift}, ${212 + shift})`);
        g.addColorStop(1, `rgb(${178 + shift}, ${184 + shift}, ${192 + shift})`);
        ctx.fillStyle = g;
        ctx.fillRect(bx, by, bw, bh);

        bCtx.fillStyle = '#d8d8d8';
        bCtx.fillRect(bx + 2, by + 2, bw - 4, bh - 4);

        // Recessed cylindrical tie-rod holes near corners
        const holes: Array<[number, number]> = [
          [bx + 42, by + 42],
          [bx + bw - 42, by + 42],
          [bx + 42, by + bh - 42],
          [bx + bw - 42, by + bh - 42],
        ];
        for (const [hx, hy] of holes) {
          ctx.fillStyle = '#5e6670';
          ctx.beginPath();
          ctx.arc(hx, hy, 12, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.22)';
          ctx.beginPath();
          ctx.arc(hx + 2, hy + 2, 10, 0, Math.PI * 2);
          ctx.stroke();

          bCtx.fillStyle = '#303030';
          bCtx.beginPath();
          bCtx.arc(hx, hy, 12, 0, Math.PI * 2);
          bCtx.fill();
        }
      }
    }
    // Subtle concrete mottling
    for (let i = 0; i < 1100; i++) {
      const px = hash2D(i, 7) * size;
      const py = hash2D(i, 13) * size;
      const rad = 3 + hash2D(i, 19) * 14;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(60,68,78,0.06)' : 'rgba(255,255,255,0.06)';
      ctx.beginPath();
      ctx.arc(px, py, rad, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (styleId === 'candyBlocks') {
    // Glossy molded toy-brick blocks with ultra-clean crisp horizontal/vertical block seams (tinted per pillar)
    ctx.fillStyle = '#8b939e';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#2a2a2a';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#1e1e1e'; // Very glossy injection-molded plastic
    rCtx.fillRect(0, 0, 512, 512);

    const rows = 4;
    const cols = 2;
    const rowH = size / rows;
    const colW = size / cols;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const bx = c * colW + 4;
        const by = r * rowH + 4;
        const bw = colW - 8;
        const bh = rowH - 8;
        const g = ctx.createLinearGradient(bx, by, bx, by + bh);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.15, '#f6f8fa');
        g.addColorStop(0.9, '#eaedf2');
        g.addColorStop(1, '#d8dde6');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, 12);
        ctx.fill();

        // Crisp glossy inner lip
        ctx.fillStyle = 'rgba(255,255,255,0.65)';
        ctx.fillRect(bx + 12, by + 6, bw - 24, 5);

        bCtx.fillStyle = '#eaeaea';
        bCtx.beginPath();
        bCtx.roundRect(bx, by, bw, bh, 12);
        bCtx.fill();
      }
    }
  } else if (styleId === 'paperCut') {
    // Flat matte layered papercraft cardstock with stepped horizontal cut seams & soft contact shadows
    ctx.fillStyle = '#f8f8f8';
    ctx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#c8c8c8';
    bCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#f6f6f6'; // Dead matte paper
    rCtx.fillRect(0, 0, 512, 512);

    const layers = 6;
    const layerH = size / layers;
    for (let l = 0; l < layers; l++) {
      const yTop = l * layerH;
      const lum = l % 2 === 0 ? 250 : 232;
      ctx.fillStyle = `rgb(${lum}, ${lum}, ${lum})`;
      ctx.beginPath();
      ctx.moveTo(0, yTop);
      for (let x = 0; x <= size; x += 64) {
        const wave = Math.sin((x / size) * Math.PI * 2 + l * 1.3) * 14;
        ctx.lineTo(x, yTop + wave);
      }
      ctx.lineTo(size, yTop + layerH + 20);
      ctx.lineTo(0, yTop + layerH + 20);
      ctx.closePath();
      ctx.fill();

      // Soft crisp paper layer drop shadow directly below the cut edge
      ctx.save();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.24)';
      ctx.lineWidth = 10;
      ctx.beginPath();
      for (let x = 0; x <= size; x += 64) {
        const wave = Math.sin((x / size) * Math.PI * 2 + l * 1.3) * 14 + 5;
        if (x === 0) ctx.moveTo(x, yTop + wave);
        else ctx.lineTo(x, yTop + wave);
      }
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let x = 0; x <= size; x += 64) {
        const wave = Math.sin((x / size) * Math.PI * 2 + l * 1.3) * 14;
        if (x === 0) ctx.moveTo(x, yTop + wave);
        else ctx.lineTo(x, yTop + wave);
      }
      ctx.stroke();
      ctx.restore();

      bCtx.fillStyle = l % 2 === 0 ? '#e4e4e4' : '#969696';
      bCtx.fillRect(0, yTop, size, layerH - 8);
    }

    // Subtle paper fiber grain
    for (let i = 0; i < 800; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.035)' : 'rgba(255,255,255,0.05)';
      ctx.fillRect(hash2D(i, 3) * size, hash2D(i, 7) * size, 5, 1.5);
    }
  } else {
    // holographic: translucent cool cyan-indigo glass with subtle crisp scanlines
    ctx.fillStyle = '#93c5fd';
    ctx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#1e1e1e';
    rCtx.fillRect(0, 0, 512, 512);

    eCanvas = document.createElement('canvas');
    eCanvas.width = 512;
    eCanvas.height = 512;
    const eCtx = eCanvas.getContext('2d')!;
    eCtx.fillStyle = '#0f172a';
    eCtx.fillRect(0, 0, 512, 512);

    for (let y = 0; y < size; y += 16) {
      const bright = y % 64 === 0 ? 0.52 : 0.24;
      ctx.fillStyle = y % 32 === 0 ? `rgba(255, 255, 255, ${bright})` : 'rgba(15, 23, 42, 0.18)';
      ctx.fillRect(0, y, size, 4);
      eCtx.fillStyle = y % 64 === 0 ? '#a8d8ff' : '#354b6e';
      eCtx.fillRect(0, y / 2, 512, 2);
    }
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.52)';
    ctx.lineWidth = 4;
    for (let x = 0; x < size; x += 256) {
      ctx.strokeRect(x, 0, 256, size);
    }
  }

  const map = new THREE.CanvasTexture(cCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = maxAnisotropy;

  const bumpMap = new THREE.CanvasTexture(bCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.anisotropy = maxAnisotropy;

  const normalMap = createNormalMapFromHeightCanvas(
    bCanvas,
    styleId === 'stoneMonolith' ? 3.2 : styleId === 'brick' ? 2.8 : 2.1,
    1,
    maxAnisotropy
  );

  const roughnessMap = new THREE.CanvasTexture(rCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.anisotropy = maxAnisotropy;

  let emissiveMap: THREE.CanvasTexture | undefined;
  if (eCanvas) {
    emissiveMap = new THREE.CanvasTexture(eCanvas);
    emissiveMap.wrapS = THREE.RepeatWrapping;
    emissiveMap.wrapT = THREE.RepeatWrapping;
    emissiveMap.colorSpace = THREE.SRGBColorSpace;
    emissiveMap.anisotropy = maxAnisotropy;
  }

  return { map, bumpMap, normalMap, roughnessMap, emissiveMap };
}

export interface PillarBaseTexturePool {
  surfaceSet: ThemeSurfaceSet;
  topCapTex: THREE.CanvasTexture;
  dispose: () => void;
}

export function createPillarStyleBasePool(
  styleId: PillarStyleId,
  maxAnisotropy = 4
): PillarBaseTexturePool {
  const surfaceSet = createPillarStyleSurfaceSet(styleId, maxAnisotropy);
  const topCapTex = createBoldTilesTopCapTexture(maxAnisotropy);
  return {
    surfaceSet,
    topCapTex,
    dispose: () => {
      surfaceSet.map.dispose();
      surfaceSet.bumpMap.dispose();
      surfaceSet.normalMap.dispose();
      surfaceSet.roughnessMap.dispose();
      surfaceSet.emissiveMap?.dispose();
      topCapTex.dispose();
    },
  };
}

/**
 * Injects clean world-proportion bottom-to-top two-tone gradient tinting in local [-0.5..+0.5] Y
 * so square tiles, brick mortar, gold bars, and paper seams stay crisp from base to cap.
 */
function applyVerticalTwoToneShader(
  mat: THREE.MeshPhysicalMaterial,
  bottomColor: THREE.Color,
  topColor: THREE.Color,
  sideScale = 1.0
): void {
  const shadeUniform = { value: 1.0 };
  mat.userData.sideShadeMulUniform = shadeUniform;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uGradBottom = { value: bottomColor.clone().multiplyScalar(sideScale) };
    shader.uniforms.uGradTop = { value: topColor.clone().multiplyScalar(sideScale) };
    shader.uniforms.uSideShadeMul = shadeUniform;
    shader.vertexShader = 'varying float vGradY;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vGradY = clamp(position.y + 0.5, 0.0, 1.0);`
    );
    shader.fragmentShader =
      'uniform vec3 uGradBottom;\nuniform vec3 uGradTop;\nuniform float uSideShadeMul;\nvarying float vGradY;\n' +
      shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
      vec3 twoTone = mix(uGradBottom, uGradTop, smoothstep(0.05, 0.95, vGradY)) * uSideShadeMul;
      diffuseColor.rgb *= twoTone;`
    );
  };
}

/**
 * Injects holographic chromatic Fresnel rim & subtle scanline shimmer without breaking high-contrast text legibility.
 */
function applyHolographicShader(
  mat: THREE.MeshPhysicalMaterial,
  accentColor: THREE.Color,
  bottomColor?: THREE.Color
): void {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uHoloAccent = { value: accentColor.clone() };
    shader.uniforms.uHoloBottom = { value: (bottomColor ?? accentColor).clone() };
    shader.vertexShader =
      'varying float vHoloY;\nvarying vec3 vHoloN;\nvarying vec3 vHoloPos;\n' +
      shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vHoloY = clamp(position.y + 0.5, 0.0, 1.0);
      vHoloN = normalize(normalMatrix * normal);
      vHoloPos = (modelViewMatrix * vec4(transformed, 1.0)).xyz;`
    );
    shader.fragmentShader =
      'uniform vec3 uHoloAccent;\nuniform vec3 uHoloBottom;\nvarying float vHoloY;\nvarying vec3 vHoloN;\nvarying vec3 vHoloPos;\n' +
      shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      vec3 hView = normalize(-vHoloPos);
      float fres = pow(1.0 - clamp(abs(dot(hView, normalize(vHoloN))), 0.0, 1.0), 1.8);
      vec3 holoCol = mix(uHoloBottom, uHoloAccent, smoothstep(0.05, 0.95, vHoloY));
      vec3 chromaShift = vec3(holoCol.b * 0.45, holoCol.g * 0.72, holoCol.r * 0.65 + 0.35);
      totalEmissiveRadiance += mix(holoCol, chromaShift, fres) * (0.28 + fres * 0.72);`
    );
  };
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
  } = params;
  const def: PillarStyleDef = PILLAR_STYLE_MAP[styleId] ?? PILLAR_STYLE_MAP.boldTiles;
  const isTwoTone = colorMode === 'twoToneGradient';

  // Gold Bars, Brick, Stone, Concrete maintain authentic intrinsic palette on perItem mode
  // unless user deliberately applies Single Accent or Two-Tone Gradient!
  const accentColor = new THREE.Color(primaryHex);
  const bottomColor = new THREE.Color(bottomHex);
  let effectiveTopColor = accentColor.clone();
  let effectiveBottomColor = bottomColor.clone();

  if (styleId === 'goldBars') {
    const bullionGold = new THREE.Color('#f7ca44');
    effectiveTopColor =
      colorMode === 'perItem' ? bullionGold : bullionGold.clone().lerp(accentColor, 0.38);
    effectiveBottomColor =
      colorMode === 'twoToneGradient'
        ? bullionGold.clone().lerp(bottomColor, 0.55)
        : effectiveTopColor.clone();
  } else if (styleId === 'brick') {
    if (colorMode === 'perItem') {
      // Blend warm terracotta with subtle item undertone so mortar & clay read naturally
      effectiveTopColor = new THREE.Color('#ffffff').lerp(accentColor, 0.18);
      effectiveBottomColor = effectiveTopColor.clone();
    }
  } else if (styleId === 'stoneMonolith') {
    if (colorMode === 'perItem') {
      effectiveTopColor = new THREE.Color('#dbe2ec').lerp(accentColor, 0.22);
      effectiveBottomColor = effectiveTopColor.clone();
    } else {
      effectiveTopColor = new THREE.Color('#94a3b8').lerp(accentColor, 0.45);
      effectiveBottomColor = new THREE.Color('#64748b').lerp(bottomColor, 0.45);
    }
  } else if (styleId === 'concreteBrutalist') {
    if (colorMode === 'perItem') {
      effectiveTopColor = new THREE.Color('#f1f5f9').lerp(accentColor, 0.14);
      effectiveBottomColor = effectiveTopColor.clone();
    } else {
      effectiveTopColor = new THREE.Color('#e2e8f0').lerp(accentColor, 0.48);
      effectiveBottomColor = new THREE.Color('#cbd5e1').lerp(bottomColor, 0.48);
    }
  } else if (styleId === 'neonWireframe') {
    effectiveTopColor = new THREE.Color('#232e47');
    effectiveBottomColor = isTwoTone
      ? new THREE.Color('#0c1220').lerp(bottomColor, 0.28)
      : new THREE.Color('#232e47');
  } else if (styleId === 'glassSkyscraper') {
    const skyGlassTint = new THREE.Color('#9ec5e6');
    effectiveTopColor =
      colorMode === 'perItem'
        ? skyGlassTint.clone().lerp(accentColor, 0.36)
        : new THREE.Color('#e2f1ff').lerp(accentColor, 0.58);
    effectiveBottomColor =
      colorMode === 'twoToneGradient'
        ? new THREE.Color('#b8d4f0').lerp(bottomColor, 0.62)
        : effectiveTopColor.clone();
  }

  if (boostHighlight) {
    effectiveTopColor.offsetHSL(0, 0.05, 0.06);
  }

  const frontTex = pool.surfaceSet.map.clone();
  const frontNorm = pool.surfaceSet.normalMap.clone();
  const frontRough = pool.surfaceSet.roughnessMap.clone();
  const frontEmissive = pool.surfaceSet.emissiveMap?.clone();

  const sideTex = pool.surfaceSet.map.clone();
  const sideNorm = pool.surfaceSet.normalMap.clone();
  const sideRough = pool.surfaceSet.roughnessMap.clone();
  const sideEmissive = pool.surfaceSet.emissiveMap?.clone();

  const roofTex = pool.topCapTex.clone();
  roofTex.wrapS = THREE.RepeatWrapping;
  roofTex.wrapT = THREE.RepeatWrapping;

  const frontMatColor = isTwoTone ? new THREE.Color('#ffffff') : effectiveTopColor;
  const sideMatColor = isTwoTone
    ? new THREE.Color('#ffffff')
    : effectiveTopColor.clone().multiplyScalar(sideScale);

  const normalScaleVal =
    styleId === 'stoneMonolith'
      ? 0.95
      : styleId === 'brick'
        ? 0.9
        : styleId === 'goldBars'
          ? 0.65
          : styleId === 'paperCut'
            ? 0.5
            : styleId === 'candyBlocks'
              ? 0.45
              : 0.72;

  const commonFront = {
    color: frontMatColor,
    map: frontTex,
    normalMap: frontNorm,
    normalScale: new THREE.Vector2(normalScaleVal, normalScaleVal),
    roughnessMap: frontRough,
    metalness: def.metalness,
    roughness: def.roughness,
    clearcoat: def.clearcoat,
    clearcoatRoughness: def.clearcoatRoughness,
    envMapIntensity: isThumbnail && styleId === 'boldTiles' ? 0.18 : def.envMapIntensity,
    transparent: def.transparent,
    opacity: def.opacity,
    depthWrite: !def.transparent,
    ...(frontEmissive
      ? {
          emissive: styleId === 'holographic' ? effectiveTopColor : new THREE.Color('#ffd584'),
          emissiveMap: frontEmissive,
          emissiveIntensity: styleId === 'holographic' ? 0.35 : 0.72,
        }
      : boostHighlight
        ? { emissive: effectiveTopColor, emissiveIntensity: 0.16 }
        : {}),
  };

  const frontMat = new THREE.MeshPhysicalMaterial(commonFront);
  const sideMat = new THREE.MeshPhysicalMaterial({
    color: sideMatColor,
    map: sideTex,
    normalMap: sideNorm,
    normalScale: new THREE.Vector2(normalScaleVal, normalScaleVal),
    roughnessMap: sideRough,
    metalness: def.metalness,
    roughness: Math.min(0.96, def.roughness + 0.06),
    clearcoat: def.clearcoat * 0.85,
    clearcoatRoughness: Math.min(0.95, def.clearcoatRoughness + 0.06),
    envMapIntensity:
      styleId === 'goldBars' || styleId === 'glassSkyscraper'
        ? def.envMapIntensity * 0.72
        : def.envMapIntensity * 0.55,
    transparent: def.transparent,
    opacity: def.opacity,
    depthWrite: !def.transparent,
    ...(sideEmissive
      ? {
          emissive: styleId === 'holographic' ? effectiveTopColor : new THREE.Color('#ffd584'),
          emissiveMap: sideEmissive,
          emissiveIntensity: styleId === 'holographic' ? 0.25 : 0.52,
        }
      : boostHighlight
        ? { emissive: effectiveTopColor, emissiveIntensity: 0.09 }
        : {}),
  });

  const roofColor =
    styleId === 'neonWireframe'
      ? effectiveTopColor.clone().multiplyScalar(1.1)
      : effectiveTopColor.clone();
  const roofMat = new THREE.MeshPhysicalMaterial({
    color: roofColor,
    map: roofTex,
    metalness: def.metalness,
    roughness: def.roughness,
    clearcoat: def.clearcoat,
    clearcoatRoughness: def.clearcoatRoughness,
    envMapIntensity: Math.max(0.22, def.envMapIntensity),
    transparent: def.transparent,
    opacity: def.opacity,
    depthWrite: !def.transparent,
  });

  const bevelMat = new THREE.MeshPhysicalMaterial({
    color:
      styleId === 'neonWireframe'
        ? accentColor.clone().multiplyScalar(0.85)
        : effectiveTopColor.clone().multiplyScalar(0.92),
    metalness: styleId === 'neonWireframe' ? 0.35 : def.metalness,
    roughness: styleId === 'neonWireframe' ? 0.24 : Math.max(0.14, def.roughness - 0.04),
    clearcoat: Math.max(0.35, def.clearcoat),
    clearcoatRoughness: 0.16,
    envMapIntensity: Math.max(0.3, def.envMapIntensity),
    transparent: def.transparent,
    opacity: def.transparent ? Math.min(0.88, def.opacity + 0.12) : 1,
    ...(styleId === 'neonWireframe'
      ? { emissive: accentColor.clone(), emissiveIntensity: 0.42 }
      : {}),
  });

  if (styleId === 'holographic') {
    applyHolographicShader(
      frontMat,
      accentColor,
      isTwoTone ? bottomColor : accentColor.clone().lerp(new THREE.Color('#818cf8'), 0.4)
    );
    applyHolographicShader(
      sideMat,
      accentColor.clone().multiplyScalar(0.78),
      isTwoTone ? bottomColor.clone().multiplyScalar(0.78) : undefined
    );
  } else if (isTwoTone) {
    applyVerticalTwoToneShader(frontMat, effectiveBottomColor, effectiveTopColor, 1.0);
    applyVerticalTwoToneShader(sideMat, effectiveBottomColor, effectiveTopColor, sideScale);
    applyVerticalTwoToneShader(bevelMat, effectiveBottomColor, effectiveTopColor, 0.92);
  }

  const tileWorldSpan =
    styleId === 'glassSkyscraper'
      ? 3.2
      : styleId === 'stoneMonolith' || styleId === 'concreteBrutalist'
        ? 2.4
        : styleId === 'goldBars'
          ? 2.1
          : isThumbnail
            ? 1.05
            : 1.6;

  const clonedFrontMaps: THREE.Texture[] = [frontTex, frontNorm, frontRough];
  if (frontEmissive) clonedFrontMaps.push(frontEmissive);
  const clonedSideMaps: THREE.Texture[] = [sideTex, sideNorm, sideRough];
  if (sideEmissive) clonedSideMaps.push(sideEmissive);
  const clonedRoofMaps: THREE.Texture[] = [roofTex];

  const updateRepeat = (width: number, depth: number, height: number, chamfer: number) => {
    const frontW = Math.max(0.4, width - chamfer * 2);
    const sideD = Math.max(0.4, depth - chamfer * 2);
    const repFX = Math.max(0.35, frontW / tileWorldSpan);
    const repSX = Math.max(0.35, sideD / tileWorldSpan);
    const repY = Math.max(0.35, height / tileWorldSpan);

    for (const tex of clonedFrontMaps) {
      tex.repeat.set(repFX, repY);
      tex.needsUpdate = true;
    }
    for (const tex of clonedSideMaps) {
      tex.repeat.set(repSX, repY);
      tex.needsUpdate = true;
    }
    for (const tex of clonedRoofMaps) {
      tex.repeat.set(Math.max(0.5, frontW / tileWorldSpan), Math.max(0.5, sideD / tileWorldSpan));
      tex.needsUpdate = true;
    }
  };

  const baseFrontColor = frontMat.color.clone();
  const baseSideColor = sideMat.color.clone();
  const baseRoofColor = roofMat.color.clone();
  const baseBevelColor = bevelMat.color.clone();
  let currentSideMul = 1.0;

  const setSideDarknessMultiplier = (mul: number) => {
    currentSideMul = mul;
    if (isTwoTone && sideMat.userData.sideShadeMulUniform) {
      sideMat.userData.sideShadeMulUniform.value = mul;
    } else if (!isTwoTone) {
      sideMat.color.copy(baseSideColor).multiplyScalar(mul);
    }
  };

  const isEmissiveOrMetallicStyle =
    styleId === 'goldBars' ||
    styleId === 'glassSkyscraper' ||
    styleId === 'neonWireframe' ||
    styleId === 'holographic';

  const setBloomExtractMode = (extracting: boolean) => {
    if (extracting) {
      if (!isEmissiveOrMetallicStyle) {
        frontMat.color.copy(baseFrontColor).multiplyScalar(0.54);
        roofMat.color.copy(baseRoofColor).multiplyScalar(0.54);
        bevelMat.color.copy(baseBevelColor).multiplyScalar(0.54);
        if (isTwoTone && sideMat.userData.sideShadeMulUniform) {
          sideMat.userData.sideShadeMulUniform.value = currentSideMul * 0.54;
        } else {
          sideMat.color.copy(baseSideColor).multiplyScalar(currentSideMul * 0.54);
        }
      }
    } else {
      frontMat.color.copy(baseFrontColor);
      roofMat.color.copy(baseRoofColor);
      bevelMat.color.copy(baseBevelColor);
      if (isTwoTone && sideMat.userData.sideShadeMulUniform) {
        sideMat.userData.sideShadeMulUniform.value = currentSideMul;
      } else {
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
    clonedFrontMaps,
    clonedSideMaps,
    clonedRoofMaps,
    tileWorldSpan,
    needsOpaqueBackingForPanel: styleId === 'holographic' || styleId === 'neonWireframe',
    updateRepeat,
    setSideDarknessMultiplier,
    setBloomExtractMode,
    dispose: () => {
      frontMat.dispose();
      sideMat.dispose();
      roofMat.dispose();
      bevelMat.dispose();
      for (const t of clonedFrontMaps) t.dispose();
      for (const t of clonedSideMaps) t.dispose();
      for (const t of clonedRoofMaps) t.dispose();
    },
  };
}

/**
 * Adds style-authentic 3D attachments to a pillar:
 * - candyBlocks: glossy cylindrical toy brick studs mounted onto topAssembly
 * - neonWireframe: crisp restrained glowing edge wireframe lines around the shaft (follows bodyMesh scale.y)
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
  const { styleId, root, topAssembly, width, depth, chamfer, accentHex, quality, disposables } =
    params;
  let wireframeGroup: THREE.Group | null = null;

  if (styleId === 'neonWireframe') {
    const unitGeo = createBeveledPillarShaftGeometry(width + 0.014, depth + 0.014, chamfer);
    const edgesGeo = new THREE.EdgesGeometry(unitGeo, 18);
    unitGeo.dispose();

    const lineMat = new THREE.LineBasicMaterial({
      color: new THREE.Color(accentHex),
      toneMapped: false,
      transparent: true,
      opacity: quality === 'low' ? 0.88 : 0.96,
    });
    const lineSegs = new THREE.LineSegments(edgesGeo, lineMat);

    // Thin inner horizontal neon trim ring near top edge on the cap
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

  if (styleId === 'candyBlocks') {
    const cols = width >= 3.2 ? 4 : 3;
    const rows = depth >= 2.2 ? 3 : 2;
    const studRadius = Math.min(0.28, (width - chamfer * 3) / (cols * 2.8));
    const studHeight = studRadius * 0.78;
    const studGeo = new THREE.CylinderGeometry(
      studRadius * 0.96,
      studRadius,
      studHeight,
      quality === 'low' ? 10 : quality === 'medium' ? 14 : 18
    );
    const studMat = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(accentHex),
      roughness: 0.12,
      metalness: 0.04,
      clearcoat: 0.98,
      clearcoatRoughness: 0.05,
      envMapIntensity: 0.45,
    });

    const studCount = rows * cols;
    const studInstanced = new THREE.InstancedMesh(studGeo, studMat, studCount);
    const studMatrix = new THREE.Matrix4();
    const spanX = (width - chamfer * 2) * 0.68;
    const spanZ = (depth - chamfer * 2) * 0.64;
    let idx = 0;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const sx = -spanX * 0.5 + (c / (cols - 1)) * spanX;
        const sz = -spanZ * 0.5 + (r / (rows - 1)) * spanZ;
        studMatrix.makeTranslation(sx, studHeight * 0.5, sz);
        studInstanced.setMatrixAt(idx++, studMatrix);
      }
    }
    studInstanced.instanceMatrix.needsUpdate = true;
    studInstanced.castShadow = true;
    studInstanced.receiveShadow = true;
    topAssembly.add(studInstanced);
    disposables.push(studGeo, studMat, studInstanced);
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
