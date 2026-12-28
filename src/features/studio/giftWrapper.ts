import * as THREE from 'three';
import type { GiftBoundsData } from '../../shared/models';
import { createWrappingPatternTexture } from './textures';

export function calculateDioramaBounds(
  objects: THREE.Object3D[],
  padding: number,
): GiftBoundsData {
  const box = new THREE.Box3();
  objects.forEach((obj) => {
    obj.updateMatrixWorld(true);
    box.expandByObject(obj);
  });

  if (box.isEmpty()) {
    return {
      width: 2.2 + padding * 2,
      height: 1.8 + padding,
      depth: 2.2 + padding * 2,
      centerX: 0,
      centerY: (1.8 + padding) / 2,
      centerZ: 0,
      padding,
    };
  }

  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const width = Math.max(1.8, size.x + padding * 2);
  const depth = Math.max(1.8, size.z + padding * 2);
  const height = Math.max(1.4, Math.max(box.max.y, size.y) + padding * 0.9);

  return {
    width: Number(width.toFixed(2)),
    height: Number(height.toFixed(2)),
    depth: Number(depth.toFixed(2)),
    centerX: Number(center.x.toFixed(2)),
    centerY: Number((height / 2).toFixed(2)),
    centerZ: Number(center.z.toFixed(2)),
    padding,
  };
}

export interface GiftBoxRig {
  root: THREE.Group;
  walls: {
    front: THREE.Group;
    back: THREE.Group;
    left: THREE.Group;
    right: THREE.Group;
  };
  lid: THREE.Group;
  bow: THREE.Group;
  bounds: GiftBoundsData;
  setProgress: (t: number) => void;
  dispose: () => void;
}

/**
 * Generates an animated folding gift box fitted strictly to the diorama's bounding box + padding.
 * progress = 0 (fully unwrapped / flat open) -> progress = 1 (fully wrapped with lid & bow)
 */
