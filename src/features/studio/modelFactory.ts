import * as THREE from 'three';
import type { ModelType, ObjectShapeStyle } from '../../shared/models';
import { buildFestivalModel } from './festivalModels';

function enableShadows(group: THREE.Group) {
  group.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
}

function makeMat(
  color: string | number,
  roughness = 0.75,
  metalness = 0.05,
  tintRole?: 'primary' | 'secondary',
  extras?: Partial<THREE.MeshStandardMaterialParameters>,
): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(color),
    roughness,
    metalness,
    ...extras,
  });
  if (tintRole) {
    mat.userData.tintRole = tintRole;
  }
  return mat;
}

/**
 * Grounds a Three.js Group so its bounding box bottom rests strictly at local y = 0.
 */
function groundGroupToZero(group: THREE.Group) {
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  if (!box.isEmpty()) {
    group.children.forEach((child) => {
      child.position.y -= box.min.y;
    });
  }
}

/**
 * Applies object-level silhouette shaping (Classic / Soft Rounded / Tall / Wide / Faceted).
 */
function applyShapeStyle(group: THREE.Group, shapeStyle: ObjectShapeStyle = 'classic') {
  if (shapeStyle === 'classic') return;

  if (shapeStyle === 'tall') {
    group.children.forEach((child) => {
      child.scale.set(child.scale.x * 0.82, child.scale.y * 1.32, child.scale.z * 0.82);
      child.position.set(child.position.x * 0.82, child.position.y * 1.32, child.position.z * 0.82);
    });
  } else if (shapeStyle === 'wide') {
    group.children.forEach((child) => {
      child.scale.set(child.scale.x * 1.28, child.scale.y * 0.76, child.scale.z * 1.28);
      child.position.set(child.position.x * 1.28, child.position.y * 0.76, child.position.z * 1.28);
    });
  } else if (shapeStyle === 'rounded') {
    group.children.forEach((child) => {
      child.scale.set(child.scale.x * 1.08, child.scale.y * 0.94, child.scale.z * 1.08);
    });
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
        obj.material.roughness = Math.min(0.95, obj.material.roughness + 0.14);
        obj.material.flatShading = false;
        obj.material.needsUpdate = true;
      }
    });
  } else if (shapeStyle === 'faceted') {
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
        obj.material.flatShading = true;
        obj.material.roughness = Math.max(0.18, obj.material.roughness - 0.15);
        obj.material.needsUpdate = true;
      }
    });
  }
}

export function applyObjectColors(
  group: THREE.Group,
  primaryColor: string,
  secondaryColor?: string,
) {
  group.traverse((child) => {
    if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshStandardMaterial) {
      if (child.material.userData.tintRole === 'primary') {
        child.material.color.set(primaryColor);
      } else if (child.material.userData.tintRole === 'secondary' && secondaryColor) {
        child.material.color.set(secondaryColor);
      }
    }
  });
}

/* ---------------- Festive & Seasonal ---------------- */

function buildChristmasTree(primary: string, secondary: string): THREE.Group {
  const g = new THREE.Group();
  const stand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.34, 0.1, 16),
    makeMat('#6e4b3a', 0.85, 0.05),
  );
  stand.position.y = 0.05;
  g.add(stand);

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.15, 0.52, 12),
    makeMat('#7c5540', 0.9, 0.02),
  );
  trunk.position.y = 0.32;
  g.add(trunk);

  const foliageMat = makeMat(primary, 0.82, 0.03, 'primary');
  const snowMat = makeMat('#cad3f5', 0.95, 0.0);
  [
    { y: 0.92, r: 0.82, h: 0.95 },
    { y: 1.48, r: 0.64, h: 0.82 },
    { y: 1.98, r: 0.44, h: 0.68 },
  ].forEach((tier, i) => {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(tier.r, tier.h, 12), foliageMat);
    cone.position.y = tier.y;
    cone.rotation.y = i * 0.4;
    g.add(cone);

    const rim = new THREE.Mesh(new THREE.TorusGeometry(tier.r * 0.72, 0.035, 8, 16), snowMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = tier.y - tier.h * 0.34;
    g.add(rim);
  });

  const ornamentMat = makeMat(secondary, 0.25, 0.65, 'secondary');
  const lightMat = makeMat('#eed49f', 0.3, 0.1, undefined, {
    emissive: new THREE.Color('#f5a97f'),
    emissiveIntensity: 1.4,
  });
  (
    [
      [0.52, 0.72, 0.32, true],
      [-0.48, 0.76, 0.36, false],
      [0.12, 0.68, -0.58, true],
      [-0.3, 1.24, 0.38, true],
      [0.36, 1.28, -0.26, false],
      [-0.34, 1.22, -0.3, true],
      [0.2, 1.76, 0.22, true],
      [-0.22, 1.78, -0.14, false],
    ] as Array<[number, number, number, boolean]>
  ).forEach(([x, y, z, isOrb]) => {
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(isOrb ? 0.08 : 0.045, 12, 12),
      isOrb ? ornamentMat : lightMat,
    );
    bulb.position.set(x, y, z);
    g.add(bulb);
  });

  const starShape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? 0.22 : 0.095;
    const angle = (i * Math.PI) / 5 + Math.PI / 2;
    if (i === 0) starShape.moveTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
    else starShape.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
  }
  starShape.closePath();
  const starGeo = new THREE.ExtrudeGeometry(starShape, {
    depth: 0.06,
    bevelEnabled: true,
    bevelSize: 0.015,
    bevelThickness: 0.015,
    bevelSegments: 2,
  });
  starGeo.center();
  const star = new THREE.Mesh(
    starGeo,
    makeMat('#eed49f', 0.25, 0.85, undefined, {
      emissive: new THREE.Color('#eed49f'),
      emissiveIntensity: 0.55,
    }),
  );
  star.position.y = 2.42;
  g.add(star);
  return g;
}

