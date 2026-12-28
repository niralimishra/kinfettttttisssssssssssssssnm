import * as THREE from 'three';
import type { BaseShape } from '../../shared/models';
import { createContactShadowTexture, createPlinthTopTexture } from './textures';

export interface PlinthBuildResult {
  group: THREE.Group;
  topMaterial: THREE.MeshStandardMaterial;
  sideMaterial: THREE.MeshStandardMaterial;
  trimMaterial: THREE.MeshStandardMaterial;
  shadowPlane: THREE.Mesh;
  clampPoint: (x: number, z: number, margin?: number) => [number, number];
  getHeightAt: (x: number, z: number) => number;
  dispose: () => void;
}

const BASE_HEIGHT = 0.42;

/** Deterministic seeded pseudo-random helper returning [0, 1). */
function seededRand(seed: number): number {
  const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/** Smooth 2D grid hash returning [0, 1). */
function hash2(ix: number, iz: number, seed: number): number {
  const h = Math.sin(ix * 127.1 + iz * 311.7 + seed * 74.7) * 43758.5453123;
  return h - Math.floor(h);
}

/** Quintic Hermite smoothstep for C2-continuous organic drifts (no creases). */
function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function smoothValueNoise(x: number, z: number, seed: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = fade(x - ix);
  const fz = fade(z - iz);

  const a = hash2(ix, iz, seed);
  const b = hash2(ix + 1, iz, seed);
  const c = hash2(ix, iz + 1, seed);
  const d = hash2(ix + 1, iz + 1, seed);

  const top = a + (b - a) * fx;
  const bot = c + (d - c) * fx;
  return top + (bot - top) * fz;
}

/** Smooth 4-octave fractional Brownian motion in [0, 1] with richer spatial detail. */
function fbm2(x: number, z: number, seed: number, baseFreq = 0.46): number {
  let value = 0;
  let amp = 0.52;
  let freq = baseFreq;
  let norm = 0;
  for (let i = 0; i < 4; i++) {
    value += smoothValueNoise(x * freq, z * freq, seed + i * 19.3) * amp;
    norm += amp;
    freq *= 2.05;
    amp *= 0.48;
  }
  return value / norm;
}

/** Smooth billow/dome noise peaking across multiple scattered zones in [0, 1]. */
function billowNoise(x: number, z: number, seed: number): number {
  const n1 = smoothValueNoise(x * 0.58 + 7.1, z * 0.58 - 4.3, seed + 51.7);
  const n2 = smoothValueNoise(x * 0.92 - 3.9, z * 0.92 + 6.2, seed + 83.1);
  // Fold around 0.5 so drifts form repeated rolling pillows instead of one slope
  const b1 = 1 - Math.abs(n1 * 2 - 1);
  const b2 = 1 - Math.abs(n2 * 2 - 1);
  return Math.pow(b1 * 0.65 + b2 * 0.35, 1.35);
}

interface DriftConfig {
  seed: number;
  windCos: number;
  windSin: number;
  crossCos: number;
  crossSin: number;
  banks: Array<{ x: number; z: number; r2: number; w: number }>;
  phase: number;
  crossPhase: number;
}

function createDriftConfig(seed: number, size: number): DriftConfig {
  const s = Math.max(0.65, Math.min(1.6, size));
  const windAngle = seededRand(seed + 1.3) * Math.PI * 2;
  const crossAngle = windAngle + Math.PI * 0.45 + (seededRand(seed + 4.2) - 0.5) * 0.35;

  // Spread 5 modest snowbanks across different quadrants using golden-angle spacing
  const baseAng = seededRand(seed + 2.7) * Math.PI * 2;
  const goldenAngle = 2.399963229728653;
  const banks: Array<{ x: number; z: number; r2: number; w: number }> = [];
  for (let i = 0; i < 5; i++) {
    const ang = baseAng + i * goldenAngle + (seededRand(seed + 10 + i * 3.1) - 0.5) * 0.45;
    const dist = (1.15 + seededRand(seed + 20 + i * 2.3) * 2.15) * s;
    const rad = (1.05 + seededRand(seed + 30 + i * 1.9) * 0.55) * s;
    const w = 0.36 + seededRand(seed + 40 + i * 2.7) * 0.28;
    banks.push({
      x: Math.cos(ang) * dist,
      z: Math.sin(ang) * dist,
      r2: rad * rad,
      w,
    });
  }

  return {
    seed,
    windCos: Math.cos(windAngle),
    windSin: Math.sin(windAngle),
    crossCos: Math.cos(crossAngle),
    crossSin: Math.sin(crossAngle),
    banks,
    phase: seededRand(seed + 11.4) * Math.PI * 2,
    crossPhase: seededRand(seed + 17.9) * Math.PI * 2,
  };
}

/**
 * Evaluates natural wind-piled snow terrain with richer multi-octave noise,
 * billowed snow dunes, intersecting drift waves, and evenly spread banks so
 * snow piles up organically across the whole plinth rather than in one clump.
 */
function sampleSnowHeight(
  x: number,
  z: number,
  t: number,
  size: number,
  depth: number,
  cfg: DriftConfig,
): number {
  if (depth <= 0.001 || t >= 1) return 0;
  const invS = 1 / Math.max(0.65, Math.min(1.6, size));
  const nx = x * invS;
  const nz = z * invS;

  const noise = fbm2(nx + 4.3, nz - 2.7, cfg.seed, 0.48);
  const fineNoise = fbm2(nx - 6.1, nz + 5.4, cfg.seed + 131.5, 0.85);
  const billow = billowNoise(nx, nz, cfg.seed);

  // Two gently intersecting domain-warped wind-drift waves for varied peaks & troughs
  const warp = (noise - 0.5) * 2.4 + (fineNoise - 0.5) * 0.9;
  const u = nx * cfg.windCos + nz * cfg.windSin;
  const v = nx * cfg.crossCos + nz * cfg.crossSin;
  const wave1 = Math.pow(0.5 + 0.5 * Math.sin(u * 1.18 + warp + cfg.phase), 1.55);
  const wave2 = Math.pow(0.5 + 0.5 * Math.sin(v * 1.05 - warp * 0.75 + cfg.crossPhase), 1.6);

  // Gentle spread of 5 distributed mounds (no single dominant pile)
  let distributedMounds = 0;
  for (let i = 0; i < cfg.banks.length; i++) {
    const b = cfg.banks[i];
    const d2 = (x - b.x) ** 2 + (z - b.z) ** 2;
    distributedMounds += Math.exp(-d2 / b.r2) * b.w;
  }
  distributedMounds = Math.min(0.85, distributedMounds);

  // Noise & billowed dunes lead the terrain shape across all quadrants
  const sculpted = Math.max(
    0.03,
    noise * 0.52 +
      billow * 0.46 +
      fineNoise * 0.24 +
      wave1 * 0.26 +
      wave2 * 0.2 +
      distributedMounds * 0.34 -
      0.16,
  );

  // Thick pillowed snow cap rising briskly from the rim and curving softly at the edge
  const edgeEnv = Math.pow(Math.max(0, 1 - Math.pow(Math.min(1, t), 3.6)), 0.85);

  return sculpted * edgeEnv * depth * 0.92 * size;
}

/**
 * Computes normalized radial fraction t ∈ [0, 1+] from origin to a closed contour
 * (defined as sampled 2D points around the plinth boundary in XZ).
 */
function buildContourRadialLookup(contour: Array<[number, number]>): (x: number, z: number) => number {
  const bins = contour.length;
  const radii = new Float32Array(bins);
  // Precompute ray distance to boundary along evenly spaced angles
  for (let i = 0; i < bins; i++) {
    const angle = (i / bins) * Math.PI * 2;
    const dx = Math.cos(angle);
    const dz = Math.sin(angle);
    let bestT = 0;
    for (let j = 0; j < contour.length; j++) {
      const [x1, z1] = contour[j];
      const [x2, z2] = contour[(j + 1) % contour.length];
      const ex = x2 - x1;
      const ez = z2 - z1;
      const denom = dx * ez - dz * ex;
      if (Math.abs(denom) < 1e-8) continue;
      const tRay = (x1 * ez - z1 * ex) / denom;
      const uSeg = (x1 * dz - z1 * dx) / denom;
      if (tRay >= 0 && uSeg >= -1e-4 && uSeg <= 1.0001) {
        if (tRay > bestT) bestT = tRay;
      }
    }
    radii[i] = Math.max(0.5, bestT);
  }

  return (x: number, z: number) => {
    const r = Math.hypot(x, z);
    if (r < 1e-5) return 0;
    let ang = Math.atan2(z, x);
    if (ang < 0) ang += Math.PI * 2;
    const fIdx = (ang / (Math.PI * 2)) * bins;
    const i0 = Math.floor(fIdx) % bins;
    const i1 = (i0 + 1) % bins;
    const frac = fIdx - Math.floor(fIdx);
    const maxR = radii[i0] + (radii[i1] - radii[i0]) * frac;
    return Math.min(1, r / Math.max(0.5, maxR));
  };
}

/**
 * Builds a smooth, crack-free concentric-ring sculpted snow blanket matching
 * any closed plinth contour (round, rectangle, square, triangle, hexagon).
 */
function buildSculptedSnowGeometry(params: {
  contour: Array<[number, number]>;
  rings: number;
  size: number;
  snowDepth: number;
  driftCfg: DriftConfig;
  isLight: boolean;
}): THREE.BufferGeometry {
  const { contour, rings, size, snowDepth, driftCfg, isLight } = params;
  const segs = contour.length;

  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const [px, pz] of contour) {
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (pz < minZ) minZ = pz;
    if (pz > maxZ) maxZ = pz;
  }
  const spanX = Math.max(0.1, maxX - minX);
  const spanZ = Math.max(0.1, maxZ - minZ);

  const vertCount = 1 + rings * segs;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const colors = new Float32Array(vertCount * 3);
  const heights = new Float32Array(vertCount);

  let maxH = 0.001;
  // Center vertex (index 0)
  const h0 = sampleSnowHeight(0, 0, 0, size, snowDepth, driftCfg);
  heights[0] = h0;
  maxH = Math.max(maxH, h0);
  positions[0] = 0;
  positions[1] = h0;
  positions[2] = 0;
  uvs[0] = (0 - minX) / spanX;
  uvs[1] = (0 - minZ) / spanZ;

  // Concentric rings from inner (r = 1/rings) to exact perimeter (r = 1)
  let ptr = 1;
  for (let r = 1; r <= rings; r++) {
    const t = r / rings;
    // Slight non-linear clustering near outer edge for silky curved snow lip
    const radialT = r === rings ? 1 : Math.pow(t, 0.92);
    for (let s = 0; s < segs; s++) {
      const [bx, bz] = contour[s];
      const vx = bx * radialT;
      const vz = bz * radialT;
      const vy = sampleSnowHeight(vx, vz, radialT, size, snowDepth, driftCfg);
      heights[ptr] = vy;
      if (vy > maxH) maxH = vy;

      positions[ptr * 3] = vx;
      positions[ptr * 3 + 1] = vy;
      positions[ptr * 3 + 2] = vz;

      uvs[ptr * 2] = (vx - minX) / spanX;
      uvs[ptr * 2 + 1] = (vz - minZ) / spanZ;
      ptr++;
    }
  }

  // Clear ambient-occlusion style shading: cool icy-blue troughs, bright sunlit snow crests
  const lowColor = new THREE.Color(isLight ? '#8ea9c4' : '#a4bfd4');
  const highColor = new THREE.Color('#ffffff');
  const tmpColor = new THREE.Color();
  for (let i = 0; i < vertCount; i++) {
    const shadeT = snowDepth <= 0.001 ? 0.92 : Math.min(1, heights[i] / maxH);
    tmpColor.copy(lowColor).lerp(highColor, Math.pow(shadeT, 0.85));
    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  // Winding order: CCW when viewed from +Y so normals point upward
  const indices: number[] = [];
  // Inner fan
  for (let s = 0; s < segs; s++) {
    const next = (s + 1) % segs;
    indices.push(0, 1 + next, 1 + s);
  }
  // Outer ring quads
  for (let r = 1; r < rings; r++) {
    const rowCurr = 1 + (r - 1) * segs;
    const rowNext = 1 + r * segs;
    for (let s = 0; s < segs; s++) {
      const sNext = (s + 1) % segs;
      const a = rowCurr + s;
      const b = rowCurr + sNext;
      const c = rowNext + s;
      const d = rowNext + sNext;
      indices.push(a, b, d);
      indices.push(a, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  return geo;
}

/**
 * Generates rounded 2D THREE.Shape profiles for Rectangle, Square, Triangle, and Hexagon plinths.
 */
function createRoundedPolygonShape(points: Array<[number, number]>, cornerRadius: number): THREE.Shape {
  const shape = new THREE.Shape();
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const prev = points[(i - 1 + n) % n];
    const curr = points[i];
    const next = points[(i + 1) % n];

    const v1x = prev[0] - curr[0];
    const v1y = prev[1] - curr[1];
    const l1 = Math.hypot(v1x, v1y) || 1;
    const v2x = next[0] - curr[0];
    const v2y = next[1] - curr[1];
    const l2 = Math.hypot(v2x, v2y) || 1;

    const r = Math.min(cornerRadius, l1 * 0.35, l2 * 0.35);
    const p1x = curr[0] + (v1x / l1) * r;
    const p1y = curr[1] + (v1y / l1) * r;
    const p2x = curr[0] + (v2x / l2) * r;
    const p2y = curr[1] + (v2y / l2) * r;

    if (i === 0) shape.moveTo(p1x, p1y);
    else shape.lineTo(p1x, p1y);
    shape.quadraticCurveTo(curr[0], curr[1], p2x, p2y);
  }
  shape.closePath();
  return shape;
}

function getPolygonPoints(shape: BaseShape, size: number): Array<[number, number]> {
  const s = Math.max(0.65, Math.min(1.6, size));
  if (shape === 'rectangle') {
    const hw = 5.4 * s;
    const hd = 3.55 * s;
    return [
      [-hw, -hd],
      [hw, -hd],
      [hw, hd],
      [-hw, hd],
    ];
  }
  if (shape === 'square') {
    const h = 4.25 * s;
    return [
      [-h, -h],
      [h, -h],
      [h, h],
      [-h, h],
    ];
  }
  if (shape === 'triangle') {
    const r = 5.65 * s;
    const pts: Array<[number, number]> = [];
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3 - Math.PI / 2;
      pts.push([Math.cos(a) * r, Math.sin(a) * r + 0.35 * s]);
    }
    return pts;
  }
  if (shape === 'hexagon') {
    const r = 4.85 * s;
    const pts: Array<[number, number]> = [];
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      pts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    return pts;
  }
  return [];
}

function signedArea(pts: Array<[number, number]>): number {
  let sum = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[(i + 1) % pts.length];
    sum += x1 * y2 - x2 * y1;
  }
  return sum / 2;
}

function pointInPolygon(x: number, z: number, poly: Array<[number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    const intersect = yi > z !== yj > z && x < ((xj - xi) * (z - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function buildDioramaPlinth(params: {
  shape: BaseShape;
  size: number;
  sideColor: string;
  topColor?: string;
  isLight: boolean;
  maxAnisotropy: number;
  snowSeed?: number;
  snowDepth?: number;
}): PlinthBuildResult {
  const {
    shape,
    size,
    sideColor,
    topColor,
    isLight,
    maxAnisotropy,
    snowSeed = 42,
    snowDepth = 0.85,
  } = params;
  const s = Math.max(0.65, Math.min(1.6, size));
  const clampedDepth = Math.max(0, Math.min(1.5, snowDepth));
  const driftCfg = createDriftConfig(snowSeed, s);

  const group = new THREE.Group();

  const plinthTopTex = createPlinthTopTexture(isLight);
  plinthTopTex.anisotropy = maxAnisotropy;

  const topMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(topColor || '#ffffff'),
    map: plinthTopTex,
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.0,
  });

  const flatDeckMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(topColor || '#eef5f7'),
    roughness: 0.9,
    metalness: 0.0,
  });

  const sideMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color(sideColor),
    roughness: 0.78,
    metalness: 0.06,
  });

  const trimMaterial = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#eed49f'),
    roughness: 0.34,
    metalness: 0.58,
  });

  let clampPoint: (x: number, z: number, margin?: number) => [number, number];
  let getHeightAt: (x: number, z: number) => number;
  let shadowScaleX = 13.5 * s;
  let shadowScaleZ = 13.5 * s;

  if (shape === 'round') {
    const radius = 4.6 * s;
    const baseMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radius, radius + 0.18 * s, BASE_HEIGHT, 64),
      [sideMaterial, flatDeckMaterial, sideMaterial],
    );
    baseMesh.position.y = -BASE_HEIGHT / 2;
    baseMesh.receiveShadow = true;
    group.add(baseMesh);

    // Build CCW contour around the cylinder top for the natural snow blanket
    const segs = 140;
    const contour: Array<[number, number]> = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      contour.push([Math.cos(a) * radius, Math.sin(a) * radius]);
    }

    const snowGeo = buildSculptedSnowGeometry({
      contour,
      rings: 38,
      size: s,
      snowDepth: clampedDepth,
      driftCfg,
      isLight,
    });
    const snowMesh = new THREE.Mesh(snowGeo, topMaterial);
    snowMesh.position.y = 0.002;
    snowMesh.receiveShadow = true;
    snowMesh.castShadow = true;
    group.add(snowMesh);

    const trimRing = new THREE.Mesh(
      new THREE.TorusGeometry(radius + 0.015, 0.048, 10, 72),
      trimMaterial,
    );
    trimRing.rotation.x = Math.PI / 2;
    trimRing.position.y = -0.025;
    group.add(trimRing);

    clampPoint = (x: number, z: number, margin = 0.55) => {
      const maxR = Math.max(0.8, radius - margin);
      const r = Math.hypot(x, z);
      if (r <= maxR) return [x, z];
      return [(x / r) * maxR, (z / r) * maxR];
    };

    getHeightAt = (x: number, z: number) => {
      const t = Math.min(1, Math.hypot(x, z) / radius);
      return sampleSnowHeight(x, z, t, s, clampedDepth, driftCfg);
    };
  } else {
    const pts = getPolygonPoints(shape, s);
    const orderedPts = signedArea(pts) < 0 ? [...pts].reverse() : pts;
    const cornerRadius = shape === 'triangle' ? 0.65 * s : 0.42 * s;

    const flippedPts = orderedPts.map(([px, pz]) => [px, -pz] as [number, number]);
    const flippedShape = createRoundedPolygonShape(
      signedArea(flippedPts) < 0 ? [...flippedPts].reverse() : flippedPts,
      cornerRadius,
    );

    const sideGeo = new THREE.ExtrudeGeometry(flippedShape, {
      depth: BASE_HEIGHT,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.06,
      bevelSegments: 2,
      curveSegments: 16,
    });
    sideGeo.rotateX(-Math.PI / 2);
    sideGeo.translate(0, -BASE_HEIGHT - 0.06, 0);

    const sideMesh = new THREE.Mesh(sideGeo, sideMaterial);
    sideMesh.receiveShadow = true;
    group.add(sideMesh);

    // Dense CCW contour mapped to XZ plane (rotate -PI/2 maps (x, y) -> (x, 0, -y))
    const rawContour = flippedShape
      .getSpacedPoints(140)
      .slice(0, -1)
      .map((p) => [p.x, -p.y] as [number, number]);
    // Ensure increasing atan2(z, x) winding (signedArea > 0 in XZ) so normals point upward (+Y)
    const contour = signedArea(rawContour) > 0 ? rawContour : [...rawContour].reverse();

    // Sculpted natural snow-drift blanket flush with outer rim
    const snowGeo = buildSculptedSnowGeometry({
      contour,
      rings: 38,
      size: s,
      snowDepth: clampedDepth,
      driftCfg,
      isLight,
    });
    const snowMesh = new THREE.Mesh(snowGeo, topMaterial);
    snowMesh.position.y = 0.002;
    snowMesh.receiveShadow = true;
    snowMesh.castShadow = true;
    group.add(snowMesh);

    // Metallic rim outline using TubeGeometry around the top lip
    const outlinePts = flippedShape.getPoints(32).map((p) => new THREE.Vector3(p.x, -0.02, -p.y));
    const curve = new THREE.CatmullRomCurve3(outlinePts, true);
    const rimMesh = new THREE.Mesh(
      new THREE.TubeGeometry(curve, Math.max(40, shape === 'hexagon' ? 48 : 64), 0.045, 8, true),
      trimMaterial,
    );
    group.add(rimMesh);

    const lookupT = buildContourRadialLookup(contour);
    getHeightAt = (x: number, z: number) => {
      const t = lookupT(x, z);
      return sampleSnowHeight(x, z, t, s, clampedDepth, driftCfg);
    };

    if (shape === 'rectangle') {
      shadowScaleX = 15.6 * s;
      shadowScaleZ = 10.6 * s;
      clampPoint = (x: number, z: number, margin = 0.55) => {
        const hw = Math.max(1.0, 5.4 * s - margin);
        const hd = Math.max(0.8, 3.55 * s - margin);
        return [Math.max(-hw, Math.min(hw, x)), Math.max(-hd, Math.min(hd, z))];
      };
    } else if (shape === 'square') {
      shadowScaleX = 12.6 * s;
      shadowScaleZ = 12.6 * s;
      clampPoint = (x: number, z: number, margin = 0.55) => {
        const h = Math.max(1.0, 4.25 * s - margin);
        return [Math.max(-h, Math.min(h, x)), Math.max(-h, Math.min(h, z))];
      };
    } else {
      shadowScaleX = (shape === 'triangle' ? 14.5 : 13.8) * s;
      shadowScaleZ = (shape === 'triangle' ? 14.2 : 13.8) * s;
      const innerPts = getPolygonPoints(shape, s * 0.85);
      clampPoint = (x: number, z: number) => {
        if (pointInPolygon(x, z, innerPts)) return [x, z];
        let lo = 0;
        let hi = 1;
        for (let iter = 0; iter < 10; iter++) {
          const mid = (lo + hi) / 2;
          if (pointInPolygon(x * mid, z * mid, innerPts)) lo = mid;
          else hi = mid;
        }
        return [x * lo, z * lo];
      };
    }
  }

  // Contact shadow plane beneath plinth
  const contactTex = createContactShadowTexture();
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(shadowScaleX, shadowScaleZ),
    new THREE.MeshBasicMaterial({
      map: contactTex,
      transparent: true,
      depthWrite: false,
      opacity: isLight ? 0.36 : 0.62,
    }),
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = -BASE_HEIGHT - 0.1;
  group.add(shadowPlane);

  const dispose = () => {
    plinthTopTex.dispose();
    contactTex.dispose();
    topMaterial.dispose();
    flatDeckMaterial.dispose();
    sideMaterial.dispose();
    trimMaterial.dispose();
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (obj === shadowPlane && obj.material instanceof THREE.Material) {
          obj.material.dispose();
        }
      }
    });
  };

  return {
    group,
    topMaterial,
    sideMaterial,
    trimMaterial,
    shadowPlane,
    clampPoint,
    getHeightAt,
    dispose,
  };
}