export function buildGiftBoxRig(
  bounds: GiftBoundsData,
  wrappingColor: string,
  ribbonColor: string,
): GiftBoxRig {
  const root = new THREE.Group();
  root.position.set(bounds.centerX, 0.015, bounds.centerZ);

  const { width: w, height: h, depth: d } = bounds;
  const wallT = 0.06;

  const paperTex = createWrappingPatternTexture();
  const paperMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(wrappingColor),
    map: paperTex,
    roughness: 0.72,
    metalness: 0.04,
  });
  const innerMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#f4dbd6'),
    roughness: 0.9,
    metalness: 0.0,
  });
  const ribbonMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(ribbonColor),
    roughness: 0.34,
    metalness: 0.25,
  });

  // Floor pad beneath diorama objects
  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(w, 0.03, d),
    [paperMat, paperMat, innerMat, paperMat, paperMat, paperMat],
  );
  floor.receiveShadow = true;
  root.add(floor);

  const makeWallPivot = (
    pivotX: number,
    pivotZ: number,
    wallW: number,
    wallD: number,
    isZWall: boolean,
  ): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(pivotX, 0.015, pivotZ);

    const panel = new THREE.Mesh(new THREE.BoxGeometry(wallW, h, wallD), paperMat);
    panel.position.y = h / 2;
    panel.castShadow = true;
    panel.receiveShadow = true;
    pivot.add(panel);

    // Center silk ribbon running vertically up the outside face
    const ribW = isZWall ? Math.min(0.28, w * 0.12) : wallW + 0.025;
    const ribD = isZWall ? wallD + 0.025 : Math.min(0.28, d * 0.12);
    const rib = new THREE.Mesh(new THREE.BoxGeometry(ribW, h + 0.01, ribD), ribbonMat);
    rib.position.y = h / 2;
    pivot.add(rib);

    root.add(pivot);
    return pivot;
  };

  const front = makeWallPivot(0, d / 2, w, wallT, true);
  const back = makeWallPivot(0, -d / 2, w, wallT, true);
  const left = makeWallPivot(-w / 2, 0, wallT, d, false);
  const right = makeWallPivot(w / 2, 0, wallT, d, false);

  // Fitted overhanging lid
  const lid = new THREE.Group();
  const lidH = Math.min(0.32, h * 0.18 + 0.08);
  const lidW = w + 0.18;
  const lidD = d + 0.18;

  const lidTop = new THREE.Mesh(new THREE.BoxGeometry(lidW, lidH, lidD), paperMat);
  lidTop.position.y = lidH / 2;
  lidTop.castShadow = true;
  lidTop.receiveShadow = true;
  lid.add(lidTop);

  // Crisscross ribbons on lid
  const lidRibX = new THREE.Mesh(
    new THREE.BoxGeometry(lidW + 0.03, lidH + 0.02, Math.min(0.32, d * 0.13)),
    ribbonMat,
  );
  lidRibX.position.y = lidH / 2;
  lid.add(lidRibX);

  const lidRibZ = new THREE.Mesh(
    new THREE.BoxGeometry(Math.min(0.32, w * 0.13), lidH + 0.02, lidD + 0.03),
    ribbonMat,
  );
  lidRibZ.position.y = lidH / 2;
  lid.add(lidRibZ);

  // Bow sitting on lid top
  const bow = new THREE.Group();
  bow.position.y = lidH + 0.04;
  const loopSize = Math.min(0.46, Math.max(0.24, Math.min(w, d) * 0.14));
  for (let i = 0; i < 4; i++) {
    const loop = new THREE.Mesh(
      new THREE.TorusGeometry(loopSize, loopSize * 0.24, 10, 22),
      ribbonMat,
    );
    loop.rotation.y = (i * Math.PI) / 2 + Math.PI / 4;
    loop.rotation.z = 0.55;
    loop.position.y = loopSize * 0.72;
    loop.position.x = Math.cos(loop.rotation.y) * loopSize * 0.75;
    loop.position.z = -Math.sin(loop.rotation.y) * loopSize * 0.75;
    loop.castShadow = true;
    bow.add(loop);
  }
  const knot = new THREE.Mesh(new THREE.SphereGeometry(loopSize * 0.32, 12, 12), ribbonMat);
  knot.position.y = loopSize * 0.3;
  bow.add(knot);

  lid.add(bow);
  root.add(lid);

  const setProgress = (rawT: number) => {
    const t = Math.max(0, Math.min(1, rawT));
    // Phase 1 (0 -> 0.55): walls fold up from flat (90deg outward) to vertical (0deg)
    const wallTNorm = Math.min(1, t / 0.55);
    const wallEase = 1 - Math.pow(1 - wallTNorm, 3);
    const openAngle = (1 - wallEase) * (Math.PI / 2 - 0.02);

    front.rotation.x = openAngle;
    back.rotation.x = -openAngle;
    left.rotation.z = openAngle;
    right.rotation.z = -openAngle;

    // Fade out floor when completely open so user edits on snow plinth cleanly
    root.visible = t > 0.015;

    // Phase 2 (0.4 -> 0.85): lid descends onto box from above
    const lidNorm = Math.max(0, Math.min(1, (t - 0.4) / 0.45));
    const lidEase = 1 - Math.pow(1 - lidNorm, 3);
    lid.visible = lidNorm > 0.02;
    lid.position.y = h - lidH * 0.4 + (1 - lidEase) * (h + 2.8);
    lid.rotation.z = (1 - lidEase) * 0.14;
    lid.rotation.x = (1 - lidEase) * -0.08;

    // Phase 3 (0.72 -> 1.0): bow springs into full scale
    const bowNorm = Math.max(0, Math.min(1, (t - 0.72) / 0.28));
    const bowScale = bowNorm <= 0 ? 0.001 : 1 - Math.pow(1 - bowNorm, 3) + Math.sin(bowNorm * Math.PI) * 0.12;
    bow.scale.setScalar(bowScale);
  };

  setProgress(0);

  const dispose = () => {
    paperTex.dispose();
    paperMat.dispose();
    innerMat.dispose();
    ribbonMat.dispose();
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
      }
    });
  };

  return {
    root,
    walls: { front, back, left, right },
    lid,
    bow,
    bounds,
    setProgress,
    dispose,
  };
}