function buildRegularTree(primary: string, secondary: string): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.2, 1.15, 12),
    makeMat('#85604b', 0.9, 0.04),
  );
  trunk.position.y = 0.575;
  g.add(trunk);

  const canopyMat = makeMat(primary, 0.82, 0.02, 'primary');
  (
    [
      [0, 1.48, 0, 0.68],
      [0.42, 1.28, 0.24, 0.45],
      [-0.38, 1.32, -0.22, 0.46],
      [0.12, 1.88, -0.1, 0.42],
    ] as Array<[number, number, number, number]>
  ).forEach(([x, y, z, r]) => {
    const s = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), canopyMat);
    s.position.set(x, y, z);
    g.add(s);
  });

  const accentMat = makeMat(secondary, 0.6, 0.08, 'secondary');
  [
    [0.46, 1.45, 0.42],
    [-0.44, 1.48, -0.05],
    [0.18, 1.92, 0.28],
    [-0.12, 1.22, 0.46],
  ].forEach(([x, y, z]) => {
    const d = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), accentMat);
    d.position.set(x, y, z);
    g.add(d);
  });
  return g;
}

function buildGiftBox(primary: string, secondary: string): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = makeMat(primary, 0.68, 0.08, 'primary');
  const ribbonMat = makeMat(secondary, 0.34, 0.25, 'secondary');

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.62, 0.76), bodyMat);
  base.position.y = 0.31;
  g.add(base);

  const lid = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.16, 0.84), bodyMat);
  lid.position.y = 0.66;
  g.add(lid);

  const ribX = new THREE.Mesh(new THREE.BoxGeometry(0.87, 0.76, 0.13), ribbonMat);
  ribX.position.y = 0.38;
  g.add(ribX);

  const ribZ = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.76, 0.87), ribbonMat);
  ribZ.position.y = 0.38;
  g.add(ribZ);

  [-1, 1].forEach((dir) => {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.045, 10, 20), ribbonMat);
    loop.position.set(dir * 0.16, 0.82, 0);
    loop.rotation.z = dir * 0.45;
    loop.rotation.y = 0.25;
    g.add(loop);
  });
  const knot = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 10), ribbonMat);
  knot.position.y = 0.78;
  g.add(knot);
  return g;
}

function buildSnowman(primary: string, secondary: string): THREE.Group {
  const g = new THREE.Group();
  const snowMat = makeMat(primary, 0.92, 0.0, 'primary');
  const scarfMat = makeMat(secondary, 0.82, 0.04, 'secondary');
  const darkMat = makeMat('#24273a', 0.45, 0.15);

  const bottom = new THREE.Mesh(new THREE.SphereGeometry(0.46, 18, 16), snowMat);
  bottom.position.y = 0.42;
  g.add(bottom);
  const torso = new THREE.Mesh(new THREE.SphereGeometry(0.34, 18, 16), snowMat);
  torso.position.y = 0.98;
  g.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 16), snowMat);
  head.position.y = 1.44;
  g.add(head);

  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.055, 10, 20), scarfMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 1.24;
  g.add(scarf);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.34, 0.045), scarfMat);
  tail.position.set(0.18, 1.07, 0.18);
  tail.rotation.z = -0.22;
  tail.rotation.x = -0.25;
  g.add(tail);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.22, 10), makeMat('#f5a97f', 0.72));
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 1.43, 0.29);
  g.add(nose);

  [-0.08, 0.08].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), darkMat);
    eye.position.set(ex, 1.5, 0.21);
    g.add(eye);
  });
  [1.06, 0.92].forEach((by) => {
    const btn = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), darkMat);
    btn.position.set(0, by, 0.32);
    g.add(btn);
  });

  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 18), darkMat);
  brim.position.y = 1.65;
  g.add(brim);
  const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.185, 0.185, 0.06, 16), scarfMat);
  hatBand.position.y = 1.71;
  g.add(hatBand);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.18, 0.28, 16), darkMat);
  crown.position.y = 1.84;
  g.add(crown);

  const twigMat = makeMat('#6e4b3a', 0.92);
  [-1, 1].forEach((dir) => {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.03, 0.56, 8), twigMat);
    arm.position.set(dir * 0.48, 1.05, 0);
    arm.rotation.z = dir * -1.05;
    g.add(arm);
  });
  return g;
}

function buildWreath(primary: string, secondary: string): THREE.Group {
  const g = new THREE.Group();
  const woodMat = makeMat('#7a5642', 0.85);
  const foliageMat = makeMat(primary, 0.82, 0.04, 'primary');
  const bowMat = makeMat(secondary, 0.35, 0.22, 'secondary');

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.08, 0.38), woodMat);
  base.position.y = 0.04;
  g.add(base);
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.95, 10), woodMat);
  post.position.y = 0.52;
  g.add(post);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.12, 12, 24), foliageMat);
  ring.position.y = 0.92;
  g.add(ring);

  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const berry = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), bowMat);
    berry.position.set(Math.cos(a) * 0.42, 0.92 + Math.sin(a) * 0.42, 0.12);
    g.add(berry);
  }
  [-1, 1].forEach((dir) => {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.03, 8, 16), bowMat);
    loop.position.set(dir * 0.1, 1.32, 0.12);
    loop.rotation.z = dir * 0.35;
    g.add(loop);
  });
  return g;
}

/* ---------------- Celebration & Birthday ---------------- */

function buildBirthdayCake(primary: string, secondary: string): THREE.Group {
  const g = new THREE.Group();
  const plateMat = makeMat('#cad3f5', 0.32, 0.2);
  const frostMat = makeMat(primary, 0.65, 0.04, 'primary');
  const creamMat = makeMat(secondary, 0.48, 0.05, 'secondary');

  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.62, 0.06, 28), plateMat);
  plate.position.y = 0.03;
  g.add(plate);

  const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.58, 0.42, 24), frostMat);
  tier1.position.y = 0.27;
  g.add(tier1);

  const rim1 = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.05, 8, 24), creamMat);
  rim1.rotation.x = Math.PI / 2;
  rim1.position.y = 0.47;
  g.add(rim1);

  const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.4, 0.36, 24), frostMat);
  tier2.position.y = 0.66;
  g.add(tier2);

  const rim2 = new THREE.Mesh(new THREE.TorusGeometry(0.37, 0.045, 8, 24), creamMat);
  rim2.rotation.x = Math.PI / 2;
  rim2.position.y = 0.84;
  g.add(rim2);

  // 5 candles with warm flames
  const flameMat = makeMat('#eed49f', 0.2, 0.0, undefined, {
    emissive: new THREE.Color('#f5a97f'),
    emissiveIntensity: 1.7,
  });
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const r = i === 0 ? 0 : 0.2;
    const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.26, 8), creamMat);
    candle.position.set(Math.cos(a) * r, 0.97, Math.sin(a) * r);
    g.add(candle);

    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.1, 6), flameMat);
    flame.position.set(Math.cos(a) * r, 1.15, Math.sin(a) * r);
    g.add(flame);
  }
  return g;
}

