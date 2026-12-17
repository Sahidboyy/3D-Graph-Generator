import * as THREE from 'three';
import type { ThemeId } from '../types/template';
import type { FloorStyleDef } from './lookStyles';
import type { EffectiveSkyConfig } from './skyModes';

export interface SceneAtmosphereOverride {
  zenithHex: string;
  midHex: string;
  horizonHex: string;
  cloudLitHex: string;
  cloudShadeHex: string;
  sunColorHex: string;
  hemiGroundHex: string;
  cloudAmountPct?: number;
  stormIntensity?: number;
}

export interface CinematicEnvironment {
  envMap: THREE.Texture;
  skyMesh: THREE.Mesh;
  skyUniforms: {
    uTime: { value: number };
    uSunDir: { value: THREE.Vector3 };
    uZenithColor: { value: THREE.Color };
    uMidSkyColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uCloudLitColor: { value: THREE.Color };
    uCloudShadeColor: { value: THREE.Color };
    uSunColor: { value: THREE.Color };
    uNightMode: { value: number };
    uBoldSky: { value: number };
    uShowClouds: { value: number };
    uCloudAmount: { value: number };
    uSkyBrightness: { value: number };
    uStarIntensity: { value: number };
    uMoonIntensity: { value: number };
    uPlanetIntensity: { value: number };
    uStormIntensity: { value: number };
    uHasCustomTex: { value: number };
    tCustomSky: { value: THREE.Texture | null };
    uBloomExtract: { value: number };
  };
  applyCustomEquirectTexture: (tex: THREE.Texture, scene: THREE.Scene) => void;
  updateAtmosphere: (params: {
    sunDir: THREE.Vector3;
    zenithHex?: string;
    midHex?: string;
    horizonHex?: string;
    cloudLitHex?: string;
    cloudShadeHex?: string;
    sunColorHex?: string;
    cloudAmountPct?: number;
    stormIntensity?: number;
  }) => void;
  contactAoTex: THREE.CanvasTexture;
  dispose: () => void;
}

