import { useMemo, useRef, useEffect } from 'react'
import { useFrame } from '@react-three/fiber'
import { Environment, Lightformer } from '@react-three/drei'
import * as THREE from 'three'
import { getSkyboxPreset, SkyboxId } from './skyboxes'
import { Surrounding } from './Surrounding'

const VERTEX_SHADER = /* glsl */ `
varying vec3 vDir;

void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const FRAGMENT_SHADER = /* glsl */ `
precision highp float;

varying vec3 vDir;
uniform float uTime;
uniform int uMode;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float hash13(vec3 p3) {
  p3 = fract(p3 * 0.1031);
  p3 += dot(p3, p3.zyx + 31.32);
  return fract((p3.x + p3.y) * p3.z);
}

vec3 hash33(vec3 p3) {
  p3 = fract(p3 * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yxz + 33.33);
  return fract((p3.xxy + p3.yxx) * p3.zyx);
}

float noise2(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash12(i + vec2(0.0, 0.0)), hash12(i + vec2(1.0, 0.0)), u.x),
    mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  float n000 = hash13(i + vec3(0.0, 0.0, 0.0));
  float n100 = hash13(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash13(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash13(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash13(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash13(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash13(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash13(i + vec3(1.0, 1.0, 1.0));
  float nx00 = mix(n000, n100, u.x);
  float nx10 = mix(n010, n110, u.x);
  float nx01 = mix(n001, n101, u.x);
  float nx11 = mix(n011, n111, u.x);
  float nxy0 = mix(nx00, nx10, u.y);
  float nxy1 = mix(nx01, nx11, u.y);
  return mix(nxy0, nxy1, u.z);
}

float fbm2(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    v += a * noise2(p);
    p = rot * p * 2.04 + vec2(17.1, 31.7);
    a *= 0.5;
  }
  return v;
}

float fbm3(vec3 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise3(p);
    p = p * 2.03 + vec3(13.7, 7.3, 19.1);
    a *= 0.5;
  }
  return v;
}

// Seamless 360-degree mountain ridge height using integer angular harmonics
float ridgeProfile(float az, float phase, float baseH, float amp) {
  float h = 0.0;
  h += 0.48 * sin(2.0 * az + phase * 1.1);
  h += 0.30 * sin(3.0 * az - phase * 0.7 + 1.3);
  h += 0.22 * sin(5.0 * az + phase * 1.9 + 2.1);
  h += 0.14 * sin(8.0 * az - phase * 1.4 + 0.5);
  h += 0.09 * sin(13.0 * az + phase * 2.3);
  h += 0.05 * sin(21.0 * az - phase * 0.9);
  return baseH + amp * (0.5 + 0.45 * h);
}

// Sharp procedural 3D starfield (seamless across sphere, twinkling gently)
vec3 starField(vec3 dir, float scale, float density, float time) {
  vec3 p = dir * scale;
  vec3 cell = floor(p);
  vec3 f = fract(p) - 0.5;
  vec3 rnd = hash33(cell);
  if (rnd.x < density) return vec3(0.0);

  vec3 offset = (rnd - 0.5) * 0.65;
  float d = length(f - offset);
  float size = mix(0.045, 0.115, fract(rnd.y * 17.3));
  float star = smoothstep(size, 0.0, d);
  star = star * star;

  float twinkle = 0.72 + 0.28 * sin(time * (1.2 + rnd.z * 2.4) + rnd.y * 62.83);
  vec3 tint = mix(vec3(0.76, 0.88, 1.0), vec3(1.0, 0.92, 0.80), rnd.z);
  float bright = mix(0.38, 1.30, fract(rnd.x * 43.1));
  return tint * star * twinkle * bright;
}

// Mode 0: Midnight Stars
vec3 renderNight(vec3 dir, float time) {
  float h = dir.y + 0.14;
  float az = atan(dir.z, dir.x + 1e-6);

  vec3 zenith = vec3(0.015, 0.028, 0.068);
  vec3 mid = vec3(0.040, 0.078, 0.150);
  vec3 horizon = vec3(0.098, 0.170, 0.295);
  vec3 col = mix(horizon, mid, smoothstep(0.0, 0.28, max(h, 0.0)));
  col = mix(col, zenith, smoothstep(0.22, 0.85, max(h, 0.0)));

  // Subtle diagonal Milky Way band
  float galDist = abs(dot(dir, normalize(vec3(0.62, 0.42, -0.66))));
  float galBand = exp(-galDist * 4.2) * smoothstep(0.02, 0.28, h);
  float neb = fbm3(dir * 3.8 + vec3(0.0, 0.0, 1.4));
  col += vec3(0.10, 0.15, 0.27) * galBand * smoothstep(0.32, 0.78, neb);

  // Two-layer crisp twinkling stars
  float skyVis = smoothstep(0.01, 0.16, h);
  col += starField(dir, 95.0, 0.962, time) * skyVis;
  col += starField(dir, 175.0, 0.952, time * 0.8) * 0.55 * skyVis;

  // Moon + subtle crater texture + lunar halo
  vec3 moonDir = normalize(vec3(-0.34, 0.16, -0.93));
  float moonDot = max(dot(dir, moonDir), 1e-4);
  float moonDisc = smoothstep(0.9985, 0.9991, moonDot);
  float craters = 0.84 + 0.16 * fbm3(dir * 28.0);
  col += vec3(0.16, 0.25, 0.42) * pow(moonDot, 16.0) * 0.75;
  col += vec3(0.38, 0.50, 0.70) * pow(moonDot, 140.0) * 0.90;
  col = mix(col, vec3(0.94, 0.96, 1.0) * craters, moonDisc);

  // Low dark twilight city/ridge silhouette & distant warm skyline lights
  float ridge = ridgeProfile(az, 1.4, -0.02, 0.065);
  float cityBlock = floor(az * 24.0);
  float blockH = hash12(vec2(cityBlock, 7.3)) * 0.055;
  float skyline = max(ridge, -0.025 + blockH);
  float isGround = smoothstep(skyline + 0.005, skyline - 0.004, h);
  vec3 groundCol = mix(vec3(0.020, 0.028, 0.048), vec3(0.045, 0.068, 0.115), smoothstep(-0.35, skyline, h));
  // Subtle twinkling distant warm city window lights below skyline
  vec2 winGrid = vec2(az * 140.0, h * 180.0);
  vec2 winCell = floor(winGrid);
  vec2 winF = fract(winGrid);
  float winOn = step(0.84, hash12(winCell + vec2(3.1, 9.7)));
  float winBox = step(0.28, winF.x) * step(winF.x, 0.72) * step(0.28, winF.y) * step(winF.y, 0.72);
  float winBand = smoothstep(-0.22, -0.04, h) * smoothstep(skyline - 0.005, skyline - 0.018, h);
  vec3 winColor = mix(vec3(1.0, 0.78, 0.42), vec3(0.76, 0.88, 1.0), hash12(winCell + vec2(11.3, 2.7)));
  groundCol += winColor * winOn * winBox * winBand * 0.45;
  col = mix(col, groundCol, isGround);

  return col;
}

// Mode 1: Alpine Day
vec3 renderDay(vec3 dir, float time) {
  float h = dir.y + 0.14;
  float az = atan(dir.z, dir.x + 1e-6);

  vec3 zenith = vec3(0.085, 0.32, 0.68);
  vec3 mid = vec3(0.28, 0.61, 0.91);
  vec3 horizon = vec3(0.82, 0.92, 0.99);
  vec3 col = mix(horizon, mid, smoothstep(0.0, 0.32, max(h, 0.0)));
  col = mix(col, zenith, smoothstep(0.24, 0.88, max(h, 0.0)));

  // Sun + atmospheric Mie scatter
  vec3 sunDir = normalize(vec3(-0.28, 0.19, -0.94));
  float sunDot = max(dot(dir, sunDir), 1e-4);
  col += vec3(0.28, 0.23, 0.14) * pow(sunDot, 5.0) * 0.55;
  col += vec3(0.95, 0.88, 0.70) * pow(sunDot, 64.0) * 0.72;
  float sunDisc = smoothstep(0.9984, 0.9992, sunDot);
  col = mix(col, vec3(1.0, 0.98, 0.92), sunDisc);

  // Soft drifting volumetric-style cumulus clouds
  if (h > 0.01) {
    vec2 cloudUV = dir.xz / (h + 0.22) * 1.15 + vec2(time * 0.012, time * 0.004);
    float c1 = fbm2(cloudUV);
    float c2 = fbm2(cloudUV * 2.1 - vec2(time * 0.007, 4.2));
    float density = smoothstep(0.43, 0.77, c1 * 0.75 + c2 * 0.32);
    float horizonFade = smoothstep(0.02, 0.20, h) * smoothstep(1.05, 0.55, h);
    density *= horizonFade;
    float sunLit = smoothstep(0.25, 0.78, c1 + 0.14 * sunDot);
    vec3 cloudShade = mix(vec3(0.71, 0.81, 0.92), vec3(1.0, 0.99, 0.96), sunLit);
    col = mix(col, cloudShade, density * 0.82);
  }

  // Far misty blue alpine peaks
  float farRidge = ridgeProfile(az, 0.6, 0.01, 0.095);
  float farMask = smoothstep(farRidge + 0.005, farRidge - 0.004, h);
  vec3 farCol = mix(vec3(0.42, 0.60, 0.76), vec3(0.65, 0.79, 0.90), smoothstep(-0.02, farRidge, h));
  col = mix(col, farCol, farMask);

  // Nearer sunlit rolling hills + meadow ground
  float nearRidge = ridgeProfile(az, 3.2, -0.035, 0.062);
  float nearMask = smoothstep(nearRidge + 0.004, nearRidge - 0.004, h);
  vec3 meadow = mix(vec3(0.14, 0.25, 0.18), vec3(0.28, 0.46, 0.31), smoothstep(-0.55, nearRidge, h));
  vec3 horizDir = normalize(vec3(dir.x, 0.0, dir.z) + vec3(1e-5, 0.0, 0.0));
  vec3 horizSun = normalize(vec3(sunDir.x, 0.0, sunDir.z));
  meadow += vec3(0.06, 0.08, 0.03) * pow(max(dot(horizDir, horizSun), 1e-4), 2.0);
  col = mix(col, meadow, nearMask);

  return col;
}

// Mode 2: Golden Sunset
vec3 renderSunset(vec3 dir, float time) {
  float h = dir.y + 0.14;
  float az = atan(dir.z, dir.x + 1e-6);

  vec3 zenith = vec3(0.09, 0.08, 0.24);
  vec3 upper = vec3(0.32, 0.14, 0.36);
  vec3 mid = vec3(0.75, 0.27, 0.34);
  vec3 lower = vec3(0.95, 0.51, 0.24);
  vec3 horizonGlow = vec3(1.0, 0.84, 0.46);

  float ah = max(h, 0.0);
  vec3 col = mix(horizonGlow, lower, smoothstep(0.0, 0.08, ah));
  col = mix(col, mid, smoothstep(0.06, 0.22, ah));
  col = mix(col, upper, smoothstep(0.20, 0.48, ah));
  col = mix(col, zenith, smoothstep(0.44, 0.88, ah));

  // Low setting sun + wide warm horizon bloom
  vec3 sunDir = normalize(vec3(-0.62, -0.03, -0.78));
  float sunDot = max(dot(dir, sunDir), 1e-4);
  col += vec3(0.65, 0.28, 0.08) * pow(sunDot, 4.0) * smoothstep(-0.08, 0.35, h) * 0.62;
  col += vec3(1.0, 0.72, 0.32) * pow(sunDot, 36.0) * 0.90;
  float sunDisc = smoothstep(0.9978, 0.9988, sunDot) * smoothstep(0.0, 0.03, h);
  col = mix(col, vec3(1.0, 0.96, 0.82), sunDisc);

  // Backlit dramatic sunset cloud ribbons
  if (h > 0.005) {
    vec2 cloudUV = dir.xz / (h + 0.18) * vec2(0.85, 1.35) + vec2(time * 0.008, -time * 0.004);
    float c = fbm2(cloudUV);
    float cDetail = fbm2(cloudUV * 2.4 + vec2(3.1, 8.7));
    float density = smoothstep(0.45, 0.76, c * 0.72 + cDetail * 0.32);
    density *= smoothstep(0.01, 0.15, h) * smoothstep(0.90, 0.38, h);
    vec3 cloudDark = vec3(0.26, 0.14, 0.28);
    vec3 cloudLit = mix(vec3(0.96, 0.45, 0.28), vec3(1.0, 0.85, 0.48), pow(sunDot, 2.0));
    vec3 cloudCol = mix(cloudDark, cloudLit, smoothstep(0.42, 0.78, cDetail + 0.35 * pow(sunDot, 2.5)));
    col = mix(col, cloudCol, density * 0.78);
  }

  // Dark plum horizon ridge
  float ridge = ridgeProfile(az, 2.5, -0.015, 0.052);
  float ridgeMask = smoothstep(ridge + 0.004, ridge - 0.003, h) * smoothstep(-0.015, 0.0, h);
  col = mix(col, vec3(0.11, 0.06, 0.14), ridgeMask);

  // Twilight water surface below horizon with shimmering sun path
  if (h < 0.0) {
    vec3 waterBase = mix(vec3(0.24, 0.13, 0.22), vec3(0.07, 0.04, 0.10), smoothstep(0.0, -0.55, h));
    vec2 waterUV = dir.xz / (abs(h) + 0.08);
    float ripple = fbm2(waterUV * vec2(2.0, 5.5) + vec2(0.0, time * 0.25));
    vec3 reflVec = normalize(vec3(dir.x, -h - 0.14, dir.z) + vec3((ripple - 0.5) * 0.07, 0.0, (ripple - 0.5) * 0.07));
    vec3 baseRefl = normalize(vec3(dir.x, -h - 0.14, dir.z));
    float spec = pow(max(dot(reflVec, sunDir), 1e-4), 40.0);
    float broad = pow(max(dot(baseRefl, sunDir), 1e-4), 6.0);
    vec3 waterCol = waterBase + vec3(0.55, 0.26, 0.14) * broad * 0.45 + vec3(1.0, 0.80, 0.42) * spec * 1.1;
    col = mix(col, waterCol, smoothstep(0.0, -0.018, h));
  }

  return col;
}

// Mode 3: Zen Mist (Misty Forest / Dawn)
vec3 renderForest(vec3 dir, float time) {
  float h = dir.y + 0.14;
  float az = atan(dir.z, dir.x + 1e-6);

  vec3 zenith = vec3(0.28, 0.42, 0.46);
  vec3 mid = vec3(0.54, 0.68, 0.67);
  vec3 horizon = vec3(0.85, 0.89, 0.84);
  vec3 col = mix(horizon, mid, smoothstep(0.0, 0.34, max(h, 0.0)));
  col = mix(col, zenith, smoothstep(0.28, 0.88, max(h, 0.0)));

  // Soft veiled dawn sun glowing through morning mist
  vec3 sunDir = normalize(vec3(-0.32, 0.09, -0.94));
  float sunDot = max(dot(dir, sunDir), 1e-4);
  col += vec3(0.28, 0.24, 0.16) * pow(sunDot, 4.0) * 0.55;
  col += vec3(0.35, 0.32, 0.24) * pow(sunDot, 24.0) * 0.65;

  // High soft morning mist wisps
  if (h > 0.0) {
    vec2 mistUV = dir.xz / (h + 0.32) * 0.9 + vec2(time * 0.006, -time * 0.003);
    float m = fbm2(mistUV);
    float mFade = smoothstep(0.0, 0.22, h) * smoothstep(0.95, 0.42, h);
    col = mix(col, vec3(0.90, 0.93, 0.89), smoothstep(0.45, 0.82, m) * mFade * 0.42);
  }

  // Layer 1: Far misty mountain silhouette
  float r1 = ridgeProfile(az, 0.9, 0.05, 0.105);
  float m1 = smoothstep(r1 + 0.008, r1 - 0.006, h);
  vec3 c1 = mix(vec3(0.54, 0.65, 0.64), vec3(0.72, 0.79, 0.76), smoothstep(r1 - 0.12, r1, h));
  col = mix(col, c1, m1);

  // Layer 2: Mid sage-jade forest ridge
  float r2 = ridgeProfile(az, 2.7, 0.005, 0.082);
  float m2 = smoothstep(r2 + 0.006, r2 - 0.004, h);
  vec3 c2 = mix(vec3(0.27, 0.40, 0.38), vec3(0.45, 0.57, 0.55), smoothstep(r2 - 0.10, r2, h));
  col = mix(col, c2, m2);

  // Layer 3: Near pine treeline silhouette (high-frequency serrated evergreen harmonics)
  float pines = 0.011 * sin(47.0 * az + 0.4) + 0.008 * sin(79.0 * az + 1.8) + 0.005 * sin(127.0 * az);
  float r3 = ridgeProfile(az, 4.8, -0.04, 0.052) + max(pines, 0.0);
  float m3 = smoothstep(r3 + 0.004, r3 - 0.003, h);
  vec3 forestFloor = mix(vec3(0.08, 0.14, 0.12), vec3(0.16, 0.26, 0.23), smoothstep(-0.5, r3, h));
  float valleyMist = exp(-abs(h - (r3 - 0.015)) * 18.0) * 0.22;
  col = mix(col, forestFloor, m3);
  col += vec3(0.75, 0.84, 0.79) * valleyMist * smoothstep(-0.18, 0.05, h);

  return col;
}

// Mode 4: Northern Lights (Aurora Borealis)
vec3 renderAurora(vec3 dir, float time) {
  float h = dir.y + 0.14;
  float az = atan(dir.z, dir.x + 1e-6);

  vec3 zenith = vec3(0.012, 0.032, 0.075);
  vec3 mid = vec3(0.028, 0.082, 0.155);
  vec3 horizon = vec3(0.065, 0.195, 0.275);
  vec3 col = mix(horizon, mid, smoothstep(0.0, 0.30, max(h, 0.0)));
  col = mix(col, zenith, smoothstep(0.24, 0.85, max(h, 0.0)));

  // Starfield
  float skyVis = smoothstep(0.02, 0.16, h);
  vec3 stars = starField(dir, 100.0, 0.962, time) + starField(dir, 180.0, 0.952, time * 0.7) * 0.5;
  col += stars * skyVis;

  // Flowing multi-ribbon Aurora Borealis curtains arching across the sky
  if (h > 0.02) {
    vec2 p = dir.xz / (h + 0.24);
    float t = time * 0.14;

    // Ribbon 1: sweeping emerald-cyan curtain
    float w1 = sin(p.x * 1.15 + t * 1.2 + fbm2(p * 0.65 + vec2(t * 0.4, -t * 0.2)) * 2.5);
    float band1 = exp(-abs(p.y * 0.55 + w1 * 0.50 + 0.85) * 2.8);
    float rays1 = 0.55 + 0.45 * sin(p.x * 8.5 + p.y * 3.5 + t * 2.0 + noise2(p * 3.2) * 3.8);
    float curtain1 = band1 * rays1;

    // Ribbon 2: secondary sweeping cyan-violet veil across opposite sky
    float w2 = cos(p.x * 0.85 - p.y * 0.55 - t * 0.9 + fbm2(p * 0.8 - vec2(t * 0.3, t * 0.5)) * 2.3);
    float band2 = exp(-abs(p.y * 0.55 - p.x * 0.32 + w2 * 0.55 - 0.35) * 2.6);
    float rays2 = 0.50 + 0.50 * sin(p.x * 6.5 - p.y * 5.5 - t * 1.7 + noise2(p * 3.8) * 3.4);
    float curtain2 = band2 * rays2;

    float altMask = smoothstep(0.04, 0.20, h) * smoothstep(1.02, 0.45, h);
    vec3 emerald = vec3(0.14, 0.96, 0.62);
    vec3 cyan = vec3(0.15, 0.86, 0.93);
    vec3 violet = vec3(0.58, 0.26, 0.96);

    vec3 aurCol1 = mix(emerald, cyan, smoothstep(0.15, 0.42, h));
    aurCol1 = mix(aurCol1, violet, smoothstep(0.40, 0.72, h));
    vec3 aurCol2 = mix(cyan, violet, smoothstep(0.16, 0.55, h));

    col += aurCol1 * curtain1 * altMask * 0.90;
    col += aurCol2 * curtain2 * altMask * 0.62;
  }

  // Jagged snow-dusted arctic peaks + icy snowfield
  float peaks = ridgeProfile(az, 1.9, -0.005, 0.092) + 0.015 * abs(sin(11.0 * az + 0.7));
  float mPeak = smoothstep(peaks + 0.005, peaks - 0.004, h);
  float snowRim = smoothstep(peaks - 0.025, peaks, h) * mPeak;
  vec3 peakCol = mix(vec3(0.035, 0.075, 0.125), vec3(0.08, 0.18, 0.24), smoothstep(-0.4, peaks, h));
  peakCol += vec3(0.12, 0.34, 0.36) * snowRim * 0.75;
  col = mix(col, peakCol, mPeak);

  return col;
}

// Mode -1: Bright 360-degree photography studio HDRI (used inside <Environment> for Off mode)
vec3 renderStudioIBL(vec3 dir) {
  float y = dir.y;
  float az = atan(dir.z, dir.x + 1e-6);

  vec3 zenith = vec3(0.88, 0.92, 0.98);
  vec3 horizon = vec3(0.78, 0.82, 0.88);
  vec3 floorCol = vec3(0.32, 0.34, 0.38);

  vec3 col = y >= 0.0
    ? mix(horizon, zenith, smoothstep(0.0, 0.75, y))
    : mix(horizon * 0.72, floorCol, smoothstep(0.0, -0.55, y));

  // Subtle architectural / studio softbox tonal variation around the equator
  // so metallic cylinders show crisp, realistic reflections from every angle
  float eqBand = exp(-abs(y - 0.08) * 3.2);
  float panels = 0.5 + 0.5 * sin(az * 3.0 + 0.7);
  float fine = 0.5 + 0.5 * cos(az * 5.0 - 0.4);
  vec3 warmPanel = vec3(1.0, 0.94, 0.86);
  vec3 coolPanel = vec3(0.84, 0.91, 1.0);
  col += mix(coolPanel, warmPanel, panels) * eqBand * (0.28 + 0.22 * fine);

  // Soft overhead studio softbox glow
  col += vec3(0.32, 0.34, 0.38) * smoothstep(0.45, 0.95, y);

  return col;
}

void main() {
  vec3 dir = normalize(vDir);
  vec3 color;
  if (uMode < 0) {
    color = renderStudioIBL(dir);
  } else if (uMode == 0) {
    color = renderNight(dir, uTime);
  } else if (uMode == 1) {
    color = renderDay(dir, uTime);
  } else if (uMode == 2) {
    color = renderSunset(dir, uTime);
  } else if (uMode == 3) {
    color = renderForest(dir, uTime);
  } else {
    color = renderAurora(dir, uTime);
  }
  gl_FragColor = vec4(color, 1.0);
}
`

function SkyDomeMesh({ shaderIndex, radius = 45, followCamera = true }: {
  shaderIndex: number
  radius?: number
  followCamera?: boolean
}) {
  const meshRef = useRef<THREE.Mesh>(null)
  const material = useMemo(() => {
    return new THREE.ShaderMaterial({
      vertexShader: VERTEX_SHADER,
      fragmentShader: FRAGMENT_SHADER,
      uniforms: {
        uTime: { value: 0 },
        uMode: { value: shaderIndex },
      },
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    })
  }, [])

  useEffect(() => {
    material.uniforms.uMode.value = shaderIndex
  }, [material, shaderIndex])

  useEffect(() => {
    return () => {
      material.dispose()
    }
  }, [material])

  useFrame((state, delta) => {
    if (followCamera) {
      material.uniforms.uTime.value += Math.min(delta, 0.05)
      if (meshRef.current) {
        meshRef.current.position.copy(state.camera.position)
      }
    }
  })

  return (
    <mesh
      ref={meshRef}
      material={material}
      frustumCulled={false}
      renderOrder={-1000}
    >
      <sphereGeometry args={[radius, 64, 48]} />
    </mesh>
  )
}

export function Skybox({ skybox }: { skybox?: SkyboxId | string }) {
  const preset = getSkyboxPreset(skybox)
  const { lighting } = preset

  return (
    <>
      <fog attach="fog" args={[preset.fogColor, preset.fogNear, preset.fogFar]} />

      {/* 360-degree procedural skybox dome (omitted when Skybox is Off) */}
      {preset.hasSkyDome && (
        <SkyDomeMesh shaderIndex={preset.shaderIndex} radius={45} followCamera />
      )}

      {/* Architectural surrounding & ceiling mount (omitted when Skybox is Off) */}
      {preset.hasSurrounding && <Surrounding skybox={preset.id} />}

      {/* Scene lighting matched to the active skybox / studio mode */}
      <ambientLight color={lighting.ambientColor} intensity={lighting.ambientIntensity} />
      <hemisphereLight
        args={[lighting.hemiSky, lighting.hemiGround, lighting.hemiIntensity]}
      />
      <directionalLight
        color={lighting.keyColor}
        position={lighting.keyPosition}
        intensity={lighting.keyIntensity}
        castShadow
      />
      <directionalLight
        color={lighting.rimColor}
        position={lighting.rimPosition}
        intensity={lighting.rimIntensity}
      />

      {/* Offline procedural IBL environment map matching the skybox (or bright studio IBL in Off mode) */}
      <Environment key={preset.id} resolution={256} frames={1}>
        <SkyDomeMesh shaderIndex={preset.shaderIndex} radius={20} followCamera={false} />
        {preset.lightformers.map((lf, idx) => (
          <Lightformer
            key={idx}
            form={lf.form ?? 'rect'}
            color={lf.color}
            intensity={lf.intensity}
            position={lf.position}
            scale={lf.scale}
            target={[0, 0, 0]}
          />
        ))}
      </Environment>
    </>
  )
}