function buildCupcake(primary: string, secondary: string): THREE.Group {
  const g = new THREE.Group();
  const wrapper = new THREE.Mesh(
    new THREE.CylinderGeometry(0.36, 0.25, 0.36, 16),
    makeMat('#f5a97f', 0.85, 0.02),
  );
  wrapper.position.y = 0.18;
  g.add(wrapper);

  const frostMat = makeMat(primary, 0.62, 0.04, 'primary');
  const swirl1 = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.11, 10, 20), frostMat);
  swirl1.rotation.x = Math.PI / 2;
  swirl1.position.y = 0.42;
  g.add(swirl1);

  const swirl2 = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.09, 10, 18), frostMat);
  swirl2.rotation.x = Math.PI / 2;
  swirl2.position.y = 0.56;
  g.add(swirl2);

  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.2, 12), frostMat);
  tip.position.y = 0.7;
  g.add(tip);

  const cherry = new THREE.Mesh(
    new THREE.SphereGeometry(0.085, 14, 14),
    makeMat(secondary, 0.2, 0.15, 'secondary'),
  );
  cherry.position.set(0.02, 0.82, 0.02);
  g.add(cherry);

  return g;
}

function buildBalloonBouquet(primary: string, secondary: string): THREE.Group {
  const g = new THREE.Group();
  const baseWeight = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.22, 0.16, 14),
    makeMat('#eed49f', 0.35, 0.6),
  );
  baseWeight.position.y = 0.08;
  g.add(baseWeight);

  const bMat1 = makeMat(primary, 0.22, 0.12, 'primary');
  const bMat2 = makeMat(secondary, 0.22, 0.12, 'secondary');
  const stringMat = makeMat('#cad3f5', 0.6, 0.1);

  const balloons: Array<[number, number, number, boolean, number]> = [
    [0, 1.85, 0, true, 0.34],
    [-0.36, 1.58, 0.18, false, 0.29],
    [0.36, 1.62, -0.14, false, 0.3],
    [0.14, 1.48, 0.32, true, 0.26],
    [-0.2, 1.45, -0.32, true, 0.26],
  ];
  balloons.forEach(([x, y, z, usePrimary, r]) => {
    const orb = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 16), usePrimary ? bMat1 : bMat2);
    orb.position.set(x, y, z);
    orb.scale.set(0.92, 1.12, 0.92);
    g.add(orb);

    const knot = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.07, 8), usePrimary ? bMat1 : bMat2);
    knot.position.set(x, y - r * 1.14, z);
    g.add(knot);

    const curve = new THREE.LineCurve3(
      new THREE.Vector3(0, 0.16, 0),
      new THREE.Vector3(x, y - r * 1.15, z),
    );
    const str = new THREE.Mesh(new THREE.TubeGeometry(curve, 4, 0.01, 6, false), stringMat);
    g.add(str);
  });
  return g;
}

function buildFlowerBouquet(primary: string, secondary: string): THREE.Group {
  const g = new THREE.Group();
  const wrap = new THREE.Mesh(
    new THREE.ConeGeometry(0.46, 0.95, 16, 1, false),
    makeMat(secondary, 0.85, 0.02, 'secondary'),
  );
  wrap.rotation.x = Math.PI;
  wrap.position.y = 0.56;
  g.add(wrap);

  const ribbon = new THREE.Mesh(
    new THREE.TorusGeometry(0.18, 0.04, 8, 16),
    makeMat(primary, 0.38, 0.2, 'primary'),
  );
  ribbon.rotation.x = Math.PI / 2;
  ribbon.position.y = 0.42;
  g.add(ribbon);

  const leafMat = makeMat('#a6da95', 0.8, 0.02);
  const flowerMat = makeMat(primary, 0.55, 0.05, 'primary');
  const centerMat = makeMat('#eed49f', 0.5, 0.1);

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.34, 6), leafMat);
    leaf.position.set(Math.cos(a) * 0.32, 1.05, Math.sin(a) * 0.32);
    leaf.rotation.z = -Math.cos(a) * 0.7;
    leaf.rotation.x = Math.sin(a) * 0.7;
    g.add(leaf);
  }

  const blooms: Array<[number, number, number, number]> = [
    [0, 1.24, 0, 0.19],
    [0.24, 1.12, 0.14, 0.15],
    [-0.22, 1.14, 0.16, 0.15],
    [0.12, 1.13, -0.24, 0.15],
    [-0.18, 1.12, -0.18, 0.15],
  ];
  blooms.forEach(([x, y, z, r]) => {
    const bloom = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 1), flowerMat);
    bloom.position.set(x, y, z);
    g.add(bloom);

    const c = new THREE.Mesh(new THREE.SphereGeometry(r * 0.35, 8, 8), centerMat);
    c.position.set(x, y + r * 0.82, z);
    g.add(c);
  });
  return g;
}