function getThemeAtmosphere(
  theme: ThemeId,
  floorDef?: FloorStyleDef,
  skyCfg?: EffectiveSkyConfig,
  atmoOverride?: SceneAtmosphereOverride
) {
  if (atmoOverride) {
    return {
      zenith: new THREE.Color(atmoOverride.zenithHex),
      midSky: new THREE.Color(atmoOverride.midHex),
      horizon: new THREE.Color(atmoOverride.horizonHex),
      cloudLit: new THREE.Color(atmoOverride.cloudLitHex),
      cloudShade: new THREE.Color(atmoOverride.cloudShadeHex),
      sunColor: new THREE.Color(atmoOverride.sunColorHex),
      groundBounce: new THREE.Color(atmoOverride.hemiGroundHex),
      nightMode: 0.0,
      showClouds: (atmoOverride.cloudAmountPct ?? 48) > 1 ? 1.0 : 0.0,
      cloudAmount: Math.max(0, Math.min(1, (atmoOverride.cloudAmountPct ?? 48) / 100)),
      skyBrightness: skyCfg?.brightnessFactor ?? 1.0,
      starIntensity: 0.0,
      moonIntensity: 0.0,
      planetIntensity: 0.0,
      stormIntensity: atmoOverride.stormIntensity ?? 0.0,
      isBoldLook: 1.0,
    };
  }
  if (skyCfg) {
    return {
      zenith: new THREE.Color(skyCfg.zenith),
      midSky: new THREE.Color(skyCfg.mid),
      horizon: new THREE.Color(skyCfg.horizon),
      cloudLit: new THREE.Color(skyCfg.cloudLit),
      cloudShade: new THREE.Color(skyCfg.cloudShade),
      sunColor: new THREE.Color(skyCfg.sunColor),
      groundBounce: new THREE.Color(floorDef?.baseHex ?? skyCfg.hemiGround),
      nightMode: skyCfg.nightMode ? 1.0 : 0.0,
      showClouds: skyCfg.cloudFactor > 0.005 ? 1.0 : 0.0,
      cloudAmount: skyCfg.cloudFactor,
      skyBrightness: skyCfg.brightnessFactor,
      starIntensity: skyCfg.def.starIntensity,
      moonIntensity: skyCfg.def.moonIntensity,
      planetIntensity: skyCfg.def.planetIntensity,
      stormIntensity: skyCfg.def.stormIntensity,
      isBoldLook: !skyCfg.isExplicitSky && floorDef?.id === 'glossyTiles' ? 1.0 : 0.0,
    };
  }
  if (floorDef) {
    return {
      zenith: new THREE.Color(floorDef.skyZenith),
      midSky: new THREE.Color(floorDef.skyMid),
      horizon: new THREE.Color(floorDef.skyHorizon),
      cloudLit: new THREE.Color(floorDef.cloudLit),
      cloudShade: new THREE.Color(floorDef.cloudShade),
      sunColor: new THREE.Color(floorDef.sunColor),
      groundBounce: new THREE.Color(floorDef.baseHex),
      nightMode: floorDef.nightMode ? 1.0 : 0.0,
      showClouds: floorDef.hideClouds ? 0.0 : 1.0,
      cloudAmount: floorDef.hideClouds ? 0.0 : 0.52,
      skyBrightness: 1.0,
      starIntensity: 0.0,
      moonIntensity: 0.0,
      planetIntensity: 0.0,
      stormIntensity: 0.0,
      isBoldLook: floorDef.id === 'glossyTiles' ? 1.0 : 0.0,
    };
  }
  if (theme === 'cyber') {
    return {
      zenith: new THREE.Color('#040817'),
      midSky: new THREE.Color('#0b1736'),
      horizon: new THREE.Color('#192c54'),
      cloudLit: new THREE.Color('#476bb5'),
      cloudShade: new THREE.Color('#0a1228'),
      sunColor: new THREE.Color('#93c5fd'),
      groundBounce: new THREE.Color('#070b14'),
      nightMode: 1.0,
      showClouds: 1.0,
      cloudAmount: 0.45,
      skyBrightness: 1.0,
      starIntensity: 0.35,
      moonIntensity: 0.0,
      planetIntensity: 0.0,
      stormIntensity: 0.0,
      isBoldLook: 0.0,
    };
  }
  if (theme === 'gold') {
    return {
      zenith: new THREE.Color('#103368'),
      midSky: new THREE.Color('#235fa6'),
      horizon: new THREE.Color('#9ebee0'),
      cloudLit: new THREE.Color('#fff4e0'),
      cloudShade: new THREE.Color('#5a7ba8'),
      sunColor: new THREE.Color('#ffd394'),
      groundBounce: new THREE.Color('#0d0f14'),
      nightMode: 0.0,
      showClouds: 1.0,
      cloudAmount: 0.5,
      skyBrightness: 1.0,
      starIntensity: 0.0,
      moonIntensity: 0.0,
      planetIntensity: 0.0,
      stormIntensity: 0.0,
      isBoldLook: 0.0,
    };
  }
  if (theme === 'boldTiles') {
    return {
      zenith: new THREE.Color('#1964dc'),
      midSky: new THREE.Color('#479cf6'),
      horizon: new THREE.Color('#cce4fc'),
      cloudLit: new THREE.Color('#ffffff'),
      cloudShade: new THREE.Color('#a4c6e9'),
      sunColor: new THREE.Color('#ffe4b5'),
      groundBounce: new THREE.Color('#c8d6e4'),
      nightMode: 0.0,
      showClouds: 1.0,
      cloudAmount: 0.48,
      skyBrightness: 1.0,
      starIntensity: 0.0,
      moonIntensity: 0.0,
      planetIntensity: 0.0,
      stormIntensity: 0.0,
      isBoldLook: 1.0,
    };
  }
  return {
    zenith: new THREE.Color('#093172'),
    midSky: new THREE.Color('#185ab4'),
    horizon: new THREE.Color('#86bdf0'),
    cloudLit: new THREE.Color('#fff9ef'),
    cloudShade: new THREE.Color('#4d72a1'),
    sunColor: new THREE.Color('#ffd599'),
    groundBounce: new THREE.Color('#0b111c'),
    nightMode: 0.0,
    showClouds: 1.0,
    cloudAmount: 0.5,
    skyBrightness: 1.0,
    starIntensity: 0.0,
    moonIntensity: 0.0,
    planetIntensity: 0.0,
    stormIntensity: 0.0,
    isBoldLook: 0.0,
  };
}

function hdriHash21(x: number, y: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

function hdriNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = hdriHash21(ix, iy);
  const b = hdriHash21(ix + 1, iy);
  const c = hdriHash21(ix, iy + 1);
  const d = hdriHash21(ix + 1, iy + 1);
  return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
}