function buildTrophy(primary: string, secondary: string): THREE.Group {
  const g = new THREE.Group();
  const baseMat = makeMat('#363a4f', 0.5, 0.25);
  const metalMat = makeMat(primary, 0.22, 0.88, 'primary');
  const accentMat = makeMat(secondary, 0.3, 0.75, 'secondary');

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.2, 0.62), baseMat);
  plinth.position.y = 0.1;
  g.add(plinth);
  const step = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.28, 0.12, 16), accentMat);
  step.position.y = 0.26;
  g.add(step);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.38, 12), metalMat);
  stem.position.y = 0.51;
  g.add(stem);

  const cupPts = [
    new THREE.Vector2(0.08, 0),
    new THREE.Vector2(0.22, 0.08),
    new THREE.Vector2(0.32, 0.42),
    new THREE.Vector2(0.36, 0.62),
  ];
  const cup = new THREE.Mesh(new THREE.LatheGeometry(cupPts, 24), metalMat);
  cup.position.y = 0.68;
  g.add(cup);

  [-1, 1].forEach((dir) => {
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.032, 8, 18, Math.PI * 1.1), metalMat);
    handle.position.set(dir * 0.32, 1.04, 0);
    handle.rotation.z = dir * -Math.PI * 0.45;
    g.add(handle);
  });
  return g;
}

/* ---------------- Love & Keepsakes ---------------- */

function buildTeddyBear(primary: string, secondary: string): THREE.Group {
  const g = new THREE.Group();
  const furMat = makeMat(primary, 0.92, 0.0, 'primary');
  const patchMat = makeMat(secondary, 0.82, 0.02, 'secondary');
  const darkMat = makeMat('#24273a', 0.35, 0.2);

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 14), furMat);
  body.position.y = 0.38;
  body.scale.set(1, 1.12, 0.92);
  g.add(body);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 12), patchMat);
  belly.position.set(0, 0.38, 0.22);
  belly.scale.set(1, 1.05, 0.6);
  g.add(belly);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 14), furMat);
  head.position.y = 0.96;
  g.add(head);

  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), patchMat);
  snout.position.set(0, 0.9, 0.22);
  g.add(snout);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), darkMat);
  nose.position.set(0, 0.93, 0.32);
  g.add(nose);

  [-0.1, 0.1].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), darkMat);
    eye.position.set(ex, 1.02, 0.23);
    g.add(eye);
  });

  [-0.22, 0.22].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), furMat);
    ear.position.set(ex, 1.19, 0);
    g.add(ear);
  });

  // Legs seated forward
  [-0.22, 0.22].forEach((lx) => {
    const leg = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), furMat);
    leg.position.set(lx, 0.15, 0.24);
    leg.scale.set(0.85, 0.78, 1.35);
    g.add(leg);
  });
  // Arms
  [-0.36, 0.36].forEach((ax) => {
    const arm = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), furMat);
    arm.position.set(ax, 0.56, 0.08);
    arm.scale.set(0.78, 1.25, 0.85);
    g.add(arm);
  });
  // Bow tie
  [-1, 1].forEach((dir) => {
    const bow = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.12, 8), patchMat);
    bow.position.set(dir * 0.08, 0.72, 0.26);
    bow.rotation.z = dir * Math.PI * 0.5;
    g.add(bow);
  });
  return g;
}

function buildHeartSculpture(primary: string, secondary: string): THREE.Group {
  const g = new THREE.Group();
  const standMat = makeMat(secondary, 0.26, 0.82, 'secondary');
  const heartMat = makeMat(primary, 0.32, 0.28, 'primary');

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.1, 20), standMat);
  base.position.y = 0.05;
  g.add(base);
  const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.32, 10), standMat);
  pin.position.y = 0.26;
  g.add(pin);

  const shape = new THREE.Shape();
  shape.moveTo(0, -0.36);
  shape.bezierCurveTo(-0.55, -0.04, -0.52, 0.44, 0, 0.18);
  shape.bezierCurveTo(0.52, 0.44, 0.55, -0.04, 0, -0.36);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.22,
    bevelEnabled: true,
    bevelThickness: 0.07,
    bevelSize: 0.055,
    bevelSegments: 4,
  });
  geo.center();
  const heart = new THREE.Mesh(geo, heartMat);
  heart.position.y = 0.82;
  g.add(heart);
  return g;
}

function buildRingBox(primary: string, secondary: string): THREE.Group {
  const g = new THREE.Group();
  const velvetMat = makeMat(primary, 0.9, 0.04, 'primary');
  const goldMat = makeMat(secondary, 0.2, 0.9, 'secondary');

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.28, 0.62), velvetMat);
  base.position.y = 0.14;
  g.add(base);

  const lid = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.12, 0.62), velvetMat);
  lid.position.set(0, 0.52, -0.32);
  lid.rotation.x = -1.25;
  g.add(lid);

  const ringBand = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.028, 12, 24), goldMat);
  ringBand.position.set(0, 0.34, 0);
  g.add(ringBand);

  const gem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.085, 0),
    makeMat('#91d7e3', 0.08, 0.2, undefined, {
      emissive: new THREE.Color('#cad3f5'),
      emissiveIntensity: 0.35,
    }),
  );
  gem.position.set(0, 0.5, 0);
  g.add(gem);
  return g;
}

function buildPerfumeBottle(primary: string, secondary: string): THREE.Group {
  const g = new THREE.Group();
  const glassMat = makeMat(primary, 0.18, 0.18, 'primary', {
    transparent: true,
    opacity: 0.82,
  });
  const capMat = makeMat(secondary, 0.22, 0.85, 'secondary');

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.66, 0.32), glassMat);
  body.position.y = 0.33;
  g.add(body);

  const label = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.28, 0.34),
    makeMat('#f4dbd6', 0.85, 0.02),
  );
  label.position.y = 0.34;
  g.add(label);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.16, 14), capMat);
  neck.position.y = 0.74;
  g.add(neck);

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.22, 16), capMat);
  cap.position.y = 0.92;
  g.add(cap);
  return g;
}

function buildMusicBox(primary: string, secondary: string): THREE.Group {
  const g = new THREE.Group();
  const boxMat = makeMat(primary, 0.62, 0.08, 'primary');
  const metalMat = makeMat(secondary, 0.24, 0.88, 'secondary');

  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.36, 0.62), boxMat);
  chest.position.y = 0.18;
  g.add(chest);

  const lid = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.09, 0.62), boxMat);
  lid.position.set(0, 0.62, -0.34);
  lid.rotation.x = -1.1;
  g.add(lid);

  const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.42, 12), metalMat);
  drum.rotation.z = Math.PI / 2;
  drum.position.set(0, 0.39, -0.02);
  g.add(drum);

  const keyShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.2, 8), metalMat);
  keyShaft.rotation.z = Math.PI / 2;
  keyShaft.position.set(0.5, 0.18, 0);
  g.add(keyShaft);

  const keyWing = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.02, 8, 12), metalMat);
  keyWing.position.set(0.61, 0.18, 0);
  g.add(keyWing);
  return g;
}

function buildPhotoFrame(primary: string, secondary: string): THREE.Group {
  const g = new THREE.Group();
  const frameMat = makeMat(primary, 0.62, 0.08, 'primary');
  const matBoard = makeMat(secondary, 0.9, 0.0, 'secondary');

  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.86, 1.02, 0.08), frameMat);
  frame.position.y = 0.51;
  frame.rotation.x = -0.14;
  g.add(frame);

  const inner = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.84, 0.09), matBoard);
  inner.position.set(0, 0.51, 0.01);
  inner.rotation.x = -0.14;
  g.add(inner);

  const sun = new THREE.Mesh(
    new THREE.CircleGeometry(0.11, 16),
    makeMat('#f5a97f', 0.8, 0.0),
  );
  sun.position.set(0.14, 0.68, 0.06);
  sun.rotation.x = -0.14;
  g.add(sun);

  const prop = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.62, 0.06), frameMat);
  prop.position.set(0, 0.3, -0.24);
  prop.rotation.x = 0.45;
  g.add(prop);
  return g;
}

function buildBook(primary: string, secondary: string): THREE.Group {
  const g = new THREE.Group();
  const coverMat = makeMat(primary, 0.65, 0.12, 'primary');
  const pageMat = makeMat(secondary, 0.92, 0.0, 'secondary');

  [-1, 1].forEach((dir) => {
    const cover = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.56), coverMat);
    cover.position.set(dir * 0.22, 0.09, 0);
    cover.rotation.z = dir * 0.16;
    g.add(cover);

    const pages = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.06, 0.5), pageMat);
    pages.position.set(dir * 0.21, 0.135, 0);
    pages.rotation.z = dir * 0.16;
    g.add(pages);
  });

  const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.56, 10), coverMat);
  spine.rotation.x = Math.PI / 2;
  spine.position.y = 0.05;
  g.add(spine);

  const mark = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.01, 0.36), makeMat('#ed8796', 0.45));
  mark.position.set(0.02, 0.16, 0.18);
  mark.rotation.y = 0.12;
  g.add(mark);
  return g;
}

/* ---------------- Cozy & Lifestyle ---------------- */

function buildCoffeeMug(primary: string, secondary: string): THREE.Group {
  const g = new THREE.Group();
  const mugMat = makeMat(primary, 0.38, 0.08, 'primary');
  const coasterMat = makeMat(secondary, 0.85, 0.02, 'secondary');

  const coaster = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.42, 0.04, 24), coasterMat);
  coaster.position.y = 0.02;
  g.add(coaster);

  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.25, 0.54, 24), mugMat);
  body.position.y = 0.31;
  g.add(body);

  const brew = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.24, 0.02, 20),
    makeMat('#5b3a2e', 0.22, 0.1),
  );
  brew.position.y = 0.57;
  g.add(brew);

  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.038, 10, 18, Math.PI * 1.15), mugMat);
  handle.position.set(0.28, 0.32, 0);
  handle.rotation.z = -Math.PI / 2;
  g.add(handle);
  return g;
}

function buildTeaSet(primary: string, secondary: string): THREE.Group {
  const g = new THREE.Group();
  const ceramicMat = makeMat(primary, 0.3, 0.1, 'primary');
  const trayMat = makeMat(secondary, 0.72, 0.08, 'secondary');

  const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.72, 0.06, 28), trayMat);
  tray.position.y = 0.03;
  g.add(tray);

  const pot = new THREE.Mesh(new THREE.SphereGeometry(0.28, 18, 16), ceramicMat);
  pot.position.set(-0.14, 0.28, 0);
  pot.scale.set(1.05, 0.88, 1.05);
  g.add(pot);

  const lidKnob = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 10), trayMat);
  lidKnob.position.set(-0.14, 0.56, 0);
  g.add(lidKnob);

  const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.065, 0.28, 10), ceramicMat);
  spout.position.set(0.16, 0.34, 0);
  spout.rotation.z = -0.8;
  g.add(spout);

  const potHandle = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.03, 8, 16), ceramicMat);
  potHandle.position.set(-0.42, 0.32, 0);
  g.add(potHandle);

  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.18, 16), ceramicMat);
  cup.position.set(0.36, 0.15, 0.24);
  g.add(cup);
  return g;
}

function buildCandleTrio(primary: string, secondary: string): THREE.Group {
  const g = new THREE.Group();
  const dishMat = makeMat(secondary, 0.45, 0.18, 'secondary');
  const waxMat = makeMat(primary, 0.68, 0.02, 'primary');
  const flameMat = makeMat('#eed49f', 0.2, 0.0, undefined, {
    emissive: new THREE.Color('#f5a97f'),
    emissiveIntensity: 1.8,
  });

  const dish = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.52, 0.06, 24), dishMat);
  dish.position.y = 0.03;
  g.add(dish);

  [
    [-0.18, 0.62, -0.08, 0.14],
    [0.2, 0.44, -0.1, 0.13],
    [0.02, 0.34, 0.22, 0.12],
  ].forEach(([x, h, z, r]) => {
    const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 16), waxMat);
    c.position.set(x, 0.06 + h / 2, z);
    g.add(c);

    const f = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.14, 8), flameMat);
    f.position.set(x, 0.06 + h + 0.08, z);
    g.add(f);
  });
  return g;
}