function hdriFbm(x: number, y: number): number {
  let val = 0;
  let amp = 0.52;
  let px = x;
  let py = y;
  for (let i = 0; i < 4; i++) {
    val += amp * hdriNoise(px, py);
    const nx = px * 1.62 - py * 1.22 + 7.3;
    const ny = px * 1.22 + py * 1.62 + 3.7;
    px = nx;
    py = ny;
    amp *= 0.5;
  }
  return val;
}

/**
 * Synthesizes a 512x256 equirectangular HDRI DataTexture with realistic multi-octave clouds,
 * deep cobalt sky, warm low-angle sun corona, and dark floor ground bounce for crisp PBR reflections.
 */
function createProceduralHdriTexture(
  sunDir: THREE.Vector3,
  theme: ThemeId,
  floorDef?: FloorStyleDef,
  skyCfg?: EffectiveSkyConfig,
  atmoOverride?: SceneAtmosphereOverride
): THREE.DataTexture {
  const width = 512;
  const height = 256;
  const data = new Float32Array(width * height * 4);
  const atmo = getThemeAtmosphere(theme, floorDef, skyCfg, atmoOverride);

  const tmp = new THREE.Vector3();
  const cZenith = atmo.zenith;
  const cMid = atmo.midSky;
  const cHoriz = atmo.horizon;
  const cGround = atmo.groundBounce;
  const cSun = atmo.sunColor;

  for (let y = 0; y < height; y++) {
    const v = y / (height - 1);
    const phi = (1 - v) * Math.PI;
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);

    for (let x = 0; x < width; x++) {
      const u = x / width;
      const theta = u * Math.PI * 2;
      tmp.set(-Math.cos(theta) * sinPhi, cosPhi, -Math.sin(theta) * sinPhi).normalize();

      const elev = tmp.y;
      let r = 0;
      let g = 0;
      let b = 0;

      if (elev >= 0) {
        const tMid = THREE.MathUtils.smoothstep(elev, 0.0, 0.28);
        const tZen = THREE.MathUtils.smoothstep(elev, 0.22, 0.9);
        const baseR = THREE.MathUtils.lerp(cHoriz.r, cMid.r, tMid);
        const baseG = THREE.MathUtils.lerp(cHoriz.g, cMid.g, tMid);
        const baseB = THREE.MathUtils.lerp(cHoriz.b, cMid.b, tMid);

        const skyMul = (atmo.nightMode > 0.5 ? 0.88 : 2.1) * atmo.skyBrightness;
        r = THREE.MathUtils.lerp(baseR, cZenith.r, tZen) * skyMul;
        g = THREE.MathUtils.lerp(baseG, cZenith.g, tZen) * skyMul;
        b = THREE.MathUtils.lerp(baseB, cZenith.b, tZen) * skyMul;

        if (atmo.showClouds > 0.5 && atmo.cloudAmount > 0.02) {
          // Projected cumulus cloud deck in HDRI so glass reflects authentic bright cloud puffs & blue gaps
          const proj = 1.0 / (elev + 0.11);
          const cx = tmp.x * proj * 0.65;
          const cz = tmp.z * proj * 0.65;
          const cloudDensity = hdriFbm(cx + 3.1, cz - 1.8);
          const cloudLo = THREE.MathUtils.lerp(0.64, 0.28, atmo.cloudAmount);
          const cloudMask =
            THREE.MathUtils.smoothstep(cloudDensity, cloudLo, Math.min(0.95, cloudLo + 0.26)) *
            THREE.MathUtils.smoothstep(elev, 0.03, 0.2) *
            (1.0 - THREE.MathUtils.smoothstep(elev, 0.65, 0.96) * 0.3);
          const cloudBoost = (atmo.nightMode > 0.5 ? 0.45 : 3.4) * atmo.skyBrightness;
          r = THREE.MathUtils.lerp(r, atmo.cloudLit.r * cloudBoost, cloudMask * 0.92);
          g = THREE.MathUtils.lerp(g, atmo.cloudLit.g * cloudBoost, cloudMask * 0.92);
          b = THREE.MathUtils.lerp(b, atmo.cloudLit.b * cloudBoost, cloudMask * 0.92);
        }

        // Soft opposite-sky studio key fill arc for crisp chamfered bevel speculars
        const fillDot = Math.max(0, tmp.x * 0.55 + tmp.y * 0.65 - tmp.z * 0.52);
        const softBounce = Math.pow(fillDot, 5.0) * (atmo.nightMode > 0.5 ? 1.1 : 2.1);
        r += softBounce * 0.72;
        g += softBounce * 0.88;
        b += softBounce * 1.15;
      } else {
        const gMix = THREE.MathUtils.smoothstep(-elev, 0.0, 0.42);
        const horizMul = atmo.nightMode > 0.5 ? 0.45 : atmo.isBoldLook > 0.5 ? 1.0 : 0.75;
        const gMul = atmo.isBoldLook > 0.5 ? 1.0 : 0.55;
        r = THREE.MathUtils.lerp(cHoriz.r * horizMul, cGround.r * gMul, gMix);
        g = THREE.MathUtils.lerp(cHoriz.g * horizMul, cGround.g * gMul, gMix);
        b = THREE.MathUtils.lerp(cHoriz.b * horizMul, cGround.b * gMul, gMix);
      }

      const sunDot = Math.max(0, tmp.dot(sunDir));
      const corona = Math.pow(sunDot, 12.0) * (atmo.nightMode > 0.5 ? 1.2 : 3.6);
      const disc = Math.pow(sunDot, 320.0) * (atmo.nightMode > 0.5 ? 8.0 : 32.0);
      r += (corona + disc) * cSun.r;
      g += (corona + disc) * cSun.g;
      b += (corona + disc) * cSun.b;

      const idx = (y * width + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 1.0;
    }
  }

  const tex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.FloatType);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.colorSpace = THREE.LinearSRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Richer contact AO texture for anchoring pillars to the dark glossy floor.
 */
function createRoundedContactAoTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const outer = ctx.createRadialGradient(128, 128, 22, 128, 128, 124);
  outer.addColorStop(0.0, 'rgba(2, 5, 12, 0.88)');
  outer.addColorStop(0.42, 'rgba(3, 8, 18, 0.54)');
  outer.addColorStop(0.75, 'rgba(4, 10, 22, 0.18)');
  outer.addColorStop(1.0, 'rgba(4, 10, 22, 0.0)');
  ctx.fillStyle = outer;
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = 'rgba(1, 3, 9, 0.72)';
  ctx.beginPath();
  ctx.roundRect(42, 42, 172, 172, 18);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCinematicEnvironment(
  renderer: THREE.WebGLRenderer,
  sunDir: THREE.Vector3,
  theme: ThemeId,
  floorDef?: FloorStyleDef,
  skyCfg?: EffectiveSkyConfig,
  atmoOverride?: SceneAtmosphereOverride
): CinematicEnvironment {
  const atmo = getThemeAtmosphere(theme, floorDef, skyCfg, atmoOverride);

  // 1. Pre-filtered PMREM HDRI Environment Map
  const hdriEq = createProceduralHdriTexture(sunDir, theme, floorDef, skyCfg, atmoOverride);
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  let pmremTarget = pmrem.fromEquirectangular(hdriEq);
  const envMap = pmremTarget.texture;
  hdriEq.dispose();
  pmrem.dispose();

  // 2. Deep Atmospheric Sky Dome with Rich Layered Volumetric Clouds, Stars, Moon, Ringed Planet & Custom Sky
  const skyUniforms = {
    uTime: { value: 0 },
    uSunDir: { value: sunDir.clone().normalize() },
    uZenithColor: { value: atmo.zenith.clone() },
    uMidSkyColor: { value: atmo.midSky.clone() },
    uHorizonColor: { value: atmo.horizon.clone() },
    uCloudLitColor: { value: atmo.cloudLit.clone() },
    uCloudShadeColor: { value: atmo.cloudShade.clone() },
    uSunColor: { value: atmo.sunColor.clone() },
    uNightMode: { value: atmo.nightMode },
    uBoldSky: { value: atmo.isBoldLook },
    uShowClouds: { value: atmo.showClouds },
    uCloudAmount: { value: atmo.cloudAmount },
    uSkyBrightness: { value: atmo.skyBrightness },
    uStarIntensity: { value: atmo.starIntensity },
    uMoonIntensity: { value: atmo.moonIntensity },
    uPlanetIntensity: { value: atmo.planetIntensity },
    uStormIntensity: { value: atmo.stormIntensity },
    uHasCustomTex: { value: 0.0 },
    tCustomSky: { value: null as THREE.Texture | null },
    uBloomExtract: { value: 0.0 },
  };

  const skyGeo = new THREE.SphereGeometry(1800, 48, 32);
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    toneMapped: true,
    vertexShader: /* glsl */ `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uSunDir;
      uniform vec3 uZenithColor;
      uniform vec3 uMidSkyColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uCloudLitColor;
      uniform vec3 uCloudShadeColor;
      uniform vec3 uSunColor;
      uniform float uNightMode;
      uniform float uBoldSky;
      uniform float uShowClouds;
      uniform float uCloudAmount;
      uniform float uSkyBrightness;
      uniform float uStarIntensity;
      uniform float uMoonIntensity;
      uniform float uPlanetIntensity;
      uniform float uStormIntensity;
      uniform float uHasCustomTex;
      uniform sampler2D tCustomSky;
      uniform float uBloomExtract;
      varying vec3 vWorldDir;

      const float PI_VAL = 3.14159265359;

      float hash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float hash31(vec3 p) {
        p = fract(p * vec3(443.897, 441.423, 437.195));
        p += dot(p, p.yzx + 19.19);
        return fract((p.x + p.y) * p.z);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash21(i);
        float b = hash21(i + vec2(1.0, 0.0));
        float c = hash21(i + vec2(0.0, 1.0));
        float d = hash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      float fbm(vec2 p) {
        float val = 0.0;
        float amp = 0.52;
        mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
        for (int i = 0; i < 6; i++) {
          val += amp * noise(p);
          p = rot * p * 2.02 + vec2(11.3, 7.1);
          amp *= 0.5;
        }
        return val;
      }

      float starLayer(vec3 dir, float scale) {
        vec3 p = dir * scale;
        vec3 id = floor(p);
        vec3 f = fract(p) - 0.5;
        float rnd = hash31(id);
        if (rnd < 0.962) return 0.0;
        vec3 offset = (vec3(
          fract(rnd * 17.3),
          fract(rnd * 43.7),
          fract(rnd * 91.1)
        ) - 0.5) * 0.58;
        float dist = length(f - offset);
        float size = mix(0.035, 0.09, fract(rnd * 137.5));
        float sparkle = smoothstep(size, 0.0, dist);
        return sparkle * sparkle * mix(0.45, 1.35, fract(rnd * 211.7));
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float h = clamp(dir.y, -0.2, 1.0);
        float hPos = max(0.0, dir.y);
        float sunDot = max(0.0, dot(dir, normalize(uSunDir)));
        float sunDisc = 0.0;
        vec3 sky;

        if (uHasCustomTex > 0.5) {
          float eqU = atan(dir.z, dir.x) / (2.0 * PI_VAL) + 0.5;
          float eqV = asin(clamp(dir.y, -1.0, 1.0)) / PI_VAL + 0.5;
          sky = texture2D(tCustomSky, vec2(eqU, eqV)).rgb * uSkyBrightness;
          sunDisc = smoothstep(0.9993, 0.99985, sunDot) * 1.4;
        } else {
          // Deep sky zenith transitioning cleanly to soft horizon haze
          float tMid = smoothstep(0.0, 0.22, hPos);
          float tZen = smoothstep(0.16, 0.72, hPos);
          sky = mix(uHorizonColor, uMidSkyColor, tMid);
          sky = mix(sky, uZenithColor, tZen);

          // Procedural Stars + Subtle Galactic Band (Night & Space)
          if (uStarIntensity > 0.01 && dir.y > -0.05) {
            float horizonMask = smoothstep(-0.02, 0.18, dir.y);
            float milky = smoothstep(0.25, 0.9, fbm(dir.xz * 2.8 + vec2(dir.y * 2.1, 4.7)));
            sky += vec3(0.05, 0.08, 0.16) * milky * uStarIntensity * 0.65 * horizonMask;
            float s1 = starLayer(dir, 95.0);
            float s2 = starLayer(dir + vec3(0.37, 0.19, 0.51), 175.0);
            float sTotal = (s1 * 1.15 + s2 * 0.72) * uStarIntensity * horizonMask;
            sky += vec3(0.92, 0.96, 1.0) * sTotal;
          }

          // Warm low-angle side sun disc & subtle atmospheric scatter (skipped on Space / Night moon override)
          float sunVisible = (1.0 - smoothstep(0.2, 0.85, uMoonIntensity)) * (1.0 - smoothstep(0.2, 0.85, uPlanetIntensity));
          float hazeWeight = mix(0.25, 1.0, uShowClouds);
          float sunGlow = pow(sunDot, 7.0) * (uNightMode > 0.5 ? 0.14 : 0.36) * hazeWeight * sunVisible;
          float sunTight = pow(sunDot, 44.0) * (uNightMode > 0.5 ? 0.2 : 0.48) * uShowClouds * sunVisible;
          sunDisc = smoothstep(0.9993, 0.99985, sunDot) * (uNightMode > 0.5 ? 1.2 : 2.8) * max(0.35, uShowClouds) * sunVisible;
          sky += uSunColor * (sunGlow + sunTight + sunDisc);

          // Luminous Moon with subtle craters (Night With Stars and Moon)
          if (uMoonIntensity > 0.01) {
            vec3 moonDir = normalize(vec3(0.32, 0.44, -0.84));
            float mDot = dot(dir, moonDir);
            float mHalo = pow(max(0.0, mDot), 28.0) * 0.38 * uMoonIntensity;
            float mTight = pow(max(0.0, mDot), 220.0) * 0.85 * uMoonIntensity;
            float mDisc = smoothstep(0.9985, 0.9990, mDot);
            if (mDisc > 0.001) {
              vec3 mRight = normalize(cross(vec3(0.0, 1.0, 0.0), moonDir));
              vec3 mUp = normalize(cross(moonDir, mRight));
              vec2 mUv = vec2(dot(dir - moonDir, mRight), dot(dir - moonDir, mUp)) * 38.0;
              float crater = fbm(mUv * 2.4 + vec2(3.1, 1.7));
              float phase = smoothstep(-0.7, 0.4, mUv.x * 0.55 - mUv.y * 0.2 + 0.35);
              vec3 moonSurf = mix(vec3(0.68, 0.74, 0.84), vec3(0.98, 0.99, 1.0), crater * 0.65 + 0.35);
              moonSurf *= mix(0.32, 1.15, phase);
              sky = mix(sky, moonSurf * 1.45, mDisc * uMoonIntensity);
            }
            sky += vec3(0.75, 0.86, 1.0) * (mHalo + mTight);
          }

          // Distant Ringed Planet (Space mode)
          if (uPlanetIntensity > 0.01) {
            vec3 pDir = normalize(vec3(0.38, 0.34, -0.86));
            vec3 pRight = normalize(cross(vec3(0.0, 1.0, 0.0), pDir));
            vec3 pUp = normalize(cross(pDir, pRight));
            vec2 pUv = vec2(dot(dir - pDir, pRight), dot(dir - pDir, pUp));
            float pRad = 0.068;
            float pDist = length(pUv);
            // Tilted ring projection
            float ringTilt = -0.32;
            vec2 rRot = vec2(
              pUv.x * cos(ringTilt) - pUv.y * sin(ringTilt),
              pUv.x * sin(ringTilt) + pUv.y * cos(ringTilt)
            );
            float rEllipse = length(vec2(rRot.x, rRot.y * 3.8));
            float ringMask = smoothstep(pRad * 1.22, pRad * 1.38, rEllipse) * (1.0 - smoothstep(pRad * 2.15, pRad * 2.38, rEllipse));
            float ringBand = 0.65 + 0.35 * sin(rEllipse * 180.0);
            vec3 ringCol = vec3(0.55, 0.72, 0.96) * ringBand;
            bool inFrontOfPlanet = rRot.y < 0.0 || pDist > pRad;

            if (pDist < pRad) {
              float nz = sqrt(max(0.0, 1.0 - (pDist / pRad) * (pDist / pRad)));
              vec3 pNorm = normalize(vec3(pUv / pRad, nz));
              float pLit = clamp(dot(pNorm, normalize(vec3(-0.7, 0.45, 0.55))) * 0.9 + 0.25, 0.06, 1.0);
              float bands = fbm(vec2(pUv.y * 42.0, pUv.x * 8.0));
              vec3 pCol = mix(vec3(0.18, 0.35, 0.68), vec3(0.58, 0.78, 0.98), bands) * pLit;
              float rim = pow(1.0 - nz, 3.0) * 0.48;
              pCol += vec3(0.45, 0.72, 1.0) * rim * pLit;
              sky = pCol * uPlanetIntensity;
            }
            if (ringMask > 0.01 && inFrontOfPlanet) {
              sky = mix(sky, ringCol, ringMask * 0.72 * uPlanetIntensity);
            }
          }

          // 3 to 5 soft sculptural clouds lit warm on sun side (daytime), or full overcast/storm deck
          float cAmt = clamp(uCloudAmount, 0.0, 1.0);
          if (dir.y > 0.01 && uShowClouds > 0.5 && cAmt > 0.01) {
            float planeDist = 1.0 / (dir.y + 0.075);
            vec2 uv = dir.xz * planeDist * 0.48;
            vec2 wind = vec2(uTime * 0.0045, uTime * 0.0018);

            // Sculpted cluster clouds (4 soft cumulus formations spread cleanly above horizon)
            float az = atan(dir.x, -dir.z);
            float el = dir.y;
            float drift = uTime * 0.0022;
            vec2 sunHoriz = normalize(uSunDir.xz + vec2(0.0001));

            float clusterMask = 0.0;
            float clusterLit = 0.0;
            vec4 cSpec[4];
            cSpec[0] = vec4(-0.62 + drift * 0.7, 0.23, 0.30, 0.082);
            cSpec[1] = vec4(-0.14 + drift * 0.5, 0.31, 0.26, 0.068);
            cSpec[2] = vec4( 0.44 + drift * 0.6, 0.20, 0.34, 0.076);
            cSpec[3] = vec4( 1.02 + drift * 0.4, 0.27, 0.28, 0.065);

            for (int k = 0; k < 4; k++) {
              vec2 cPos = cSpec[k].xy;
              vec2 cRad = cSpec[k].zw;
              vec2 d = vec2(mod(az - cPos.x + PI_VAL, 2.0 * PI_VAL) - PI_VAL, el - cPos.y);
              vec2 q = d / cRad;
              float warpN = fbm(vec2(az * 2.6 + float(k) * 3.1 + drift, el * 9.5 + float(k) * 1.7));
              float edgeSoft = warpN - 0.45;
              // Soft rounded top, flatter soft base
              q.y *= (d.y < 0.0 ? 1.45 : 0.92);
              float puffA = length(q + vec2(edgeSoft * 0.45, edgeSoft * 0.22));
              float puffB = length((q - vec2(0.42, -0.06)) * vec2(1.15, 1.25) + vec2(edgeSoft * 0.38, edgeSoft * 0.2));
              float puffC = length((q + vec2(0.38, -0.08)) * vec2(1.2, 1.3) + vec2(edgeSoft * 0.35, edgeSoft * 0.18));
              float distPuff = min(puffA, min(puffB, puffC));
              float m = 1.0 - smoothstep(0.42, 1.06, distPuff);
              // Lit warm on sun-facing side + top of cumulus puff
              vec2 surfDir = normalize(vec2(sin(az), -cos(az)));
              float sideLit = dot(vec2(-d.x, d.y), vec2(-sunHoriz.x, max(0.25, uSunDir.y))) * 1.6;
              float localLit = clamp(0.58 + d.y * 5.2 + sideLit + (warpN - 0.5) * 0.42, 0.0, 1.0);
              clusterMask = max(clusterMask, m);
              clusterLit = mix(clusterLit, localLit, m);
            }

            // Full-sky FBM cloud deck for overcast / stormy / night modes
            vec2 warp = vec2(fbm(uv * 0.9 + wind), fbm(uv * 0.9 - wind + vec2(5.2, 1.3)));
            float baseNoise = fbm(uv + wind + (warp - 0.5) * 0.45);
            float detailNoise = fbm(uv * 2.4 - wind * 1.35 + vec2(4.2, -3.1));
            float density = baseNoise * 0.72 + detailNoise * 0.28;
            vec2 sunStep = sunHoriz * 0.12;
            float litSample = fbm(uv + wind + (warp - 0.5) * 0.45 + sunStep);
            float fbmLit = clamp((density - litSample) * 4.2 + 0.56 - uStormIntensity * 0.2, 0.0, 1.0);
            float amtShift = mix(0.26, -0.26, cAmt);
            float cumulusLo = clamp(mix(0.41, 0.45, uBoldSky) + amtShift, 0.08, 0.85);
            float cumulusHi = clamp(mix(0.69, 0.64, uBoldSky) + amtShift * 0.75, cumulusLo + 0.08, 0.98);
            float fbmCover = smoothstep(cumulusLo, cumulusHi, density);

            float deckBlend = clamp(smoothstep(0.08, 0.35, uStormIntensity) + uNightMode * 0.75 + smoothstep(0.68, 0.95, cAmt) * 0.7, 0.0, 1.0);
            float cloudCover = mix(clusterMask * smoothstep(0.02, 0.42, cAmt), fbmCover, deckBlend);
            float shadowGrad = mix(clusterLit, fbmLit, deckBlend);

            float horizonFade = smoothstep(0.014, 0.14, dir.y) * (1.0 - smoothstep(0.72, 0.98, dir.y) * 0.18);
            float baseOpacity = mix(0.62, 0.94, clamp(cAmt * 0.85 + uStormIntensity * 0.35, 0.0, 1.0));
            float alpha = cloudCover * horizonFade * (uNightMode > 0.5 && uStormIntensity < 0.2 ? 0.55 : baseOpacity);

            vec3 cloudBase = mix(uCloudShadeColor, uCloudLitColor, pow(shadowGrad, 0.78));
            float silverLining = pow(sunDot, 4.5) * (1.0 - cloudCover * 0.35) * 0.26;
            cloudBase += uSunColor * silverLining;

            sky = mix(sky, cloudBase, alpha);
          }

          // Soft luminous atmospheric haze concentrated right along the horizon band
          float distHaze = exp(-max(0.0, h) * mix(14.5, 16.5, uBoldSky)) * (uNightMode > 0.5 ? 0.34 : 0.44) * mix(0.2, 1.0, uShowClouds);
          sky = mix(sky, uHorizonColor * mix(1.06, 1.02, uBoldSky), distHaze);

          if (dir.y < 0.0) {
            sky = mix(sky, uHorizonColor * mix(0.38, 0.76, uBoldSky), smoothstep(0.0, -0.18, dir.y));
          }

          sky *= uSkyBrightness;
        }

        if (uBloomExtract > 0.5) {
          float tightSun = pow(sunDot, 160.0) * 0.45 * uShowClouds;
          vec3 bloomSun = uSunColor * (tightSun + sunDisc);
          gl_FragColor = vec4(bloomSun, 1.0);
        } else {
          gl_FragColor = vec4(sky, 1.0);
        }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  skyMesh.frustumCulled = false;
  skyMesh.renderOrder = -10;

  const contactAoTex = createRoundedContactAoTexture();
  let customTexRef: THREE.Texture | null = null;

  const applyCustomEquirectTexture = (tex: THREE.Texture, targetScene: THREE.Scene) => {
    tex.mapping = THREE.EquirectangularReflectionMapping;
    skyUniforms.tCustomSky.value = tex;
    skyUniforms.uHasCustomTex.value = 1.0;
    if (customTexRef && customTexRef !== tex) {
      customTexRef.dispose();
    }
    customTexRef = tex;

    const p = new THREE.PMREMGenerator(renderer);
    p.compileEquirectangularShader();
    const nextPmrem = p.fromEquirectangular(tex);
    const oldTarget = pmremTarget;
    pmremTarget = nextPmrem;
    targetScene.environment = nextPmrem.texture;
    oldTarget.dispose();
    p.dispose();
  };

  const updateAtmosphere: CinematicEnvironment['updateAtmosphere'] = (params) => {
    skyUniforms.uSunDir.value.copy(params.sunDir).normalize();
    if (params.zenithHex) skyUniforms.uZenithColor.value.set(params.zenithHex);
    if (params.midHex) skyUniforms.uMidSkyColor.value.set(params.midHex);
    if (params.horizonHex) skyUniforms.uHorizonColor.value.set(params.horizonHex);
    if (params.cloudLitHex) skyUniforms.uCloudLitColor.value.set(params.cloudLitHex);
    if (params.cloudShadeHex) skyUniforms.uCloudShadeColor.value.set(params.cloudShadeHex);
    if (params.sunColorHex) skyUniforms.uSunColor.value.set(params.sunColorHex);
    if (typeof params.cloudAmountPct === 'number') {
      const amt = Math.max(0, Math.min(1, params.cloudAmountPct / 100));
      skyUniforms.uCloudAmount.value = amt;
      skyUniforms.uShowClouds.value = amt > 0.005 ? 1.0 : 0.0;
    }
    if (typeof params.stormIntensity === 'number') {
      skyUniforms.uStormIntensity.value = params.stormIntensity;
    }
  };

  return {
    envMap,
    skyMesh,
    skyUniforms,
    applyCustomEquirectTexture,
    updateAtmosphere,
    contactAoTex,
    dispose: () => {
      pmremTarget.dispose();
      if (customTexRef) {
        customTexRef.dispose();
        customTexRef = null;
      }
      skyGeo.dispose();
      skyMat.dispose();
      contactAoTex.dispose();
    },
  };
}