function buildVinylPlayer(primary: string, secondary: string): THREE.Group {
  const g = new THREE.Group();
  const woodMat = makeMat(primary, 0.6, 0.1, 'primary');
  const metalMat = makeMat(secondary, 0.28, 0.8, 'secondary');
  const vinylMat = makeMat('#181926', 0.22, 0.3);

  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.22, 0.86), woodMat);
  deck.position.y = 0.11;
  g.add(deck);

  const platter = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.04, 28), vinylMat);
  platter.position.set(-0.09, 0.24, 0);
  g.add(platter);

  const label = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.045, 18), metalMat);
  label.position.set(-0.09, 0.242, 0);
  g.add(label);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.48), metalMat);
  arm.position.set(0.36, 0.28, 0.02);
  arm.rotation.y = 0.28;
  g.add(arm);

  const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.05, 12), metalMat);
  knob.position.set(0.42, 0.24, 0.3);
  g.add(knob);
  return g;
}

function buildCamera(primary: string, secondary: string): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = makeMat(primary, 0.42, 0.38, 'primary');
  const accentMat = makeMat(secondary, 0.2, 0.72, 'secondary');
  const darkMat = makeMat('#181926', 0.3, 0.5);

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.56, 0.42), bodyMat);
  body.position.y = 0.28;
  g.add(body);

  const topPlate = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.12, 0.44), darkMat);
  topPlate.position.y = 0.58;
  g.add(topPlate);

  const lensRing = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.28, 24), darkMat);
  lensRing.rotation.x = Math.PI / 2;
  lensRing.position.set(0.04, 0.3, 0.28);
  g.add(lensRing);

  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.06, 20), accentMat);
  glass.rotation.x = Math.PI / 2;
  glass.position.set(0.04, 0.3, 0.42);
  g.add(glass);

  const shutter = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.09, 12), accentMat);
  shutter.position.set(-0.28, 0.67, 0);
  g.add(shutter);

  const flash = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.06), makeMat('#eed49f', 0.2, 0.2));
  flash.position.set(0.28, 0.5, 0.22);
  g.add(flash);
  return g;
}

function buildGuitar(primary: string, secondary: string): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = makeMat(primary, 0.55, 0.06, 'primary');
  const neckMat = makeMat('#5b3a2e', 0.72, 0.04);
  const trimMat = makeMat(secondary, 0.32, 0.5, 'secondary');

  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.44, 0.06, 18), makeMat('#363a4f', 0.6, 0.2));
  stand.position.y = 0.03;
  g.add(stand);

  const lower = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.18, 22), bodyMat);
  lower.rotation.x = Math.PI / 2;
  lower.position.y = 0.42;
  g.add(lower);

  const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.18, 20), bodyMat);
  upper.rotation.x = Math.PI / 2;
  upper.position.y = 0.82;
  g.add(upper);

  const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.19, 18), makeMat('#181926', 0.9));
  hole.rotation.x = Math.PI / 2;
  hole.position.y = 0.7;
  g.add(hole);

  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.86, 0.08), neckMat);
  neck.position.set(0, 1.38, 0.02);
  g.add(neck);

  const headstock = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.09), trimMat);
  headstock.position.set(0, 1.88, 0.02);
  g.add(headstock);
  return g;
}

function buildAlarmClock(primary: string, secondary: string): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = makeMat(primary, 0.4, 0.32, 'primary');
  const brassMat = makeMat(secondary, 0.24, 0.85, 'secondary');

  const face = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.22, 24), bodyMat);
  face.rotation.x = Math.PI / 2;
  face.position.y = 0.46;
  g.add(face);

  const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.24, 24), makeMat('#cad3f5', 0.85));
  dial.rotation.x = Math.PI / 2;
  dial.position.y = 0.46;
  g.add(dial);

  [-0.24, 0.24].forEach((bx) => {
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.14, 14, 12), brassMat);
    bell.position.set(bx, 0.84, 0);
    g.add(bell);
  });
  [-0.22, 0.22].forEach((lx) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.18, 8), brassMat);
    leg.position.set(lx, 0.09, 0);
    leg.rotation.z = lx > 0 ? 0.35 : -0.35;
    g.add(leg);
  });
  const hand1 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.2, 0.02), makeMat('#181926'));
  hand1.position.set(0, 0.54, 0.13);
  g.add(hand1);
  const hand2 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.02), makeMat('#181926'));
  hand2.position.set(0.07, 0.46, 0.13);
  g.add(hand2);
  return g;
}

function buildCushionPile(primary: string, secondary: string): THREE.Group {
  const g = new THREE.Group();
  const c1 = makeMat(primary, 0.9, 0.0, 'primary');
  const c2 = makeMat(secondary, 0.9, 0.0, 'secondary');

  const bottom = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.22, 0.72), c1);
  bottom.position.y = 0.11;
  g.add(bottom);
  const mid = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.2, 0.62), c2);
  mid.position.set(0.04, 0.31, -0.02);
  mid.rotation.y = 0.28;
  g.add(mid);
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.18, 0.5), c1);
  top.position.set(-0.04, 0.49, 0.04);
  top.rotation.y = -0.34;
  g.add(top);
  return g;
}

function buildSucculentPot(primary: string, secondary: string): THREE.Group {
  const g = new THREE.Group();
  const leafMat = makeMat(primary, 0.68, 0.04, 'primary');
  const potMat = makeMat(secondary, 0.78, 0.04, 'secondary');

  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.26, 0.42, 18), potMat);
  pot.position.y = 0.21;
  g.add(pot);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.045, 8, 20), potMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.42;
  g.add(rim);

  const soil = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.04, 16), makeMat('#4b3a30', 0.95));
  soil.position.y = 0.41;
  g.add(soil);

  for (let ring = 0; ring < 2; ring++) {
    const count = ring === 0 ? 7 : 5;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + ring * 0.4;
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.32, 6), leafMat);
      const rad = ring === 0 ? 0.22 : 0.11;
      leaf.position.set(Math.cos(a) * rad, 0.52 + ring * 0.1, Math.sin(a) * rad);
      leaf.rotation.z = -Math.cos(a) * (ring === 0 ? 0.85 : 0.42);
      leaf.rotation.x = Math.sin(a) * (ring === 0 ? 0.85 : 0.42);
      g.add(leaf);
    }
  }
  return g;
}

function buildSnowGlobe(primary: string, secondary: string): THREE.Group {
  const g = new THREE.Group();
  const baseMat = makeMat(secondary, 0.62, 0.14, 'secondary');
  const treeMat = makeMat(primary, 0.82, 0.04, 'primary');

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.28, 24), baseMat);
  base.position.y = 0.14;
  g.add(base);

  const snowFloor = new THREE.Mesh(
    new THREE.SphereGeometry(0.42, 18, 12),
    makeMat('#cad3f5', 0.9),
  );
  snowFloor.position.y = 0.32;
  snowFloor.scale.set(1, 0.26, 1);
  g.add(snowFloor);

  const miniTree = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.42, 10), treeMat);
  miniTree.position.y = 0.6;
  g.add(miniTree);

  const star = new THREE.Mesh(
    new THREE.SphereGeometry(0.05, 8, 8),
    makeMat('#eed49f', 0.2, 0.8, undefined, {
      emissive: new THREE.Color('#eed49f'),
      emissiveIntensity: 0.7,
    }),
  );
  star.position.y = 0.82;
  g.add(star);

  const glass = new THREE.Mesh(
    new THREE.SphereGeometry(0.48, 24, 20),
    new THREE.MeshStandardMaterial({
      color: '#dce8ff',
      roughness: 0.08,
      metalness: 0.1,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
    }),
  );
  glass.position.y = 0.68;
  glass.renderOrder = 2;
  g.add(glass);
  return g;
}

function buildChair(primary: string): THREE.Group {
  const g = new THREE.Group();
  const woodMat = makeMat(primary, 0.72, 0.05, 'primary');
  const cushionMat = makeMat('#cad3f5', 0.9, 0.02);

  [
    [-0.24, -0.24],
    [0.24, -0.24],
    [-0.24, 0.24],
    [0.24, 0.24],
  ].forEach(([x, z]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.028, 0.5, 10), woodMat);
    leg.position.set(x, 0.25, z);
    g.add(leg);
  });

  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.07, 0.58), woodMat);
  seat.position.y = 0.52;
  g.add(seat);
  const pad = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.045, 0.48), cushionMat);
  pad.position.y = 0.575;
  g.add(pad);
  [-0.24, 0.24].forEach((x) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.035, 0.62, 10), woodMat);
    post.position.set(x, 0.85, -0.24);
    g.add(post);
  });
  [0.78, 0.96, 1.12].forEach((y) => {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.07, 0.04), woodMat);
    slat.position.set(0, y, -0.24);
    g.add(slat);
  });
  return g;
}

function buildArmchair(primary: string, secondary: string): THREE.Group {
  const g = new THREE.Group();
  const fabricMat = makeMat(primary, 0.88, 0.02, 'primary');
  const pillowMat = makeMat(secondary, 0.85, 0.04, 'secondary');
  const legMat = makeMat('#6e4b3a', 0.62, 0.08);

  [
    [-0.36, -0.34],
    [0.36, -0.34],
    [-0.36, 0.34],
    [0.36, 0.34],
  ].forEach(([x, z]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.028, 0.26, 10), legMat);
    leg.position.set(x, 0.13, z);
    g.add(leg);
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.24, 0.86), fabricMat);
  base.position.y = 0.35;
  g.add(base);
  const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.16, 0.72), fabricMat);
  cushion.position.set(0, 0.52, 0.04);
  g.add(cushion);
  const backrest = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.68, 0.22), fabricMat);
  backrest.position.set(0, 0.78, -0.33);
  backrest.rotation.x = -0.1;
  g.add(backrest);
  [-0.4, 0.4].forEach((ax) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.36, 0.82), fabricMat);
    arm.position.set(ax, 0.58, 0.0);
    g.add(arm);
  });
  const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.28, 0.11), pillowMat);
  pillow.position.set(-0.14, 0.72, -0.14);
  pillow.rotation.set(-0.32, 0.28, 0.14);
  g.add(pillow);
  return g;
}

function buildDesk(primary: string, secondary: string): THREE.Group {
  const g = new THREE.Group();
  const woodMat = makeMat(primary, 0.68, 0.06, 'primary');
  const brassMat = makeMat(secondary, 0.24, 0.85, 'secondary');

  const top = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.09, 0.78), woodMat);
  top.position.y = 0.82;
  g.add(top);
  const apron = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.18, 0.64), woodMat);
  apron.position.y = 0.69;
  g.add(apron);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), brassMat);
  knob.position.set(0, 0.69, 0.34);
  g.add(knob);
  [
    [-0.58, -0.28],
    [0.58, -0.28],
    [-0.58, 0.28],
    [0.58, 0.28],
  ].forEach(([x, z]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.78, 0.08), woodMat);
    leg.position.set(x, 0.39, z);
    g.add(leg);
  });
  const noteBook = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.05, 0.24), makeMat('#cad3f5', 0.88));
  noteBook.position.set(-0.34, 0.89, 0.06);
  noteBook.rotation.y = 0.22;
  g.add(noteBook);
  return g;
}

function buildCampfire(primary: string, secondary: string): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = makeMat('#6e738d', 0.92, 0.05);
  const logMat = makeMat('#6e4b3a', 0.95, 0.02);

  const ash = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, 0.08, 16), makeMat('#363a4f', 0.98));
  ash.position.y = 0.04;
  g.add(ash);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11 + (i % 2) * 0.025, 0), stoneMat);
    stone.position.set(Math.cos(a) * 0.48, 0.09, Math.sin(a) * 0.48);
    stone.scale.set(1.1, 0.75, 1.0);
    g.add(stone);
  }
  for (let i = 0; i < 4; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.76, 8), logMat);
    log.position.y = 0.14;
    log.rotation.z = Math.PI / 2 - 0.3;
    log.rotation.y = (i * Math.PI) / 2 + 0.35;
    g.add(log);
  }
  const outerFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.24, 0.62, 7),
    makeMat(primary, 0.4, 0.0, 'primary', {
      emissive: new THREE.Color(primary),
      emissiveIntensity: 1.4,
    }),
  );
  outerFlame.position.y = 0.44;
  g.add(outerFlame);
  const innerFlame = new THREE.Mesh(
    new THREE.ConeGeometry(0.14, 0.4, 6),
    makeMat(secondary, 0.3, 0.0, 'secondary', {
      emissive: new THREE.Color(secondary),
      emissiveIntensity: 1.8,
    }),
  );
  innerFlame.position.y = 0.34;
  g.add(innerFlame);
  return g;
}

function buildTableLamp(primary: string, secondary: string): THREE.Group {
  const g = new THREE.Group();
  const brassMat = makeMat(secondary, 0.25, 0.85, 'secondary');
  const shadeMat = makeMat(primary, 0.82, 0.02, 'primary', {
    emissive: new THREE.Color(primary),
    emissiveIntensity: 0.75,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.09, 18), brassMat);
  base.position.y = 0.045;
  g.add(base);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.72, 12), brassMat);
  stem.position.y = 0.44;
  g.add(stem);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.34, 0.36, 20), shadeMat);
  shade.position.y = 0.82;
  g.add(shade);
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.04, 10, 10), brassMat);
  finial.position.y = 1.03;
  g.add(finial);
  return g;
}

function buildLantern(primary: string, secondary: string): THREE.Group {
  const g = new THREE.Group();
  const frameMat = makeMat(primary, 0.32, 0.72, 'primary');
  const glowMat = makeMat(secondary, 0.2, 0.0, 'secondary', {
    emissive: new THREE.Color(secondary),
    emissiveIntensity: 1.5,
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.07, 0.38), frameMat);
  base.position.y = 0.035;
  g.add(base);
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.34, 12), glowMat);
  core.position.y = 0.24;
  g.add(core);
  [
    [-0.14, -0.14],
    [0.14, -0.14],
    [-0.14, 0.14],
    [0.14, 0.14],
  ].forEach(([x, z]) => {
    const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.44, 8), frameMat);
    bar.position.set(x, 0.28, z);
    g.add(bar);
  });
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.2, 4), frameMat);
  roof.position.y = 0.56;
  roof.rotation.y = Math.PI / 4;
  g.add(roof);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.018, 8, 16), frameMat);
  handle.position.y = 0.7;
  g.add(handle);
  return g;
}

export function createDioramaModel(
  type: ModelType,
  primaryColor: string,
  secondaryColor = '#f5a97f',
  shapeStyle: ObjectShapeStyle = 'classic',
): THREE.Group {
  let group: THREE.Group;
  switch (type) {
    case 'christmas_tree':
      group = buildChristmasTree(primaryColor, secondaryColor);
      break;
    case 'regular_tree':
      group = buildRegularTree(primaryColor, secondaryColor);
      break;
    case 'gift_box':
      group = buildGiftBox(primaryColor, secondaryColor);
      break;
    case 'snowman':
      group = buildSnowman(primaryColor, secondaryColor);
      break;
    case 'wreath':
      group = buildWreath(primaryColor, secondaryColor);
      break;
    case 'birthday_cake':
      group = buildBirthdayCake(primaryColor, secondaryColor);
      break;
    case 'cupcake':
      group = buildCupcake(primaryColor, secondaryColor);
      break;
    case 'balloon_bouquet':
      group = buildBalloonBouquet(primaryColor, secondaryColor);
      break;
    case 'flower_bouquet':
      group = buildFlowerBouquet(primaryColor, secondaryColor);
      break;
    case 'trophy':
      group = buildTrophy(primaryColor, secondaryColor);
      break;
    case 'teddy_bear':
      group = buildTeddyBear(primaryColor, secondaryColor);
      break;
    case 'heart_sculpture':
      group = buildHeartSculpture(primaryColor, secondaryColor);
      break;
    case 'ring_box':
      group = buildRingBox(primaryColor, secondaryColor);
      break;
    case 'perfume_bottle':
      group = buildPerfumeBottle(primaryColor, secondaryColor);
      break;
    case 'music_box':
      group = buildMusicBox(primaryColor, secondaryColor);
      break;
    case 'photo_frame':
      group = buildPhotoFrame(primaryColor, secondaryColor);
      break;
    case 'book':
      group = buildBook(primaryColor, secondaryColor);
      break;
    case 'coffee_mug':
      group = buildCoffeeMug(primaryColor, secondaryColor);
      break;
    case 'tea_set':
      group = buildTeaSet(primaryColor, secondaryColor);
      break;
    case 'candle_trio':
      group = buildCandleTrio(primaryColor, secondaryColor);
      break;
    case 'vinyl_player':
      group = buildVinylPlayer(primaryColor, secondaryColor);
      break;
    case 'camera':
      group = buildCamera(primaryColor, secondaryColor);
      break;
    case 'guitar':
      group = buildGuitar(primaryColor, secondaryColor);
      break;
    case 'alarm_clock':
      group = buildAlarmClock(primaryColor, secondaryColor);
      break;
    case 'cushion_pile':
      group = buildCushionPile(primaryColor, secondaryColor);
      break;
    case 'succulent_pot':
      group = buildSucculentPot(primaryColor, secondaryColor);
      break;
    case 'snow_globe':
      group = buildSnowGlobe(primaryColor, secondaryColor);
      break;
    case 'chair':
      group = buildChair(primaryColor);
      break;
    case 'armchair':
      group = buildArmchair(primaryColor, secondaryColor);
      break;
    case 'desk':
      group = buildDesk(primaryColor, secondaryColor);
      break;
    case 'campfire':
      group = buildCampfire(primaryColor, secondaryColor);
      break;
    case 'table_lamp':
      group = buildTableLamp(primaryColor, secondaryColor);
      break;
    case 'lantern':
      group = buildLantern(primaryColor, secondaryColor);
      break;
    default:
      group = buildFestivalModel(type, primaryColor, secondaryColor, makeMat) ?? buildGiftBox(primaryColor, secondaryColor);
  }

  applyShapeStyle(group, shapeStyle);
  groundGroupToZero(group);
  enableShadows(group);
  return group;
}
