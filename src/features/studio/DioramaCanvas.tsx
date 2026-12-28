import { useEffect, useImperativeHandle, useRef, forwardRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  BaseShape,
  DioramaObjectData,
  GiftBoundsData,
  ThemeMode,
} from '../../shared/models';
import type { OccasionStudioPalette } from '../../shared/palette';
import type { FestivalThemeId } from '../../shared/festivals';
import { buildDioramaPlinth, type PlinthBuildResult } from './baseFactory';
import { applyObjectColors, createDioramaModel } from './modelFactory';
import { buildGiftBoxRig, calculateDioramaBounds, type GiftBoxRig } from './giftWrapper';
import { getStudioParticlePreset, type ParticleShape, type StudioParticlePreset } from './particlePresets';
import {
  createConfettiDiamondTexture,
  createPetalTexture,
  createPowderTexture,
  createSnowflakeTexture,
  createSparkTexture,
  createStarTexture,
} from './textures';

export type GizmoMode = 'translate' | 'rotate' | 'scale';

export interface DioramaBaseConfig {
  shape: BaseShape;
  size: number;
  sideColor: string;
  topColor: string;
  snowSeed?: number;
  snowDepth?: number;
}

export interface DioramaCanvasHandle {
  resetCamera: () => void;
  computeBounds: (padding: number) => GiftBoundsData;
  triggerWrapAnimation: (params: {
    target: 'wrap' | 'unwrap';
    bounds: GiftBoundsData;
    wrappingColor: string;
    ribbonColor: string;
    onComplete?: () => void;
  }) => void;
  clearWrapBox: () => void;
}

interface DioramaCanvasProps {
  objects: DioramaObjectData[];
  selectedId: string | null;
  gizmoMode: GizmoMode;
  snowEnabled?: boolean;
  particleTheme?: FestivalThemeId;
  theme: ThemeMode;
  baseConfig: DioramaBaseConfig;
  mood?: OccasionStudioPalette;
  readOnly?: boolean;
  wrapState?: {
    wrapped: boolean;
    bounds: GiftBoundsData | null;
    wrappingColor: string;
    ribbonColor: string;
  };
  onSelect: (id: string | null) => void;
  onObjectTransform: (
    id: string,
    patch: Partial<Pick<DioramaObjectData, 'position' | 'rotation' | 'scale'>>,
  ) => void;
  onTransformCommit?: () => void;
  onContextStatusChange?: (lost: boolean) => void;
}

const _vec3 = new THREE.Vector3();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const DioramaCanvas = forwardRef<DioramaCanvasHandle, DioramaCanvasProps>(
  function DioramaCanvas(
    {
      objects,
      selectedId,
      gizmoMode,
      snowEnabled = true,
      particleTheme = 'christmas',
      theme,
      baseConfig,
      mood,
      readOnly = false,
      wrapState,
      onSelect,
      onObjectTransform,
      onTransformCommit,
      onContextStatusChange,
    },
    ref,
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);

    const sceneRef = useRef<THREE.Scene | null>(null);
    const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
    const controlsRef = useRef<OrbitControls | null>(null);
    const transformRef = useRef<TransformControls | null>(null);
    const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
    const plinthRef = useRef<PlinthBuildResult | null>(null);
    const clampFnRef = useRef<(x: number, z: number, margin?: number) => [number, number]>(
      (x, z) => [x, z],
    );
    const heightFnRef = useRef<(x: number, z: number) => number>(() => 0);
    const snowGroupRef = useRef<THREE.Group | null>(null);
    const snowEnabledRef = useRef(snowEnabled);
    const particlePresetRef = useRef<StudioParticlePreset>(getStudioParticlePreset(particleTheme));
    const particleGeoRef = useRef<THREE.BufferGeometry | null>(null);
    const particleMatRef = useRef<THREE.ShaderMaterial | null>(null);
    const particleArraysRef = useRef<{
      count: number;
      spread: number;
      positions: Float32Array;
      sizes: Float32Array;
      alphas: Float32Array;
      colors: Float32Array;
      speeds: Float32Array;
      phases: Float32Array;
      drifts: Float32Array;
    } | null>(null);
    const particleTexturesRef = useRef<Partial<Record<ParticleShape, THREE.CanvasTexture>>>({});
    const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);
    const rimLightRef = useRef<THREE.DirectionalLight | null>(null);
    const modelsGroupRef = useRef<THREE.Group | null>(null);
    const modelMapRef = useRef<Map<string, THREE.Group>>(new Map());
    const selectionRingRef = useRef<THREE.Mesh | null>(null);
    const wrapRigRef = useRef<GiftBoxRig | null>(null);
    const wrapAnimRef = useRef<{
      active: boolean;
      current: number;
      target: number;
      onComplete?: () => void;
    }>({ active: false, current: 0, target: 0 });
    const cameraGoalRef = useRef<{
      active: boolean;
      position: THREE.Vector3;
      target: THREE.Vector3;
    }>({
      active: false,
      position: new THREE.Vector3(7.0, 5.4, 7.6),
      target: new THREE.Vector3(0, 0.8, 0),
    });

    const isSoftwareGlRef = useRef(false);
    const requestRenderRef = useRef<() => void>(() => {});
    const isDraggingGizmoRef = useRef(false);
    const isDraggingDirectRef = useRef(false);

    const onSelectRef = useRef(onSelect);
    const onObjectTransformRef = useRef(onObjectTransform);
    const onTransformCommitRef = useRef(onTransformCommit);
    const onContextStatusRef = useRef(onContextStatusChange);
    const readOnlyRef = useRef(readOnly);
    const baseConfigRef = useRef(baseConfig);
    const selectedIdRef = useRef(selectedId);
    const gizmoModeRef = useRef(gizmoMode);
    const wrappedRef = useRef(Boolean(wrapState?.wrapped));
    onSelectRef.current = onSelect;
    onObjectTransformRef.current = onObjectTransform;
    onTransformCommitRef.current = onTransformCommit;
    onContextStatusRef.current = onContextStatusChange;
    readOnlyRef.current = readOnly;
    baseConfigRef.current = baseConfig;
    selectedIdRef.current = selectedId;
    gizmoModeRef.current = gizmoMode;
    wrappedRef.current = Boolean(wrapState?.wrapped);
    snowEnabledRef.current = snowEnabled;

    const getGroundedY = (x: number, z: number) => {
      const h = heightFnRef.current(x, z);
      return h > 0.02 ? Math.max(0, h - 0.035) : 0;
    };

    const clampY = (x: number, y: number, z: number) => {
      const minY = getGroundedY(x, z);
      return Math.max(minY, Math.min(3.8, y));
    };

    const rebuildWrapRig = (
      bounds: GiftBoundsData,
      wrappingColor: string,
      ribbonColor: string,
      initialProgress: number,
    ) => {
      const scene = sceneRef.current;
      if (!scene) return;
      if (wrapRigRef.current) {
        scene.remove(wrapRigRef.current.root);
        wrapRigRef.current.dispose();
        wrapRigRef.current = null;
      }
      const rig = buildGiftBoxRig(bounds, wrappingColor, ribbonColor);
      rig.setProgress(initialProgress);
      scene.add(rig.root);
      wrapRigRef.current = rig;
      wrapAnimRef.current.current = initialProgress;
    };

    useImperativeHandle(ref, () => ({
      resetCamera: () => {
        const s = baseConfigRef.current.size || 1;
        cameraGoalRef.current = {
          active: true,
          position: new THREE.Vector3(7.6 * s, 6.0 * s, 8.4 * s),
          target: new THREE.Vector3(0, 0.72, 0),
        };
        requestRenderRef.current();
      },
      computeBounds: (padding: number) => {
        const objs = Array.from(modelMapRef.current.values());
        const b = calculateDioramaBounds(objs, padding);
        return {
          ...b,
          baseShape: baseConfigRef.current.shape,
          baseSize: baseConfigRef.current.size,
          baseColor: baseConfigRef.current.sideColor,
          baseTopColor: baseConfigRef.current.topColor,
          snowSeed: baseConfigRef.current.snowSeed,
          snowDepth: baseConfigRef.current.snowDepth,
        };
      },
      triggerWrapAnimation: ({ target, bounds, wrappingColor, ribbonColor, onComplete }) => {
        const transform = transformRef.current;
        if (transform) transform.detach();
        if (selectionRingRef.current) selectionRingRef.current.visible = false;

        const startT = target === 'wrap' ? 0 : 1;
        const endT = target === 'wrap' ? 1 : 0;
        rebuildWrapRig(bounds, wrappingColor, ribbonColor, startT);

        wrapAnimRef.current = {
          active: true,
          current: startT,
          target: endT,
          onComplete,
        };

        const maxDim = Math.max(bounds.width, bounds.depth, bounds.height);
        const dist = Math.max(6.8, maxDim * 1.95);
        cameraGoalRef.current = {
          active: true,
          position: new THREE.Vector3(
            bounds.centerX + dist * 0.68,
            bounds.height + dist * 0.45,
            bounds.centerZ + dist * 0.72,
          ),
          target: new THREE.Vector3(bounds.centerX, bounds.height * 0.45, bounds.centerZ),
        };
        requestRenderRef.current();
      },
      clearWrapBox: () => {
        const scene = sceneRef.current;
        if (scene && wrapRigRef.current) {
          scene.remove(wrapRigRef.current.root);
          wrapRigRef.current.dispose();
          wrapRigRef.current = null;
        }
        wrapAnimRef.current = { active: false, current: 0, target: 0 };
        requestRenderRef.current();
      },
    }));

    // Mount Three.js scene once
    useEffect(() => {
      const mount = mountRef.current;
      if (!mount) return;

      const isSoftwareGl = detectSoftwareWebGL();
      isSoftwareGlRef.current = isSoftwareGl;

      const renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      mount.appendChild(renderer.domElement);
      rendererRef.current = renderer;

      const scene = new THREE.Scene();
      const initialBg =
        theme === 'latte'
          ? mood?.lightBackdrop ?? '#292c3c'
          : mood?.darkBackdrop ?? '#c8d9df';
      scene.background = new THREE.Color(initialBg);
      scene.fog = new THREE.Fog(initialBg, 22, 52);
      sceneRef.current = scene;

      // RoomEnvironment procedural studio reflections
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      scene.environment = envTex;
      pmrem.dispose();

      const camera = new THREE.PerspectiveCamera(
        42,
        Math.max(1, mount.clientWidth) / Math.max(1, mount.clientHeight),
        0.1,
        120,
      );
      camera.position.set(7.6, 6.0, 8.4);
      cameraRef.current = camera;

      const hemi = new THREE.HemisphereLight('#eef6f9', '#9ab0ba', 1.08);
      scene.add(hemi);
      hemiLightRef.current = hemi;

      const keyLight = new THREE.DirectionalLight('#ffe8cf', 2.25);
      keyLight.position.set(9.5, 7.6, 5.2);
      keyLight.castShadow = !isSoftwareGl;
      keyLight.shadow.mapSize.set(2048, 2048);
      keyLight.shadow.camera.left = -9.5;
      keyLight.shadow.camera.right = 9.5;
      keyLight.shadow.camera.top = 9.5;
      keyLight.shadow.camera.bottom = -9.5;
      keyLight.shadow.camera.near = 2;
      keyLight.shadow.camera.far = 34;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.025;
      scene.add(keyLight);

      const rimLight = new THREE.DirectionalLight('#f5a97f', 0.85);
      rimLight.position.set(-8, 4.8, -6.5);
      scene.add(rimLight);
      rimLightRef.current = rimLight;

      // Occasion-aware ambient particles (460 sprites) supporting snow, petals, sparks, gulal, stars & kite confetti
      const getOrCreateParticleTexture = (shape: ParticleShape): THREE.CanvasTexture => {
        const cache = particleTexturesRef.current;
        const existing = cache[shape];
        if (existing) return existing;
        const tex =
          shape === 'petal'
            ? createPetalTexture()
            : shape === 'spark'
              ? createSparkTexture()
              : shape === 'star'
                ? createStarTexture()
                : shape === 'powder'
                  ? createPowderTexture()
                  : shape === 'diamond'
                    ? createConfettiDiamondTexture()
                    : createSnowflakeTexture();
        cache[shape] = tex;
        return tex;
      };

      const initPreset = particlePresetRef.current;
      const snowTex = getOrCreateParticleTexture(initPreset.shape);
      const snowGroup = new THREE.Group();
      snowGroup.visible = snowEnabledRef.current && initPreset.id !== 'valentines';

      const snowCount = 460;
      const snowSpread = 12.0;
      const snowPositions = new Float32Array(snowCount * 3);
      const snowSizes = new Float32Array(snowCount);
      const snowAlphas = new Float32Array(snowCount);
      const snowColors = new Float32Array(snowCount * 3);
      const snowSpeeds = new Float32Array(snowCount);
      const snowPhases = new Float32Array(snowCount);
      const snowDrifts = new Float32Array(snowCount);

      const tmpColor = new THREE.Color();
      for (let i = 0; i < snowCount; i++) {
        snowPositions[i * 3] = (Math.random() - 0.5) * snowSpread * 2;
        snowPositions[i * 3 + 1] = Math.random() * 14.5 - 1.5;
        snowPositions[i * 3 + 2] = (Math.random() - 0.5) * snowSpread * 2;

        const r = Math.random();
        const sz =
          initPreset.sizeMin + Math.pow(r, 1.3) * (initPreset.sizeMax - initPreset.sizeMin);
        snowSizes[i] = sz;
        snowAlphas[i] =
          initPreset.alphaMin + Math.random() * (initPreset.alphaMax - initPreset.alphaMin);
        tmpColor.set(initPreset.colors[i % initPreset.colors.length]);
        snowColors[i * 3] = tmpColor.r;
        snowColors[i * 3 + 1] = tmpColor.g;
        snowColors[i * 3 + 2] = tmpColor.b;
        snowSpeeds[i] = (0.52 + sz * 1.35 + Math.random() * 0.42) * initPreset.speedMul;
        snowPhases[i] = Math.random() * Math.PI * 2;
        snowDrifts[i] = (0.25 + Math.random() * 0.52) * initPreset.driftMul;
      }

      const snowGeo = new THREE.BufferGeometry();
      snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
      snowGeo.setAttribute('aSize', new THREE.BufferAttribute(snowSizes, 1));
      snowGeo.setAttribute('aAlpha', new THREE.BufferAttribute(snowAlphas, 1));
      snowGeo.setAttribute('aColor', new THREE.BufferAttribute(snowColors, 3));

      const snowMat = new THREE.ShaderMaterial({
        uniforms: {
          uMap: { value: snowTex },
          uPixelRatio: { value: renderer.getPixelRatio() },
        },
        vertexShader: `
          attribute float aSize;
          attribute float aAlpha;
          attribute vec3 aColor;
          varying float vAlpha;
          varying vec3 vColor;
          uniform float uPixelRatio;
          void main() {
            vAlpha = aAlpha;
            vColor = aColor;
            vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
            gl_PointSize = clamp(aSize * uPixelRatio * (330.0 / max(1.0, -mvPosition.z)), 2.5, 48.0);
            gl_Position = projectionMatrix * mvPosition;
          }
        `,
        fragmentShader: `
          uniform sampler2D uMap;
          varying float vAlpha;
          varying vec3 vColor;
          void main() {
            vec4 tex = texture2D(uMap, gl_PointCoord);
            if (tex.a < 0.04) discard;
            gl_FragColor = vec4(tex.rgb * vColor, tex.a * vAlpha);
          }
        `,
        transparent: true,
        depthWrite: false,
      });

      const snowPoints = new THREE.Points(snowGeo, snowMat);
      snowPoints.frustumCulled = false;
      snowGroup.add(snowPoints);
      scene.add(snowGroup);
      snowGroupRef.current = snowGroup;
      particleGeoRef.current = snowGeo;
      particleMatRef.current = snowMat;
      particleArraysRef.current = {
        count: snowCount,
        spread: snowSpread,
        positions: snowPositions,
        sizes: snowSizes,
        alphas: snowAlphas,
        colors: snowColors,
        speeds: snowSpeeds,
        phases: snowPhases,
        drifts: snowDrifts,
      };

      // Selection ground indicator ring
      const selRing = new THREE.Mesh(
        new THREE.RingGeometry(0.68, 0.78, 36),
        new THREE.MeshBasicMaterial({
          color: '#f5a97f',
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.92,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
        }),
      );
      selRing.rotation.x = -Math.PI / 2;
      selRing.position.y = 0.035;
      selRing.visible = false;
      scene.add(selRing);
      selectionRingRef.current = selRing;

      // Placed diorama models container
      const modelsGroup = new THREE.Group();
      scene.add(modelsGroup);
      modelsGroupRef.current = modelsGroup;

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.06;
      controls.enablePan = true;
      controls.screenSpacePanning = false; // Google Earth horizontal ground-plane dragging
      controls.panSpeed = 1.05;
      controls.rotateSpeed = 0.85;
      controls.zoomSpeed = 1.05;
      controls.minDistance = 1.9;
      controls.maxDistance = 26;
      controls.maxPolarAngle = Math.PI / 2 - 0.03;
      controls.mouseButtons = {
        LEFT: THREE.MOUSE.PAN,
        MIDDLE: THREE.MOUSE.DOLLY,
        RIGHT: THREE.MOUSE.ROTATE,
      };
      controls.touches = {
        ONE: THREE.TOUCH.PAN,
        TWO: THREE.TOUCH.DOLLY_ROTATE,
      };
      controls.target.set(0, 0.72, 0);
      controls.update();
      controlsRef.current = controls;

      const transformControls = new TransformControls(camera, renderer.domElement);
      transformControls.setSize(0.88);
      transformControls.setSpace('local');
      const tcHelper =
        typeof (transformControls as unknown as { getHelper?: () => THREE.Object3D }).getHelper ===
        'function'
          ? (transformControls as unknown as { getHelper: () => THREE.Object3D }).getHelper()
          : (transformControls as unknown as THREE.Object3D);
      scene.add(tcHelper);
      transformRef.current = transformControls;

      let frameId = 0;
      let renderBusy = false;
      let renderDirty = false;
      let disposed = false;

      const afterDraw = (cb: () => void) => {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        if (!sync) {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        const poll = () => {
          if (disposed) {
            gl.deleteSync(sync);
            return;
          }
          const state = gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      };

      const clock = new THREE.Clock();
      let snowTime = 0;

      const requestRender = () => {
        if (disposed) return;
        if (renderBusy) {
          renderDirty = true;
          return;
        }
        renderBusy = true;
        frameId = requestAnimationFrame(() => {
          if (disposed) return;
          renderDirty = false;
          const dt = Math.min(clock.getDelta(), 0.05);
          let keepAnimating = false;

          // Update occasion-aware ambient particles smoothly
          if (snowEnabledRef.current) {
            snowTime += dt;
            const dir = particlePresetRef.current.direction;
            const posAttr = snowGeo.attributes.position as THREE.BufferAttribute;
            for (let i = 0; i < snowCount; i++) {
              const idx = i * 3;
              snowPositions[idx + 1] += dir * snowSpeeds[i] * dt;
              snowPositions[idx] += Math.sin(snowTime * 0.85 + snowPhases[i]) * snowDrifts[i] * dt;
              snowPositions[idx + 2] += Math.cos(snowTime * 0.68 + snowPhases[i]) * snowDrifts[i] * 0.68 * dt;
              if (dir < 0 && snowPositions[idx + 1] < -1.8) {
                snowPositions[idx + 1] = 12.2 + Math.random() * 1.8;
                snowPositions[idx] = (Math.random() - 0.5) * snowSpread * 2;
                snowPositions[idx + 2] = (Math.random() - 0.5) * snowSpread * 2;
              } else if (dir > 0 && snowPositions[idx + 1] > 12.8) {
                snowPositions[idx + 1] = -1.4 + Math.random() * 1.2;
                snowPositions[idx] = (Math.random() - 0.5) * snowSpread * 2;
                snowPositions[idx + 2] = (Math.random() - 0.5) * snowSpread * 2;
              }
            }
            posAttr.needsUpdate = true;
            keepAnimating = true;
          }

          const anim = wrapAnimRef.current;
          if (anim.active && wrapRigRef.current) {
            const speed = isSoftwareGl ? 1.55 : 0.92;
            const dir = anim.target > anim.current ? 1 : -1;
            anim.current += dir * dt * speed;
            if (
              (dir > 0 && anim.current >= anim.target) ||
              (dir < 0 && anim.current <= anim.target)
            ) {
              anim.current = anim.target;
              anim.active = false;
              wrapRigRef.current.setProgress(anim.current);
              const cb = anim.onComplete;
              anim.onComplete = undefined;
              cb?.();
            } else {
              wrapRigRef.current.setProgress(anim.current);
              keepAnimating = true;
            }
          }

          const goal = cameraGoalRef.current;
          if (goal.active) {
            const k = isSoftwareGl ? 10 : 5.5;
            const alpha = 1 - Math.exp(-k * dt);
            camera.position.lerp(goal.position, alpha);
            controls.target.lerp(goal.target, alpha);
            if (camera.position.distanceTo(goal.position) < 0.04) {
              camera.position.copy(goal.position);
              controls.target.copy(goal.target);
              goal.active = false;
            } else {
              keepAnimating = true;
            }
          }

          const attached = transformControls.object;
          if (attached && selRing.visible) {
            selRing.position.x = attached.position.x;
            selRing.position.z = attached.position.z;
            selRing.position.y = heightFnRef.current(attached.position.x, attached.position.z) + 0.035;
          }

          controls.update();
          renderer.render(scene, camera);

          const done = () => {
            renderBusy = false;
            if (renderDirty || keepAnimating) requestRender();
          };
          if (isSoftwareGl) afterDraw(done);
          else done();
        });
      };
      requestRenderRef.current = requestRender;

      controls.addEventListener('start', () => {
        cameraGoalRef.current.active = false;
      });
      controls.addEventListener('change', () => {
        // Clamp Google Earth ground-plane pan target so the board always stays reachable
        controls.target.x = Math.max(-9, Math.min(9, controls.target.x));
        controls.target.z = Math.max(-9, Math.min(9, controls.target.z));
        controls.target.y = Math.max(0, Math.min(3.5, controls.target.y));
        requestRender();
      });

      transformControls.addEventListener('dragging-changed', (e) => {
        const dragging = Boolean((e as unknown as { value: boolean }).value);
        isDraggingGizmoRef.current = dragging;
        controls.enabled = !dragging && !isDraggingDirectRef.current;
        if (!dragging && transformControls.object) {
          const obj = transformControls.object;
          const id = obj.userData.instanceId as string | undefined;
          if (id) {
            onObjectTransformRef.current(id, {
              position: [
                Number(obj.position.x.toFixed(2)),
                Number(clampY(obj.position.x, obj.position.y, obj.position.z).toFixed(2)),
                Number(obj.position.z.toFixed(2)),
              ],
              rotation: [
                Number(obj.rotation.x.toFixed(3)),
                Number(obj.rotation.y.toFixed(3)),
                Number(obj.rotation.z.toFixed(3)),
              ],
              scale: [
                Number(obj.scale.x.toFixed(2)),
                Number(obj.scale.y.toFixed(2)),
                Number(obj.scale.z.toFixed(2)),
              ],
            });
            onTransformCommitRef.current?.();
          }
        }
      });

      transformControls.addEventListener('objectChange', () => {
        const obj = transformControls.object;
        if (!obj) return;
        const [cx, cz] = clampFnRef.current(obj.position.x, obj.position.z, 0.55);
        obj.position.x = cx;
        obj.position.z = cz;
        obj.position.y = clampY(cx, obj.position.y, cz);

        // Allow independent non-uniform X, Y, Z scaling within safe limits
        if (transformControls.getMode() === 'scale') {
          obj.scale.x = Math.max(0.3, Math.min(2.6, obj.scale.x));
          obj.scale.y = Math.max(0.3, Math.min(2.6, obj.scale.y));
          obj.scale.z = Math.max(0.3, Math.min(2.6, obj.scale.z));
        }

        selRing.position.x = cx;
        selRing.position.z = cz;
        selRing.position.y = heightFnRef.current(cx, cz) + 0.035;
        requestRender();
      });

      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2();
      const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      const planeHit = new THREE.Vector3();
      const dragOffset = new THREE.Vector3();
      let directDragObj: THREE.Group | null = null;
      let directDragStartY = 0;
      let directDragStartClientY = 0;
      let directDragMoved = false;
      let downPos = { x: 0, y: 0 };
      let lastTapTime = 0;
      let lastTapPos = { x: 0, y: 0 };
      let isDoubleClickOrbit = false;

      const updatePointerNdc = (ev: PointerEvent) => {
        const rect = renderer.domElement.getBoundingClientRect();
        pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
        pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      };

      // Capture phase runs BEFORE OrbitControls' pointerdown listener so:
      // - Dragging directly on a gift in Move mode => freely glide it in ANY 360° direction (Shift+drag lifts up/down)
      // - Single click & drag empty space => PAN board across ground plane
      // - Double click & drag => ORBIT / tilt camera around board
      const handlePointerDownCapture = (ev: PointerEvent) => {
        if (ev.button !== 0 || ev.pointerType === 'touch') return;
        downPos = { x: ev.clientX, y: ev.clientY };

        // Check if clicking directly on a gift while NOT interacting with the gizmo handles
        const tcActive = Boolean((transformControls as unknown as { axis?: string | null }).axis);
        if (
          !readOnlyRef.current &&
          !wrappedRef.current &&
          gizmoModeRef.current === 'translate' &&
          !tcActive &&
          !isDraggingGizmoRef.current
        ) {
          updatePointerNdc(ev);
          raycaster.setFromCamera(pointer, camera);
          const hits = raycaster.intersectObjects(modelsGroup.children, true);
          if (hits.length > 0) {
            let curr: THREE.Object3D | null = hits[0].object;
            while (curr && curr.parent !== modelsGroup) curr = curr.parent;
            if (curr instanceof THREE.Group) {
              const id = curr.userData.instanceId as string | undefined;
              if (id && id === selectedIdRef.current) {
                // Start smooth free-direction dragging right on the object
                isDraggingDirectRef.current = true;
                directDragObj = curr;
                directDragMoved = false;
                directDragStartY = curr.position.y;
                directDragStartClientY = ev.clientY;
                dragPlane.set(new THREE.Vector3(0, 1, 0), -curr.position.y);
                if (raycaster.ray.intersectPlane(dragPlane, planeHit)) {
                  dragOffset.set(curr.position.x - planeHit.x, 0, curr.position.z - planeHit.z);
                } else {
                  dragOffset.set(0, 0, 0);
                }
                controls.enabled = false;
                renderer.domElement.style.cursor = 'grabbing';
                ev.stopPropagation();
                return;
              }
            }
          }
        }

        const now = performance.now();
        const distFromLast = Math.hypot(ev.clientX - lastTapPos.x, ev.clientY - lastTapPos.y);
        const isSecondClick = now - lastTapTime < 360 && distFromLast < 30;

        if (isSecondClick) {
          isDoubleClickOrbit = true;
          controls.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
          renderer.domElement.style.cursor = 'move';
          // Reset so a third click starts fresh as single-click pan
          lastTapTime = 0;
        } else {
          isDoubleClickOrbit = false;
          controls.mouseButtons.LEFT = THREE.MOUSE.PAN;
          renderer.domElement.style.cursor = 'grabbing';
          lastTapTime = now;
          lastTapPos = { x: ev.clientX, y: ev.clientY };
        }
      };

      const handlePointerMove = (ev: PointerEvent) => {
        if (isDraggingDirectRef.current && directDragObj) {
          const dist = Math.hypot(ev.clientX - downPos.x, ev.clientY - downPos.y);
          if (dist > 3) directDragMoved = true;
          if (ev.shiftKey) {
            const deltaY = (directDragStartClientY - ev.clientY) * 0.015;
            const nextY = clampY(directDragObj.position.x, directDragStartY + deltaY, directDragObj.position.z);
            directDragObj.position.y = nextY;
          } else {
            updatePointerNdc(ev);
            raycaster.setFromCamera(pointer, camera);
            if (raycaster.ray.intersectPlane(dragPlane, planeHit)) {
              const targetX = planeHit.x + dragOffset.x;
              const targetZ = planeHit.z + dragOffset.z;
              const [cx, cz] = clampFnRef.current(targetX, targetZ, 0.55);
              directDragObj.position.x = cx;
              directDragObj.position.z = cz;
              directDragObj.position.y = clampY(cx, directDragObj.position.y, cz);
            }
          }
          selRing.position.x = directDragObj.position.x;
          selRing.position.z = directDragObj.position.z;
          selRing.position.y = heightFnRef.current(directDragObj.position.x, directDragObj.position.z) + 0.035;
          requestRender();
          return;
        }

        // Subtle hover cursor cue when pointing at a gift
        if (!readOnlyRef.current && !wrappedRef.current && !isDraggingGizmoRef.current && ev.buttons === 0) {
          updatePointerNdc(ev);
          raycaster.setFromCamera(pointer, camera);
          const hits = raycaster.intersectObjects(modelsGroup.children, true);
          if (hits.length > 0) {
            let curr: THREE.Object3D | null = hits[0].object;
            while (curr && curr.parent !== modelsGroup) curr = curr.parent;
            const id = curr?.userData.instanceId as string | undefined;
            renderer.domElement.style.cursor =
              id && id === selectedIdRef.current && gizmoModeRef.current === 'translate'
                ? 'move'
                : 'pointer';
          } else {
            renderer.domElement.style.cursor = 'grab';
          }
        }
      };

      const finishDirectDrag = () => {
        if (!isDraggingDirectRef.current) return;
        const obj = directDragObj;
        const moved = directDragMoved;
        isDraggingDirectRef.current = false;
        directDragObj = null;
        directDragMoved = false;
        controls.enabled = !isDraggingGizmoRef.current;
        renderer.domElement.style.cursor = 'grab';
        if (obj && moved) {
          const id = obj.userData.instanceId as string | undefined;
          if (id) {
            onObjectTransformRef.current(id, {
              position: [
                Number(obj.position.x.toFixed(2)),
                Number(clampY(obj.position.x, obj.position.y, obj.position.z).toFixed(2)),
                Number(obj.position.z.toFixed(2)),
              ],
            });
            onTransformCommitRef.current?.();
          }
        }
      };

      const handlePointerEnd = (ev: PointerEvent) => {
        if (isDraggingDirectRef.current) {
          const moved = directDragMoved;
          finishDirectDrag();
          if (moved) return;
        }

        const wasOrbitDrag = isDoubleClickOrbit;
        isDoubleClickOrbit = false;
        controls.mouseButtons.LEFT = THREE.MOUSE.PAN;
        renderer.domElement.style.cursor = 'grab';

        if (readOnlyRef.current || isDraggingGizmoRef.current) return;
        if (wasOrbitDrag) return;
        const moveDist = Math.hypot(ev.clientX - downPos.x, ev.clientY - downPos.y);
        if (moveDist > 6) return;

        updatePointerNdc(ev);
        raycaster.setFromCamera(pointer, camera);
        const hits = raycaster.intersectObjects(modelsGroup.children, true);
        if (hits.length > 0) {
          let curr: THREE.Object3D | null = hits[0].object;
          while (curr && curr.parent !== modelsGroup) curr = curr.parent;
          const id = curr?.userData.instanceId as string | undefined;
          onSelectRef.current(id ?? null);
        } else {
          onSelectRef.current(null);
        }
      };

      const handlePointerCancel = () => {
        finishDirectDrag();
        isDoubleClickOrbit = false;
        controls.mouseButtons.LEFT = THREE.MOUSE.PAN;
        renderer.domElement.style.cursor = 'grab';
      };

      renderer.domElement.style.cursor = 'grab';
      renderer.domElement.addEventListener('pointerdown', handlePointerDownCapture, { capture: true });
      window.addEventListener('pointermove', handlePointerMove);
      renderer.domElement.addEventListener('pointerup', handlePointerEnd);
      renderer.domElement.addEventListener('pointercancel', handlePointerCancel);
      window.addEventListener('pointerup', handlePointerCancel);

      const handleContextLost = (e: Event) => {
        e.preventDefault();
        onContextStatusRef.current?.(true);
      };
      const handleContextRestored = () => {
        onContextStatusRef.current?.(false);
        requestRender();
      };
      renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

      const handleResize = () => {
        if (!mount || disposed) return;
        const w = Math.max(1, mount.clientWidth);
        const h = Math.max(1, mount.clientHeight);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
        requestRender();
      };
      const ro = new ResizeObserver(handleResize);
      ro.observe(mount);
      handleResize();

      if (!isSoftwareGl) renderer.compile(scene, camera);
      requestRender();

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        clearTimeout(frameId);
        ro.disconnect();
        renderer.domElement.removeEventListener('pointerdown', handlePointerDownCapture, { capture: true });
        window.removeEventListener('pointermove', handlePointerMove);
        renderer.domElement.removeEventListener('pointerup', handlePointerEnd);
        renderer.domElement.removeEventListener('pointercancel', handlePointerCancel);
        window.removeEventListener('pointerup', handlePointerCancel);
        renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
        if (plinthRef.current) {
          plinthRef.current.dispose();
          plinthRef.current = null;
        }
        if (wrapRigRef.current) {
          wrapRigRef.current.dispose();
          wrapRigRef.current = null;
        }
        snowGeo.dispose();
        snowMat.dispose();
        Object.values(particleTexturesRef.current).forEach((tex) => tex?.dispose());
        particleTexturesRef.current = {};
        transformControls.dispose();
        controls.dispose();
        envTex.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement);
      };
    }, []);

    // Rebuild plinth cleanly whenever shape, size, colors, or theme change
    useEffect(() => {
      const scene = sceneRef.current;
      const renderer = rendererRef.current;
      if (!scene || !renderer) return;

      const isLight = theme === 'latte';
      const bgHex = isLight
        ? mood?.lightBackdrop ?? '#292c3c'
        : mood?.darkBackdrop ?? '#c8d9df';
      scene.background = new THREE.Color(bgHex);
      if (scene.fog instanceof THREE.Fog) scene.fog.color.set(bgHex);
      if (hemiLightRef.current) {
        hemiLightRef.current.color.set(
          isLight ? '#fff0f5' : mood?.hemiSkyDark ?? '#fff5f8',
        );
        hemiLightRef.current.groundColor.set(
          isLight ? '#a85b7c' : mood?.hemiGroundDark ?? '#d97fa3',
        );
        hemiLightRef.current.intensity = isLight ? 1.1 : 1.12;
      }
      if (rimLightRef.current) {
        rimLightRef.current.color.set(mood?.rimLightColor ?? '#ff69b4');
      }
      if (selectionRingRef.current && selectionRingRef.current.material instanceof THREE.MeshBasicMaterial) {
        selectionRingRef.current.material.color.set(mood?.rimLightColor ?? '#ff69b4');
      }

      if (plinthRef.current) {
        scene.remove(plinthRef.current.group);
        plinthRef.current.dispose();
        plinthRef.current = null;
      }

      const nextPlinth = buildDioramaPlinth({
        shape: baseConfig.shape,
        size: baseConfig.size,
        sideColor: baseConfig.sideColor,
        topColor: baseConfig.topColor,
        isLight,
        maxAnisotropy: renderer.capabilities.getMaxAnisotropy(),
        snowSeed: baseConfig.snowSeed ?? 42,
        snowDepth: baseConfig.snowDepth ?? 0.85,
      });
      scene.add(nextPlinth.group);
      plinthRef.current = nextPlinth;
      clampFnRef.current = nextPlinth.clampPoint;
      heightFnRef.current = nextPlinth.getHeightAt;

      // Keep existing objects safely inside the base footprint and seated cleanly on snow drifts
      for (const [, meshGroup] of modelMapRef.current.entries()) {
        const [cx, cz] = nextPlinth.clampPoint(meshGroup.position.x, meshGroup.position.z, 0.55);
        meshGroup.position.x = cx;
        meshGroup.position.z = cz;
        meshGroup.position.y = clampY(cx, meshGroup.position.y, cz);
      }

      const attached = transformRef.current?.object;
      if (attached && selectionRingRef.current?.visible) {
        selectionRingRef.current.position.x = attached.position.x;
        selectionRingRef.current.position.z = attached.position.z;
        selectionRingRef.current.position.y =
          nextPlinth.getHeightAt(attached.position.x, attached.position.z) + 0.035;
      }

      requestRenderRef.current();
    }, [
      baseConfig.shape,
      baseConfig.size,
      baseConfig.sideColor,
      baseConfig.topColor,
      baseConfig.snowSeed,
      baseConfig.snowDepth,
      theme,
      mood,
    ]);

    // Sync falling/floating particle visibility and wake render loop when turned back on
    useEffect(() => {
      if (snowGroupRef.current) {
        snowGroupRef.current.visible = snowEnabled && particlePresetRef.current.id !== 'valentines';
      }
      requestRenderRef.current();
    }, [snowEnabled]);

    // Swap ambient particle preset (texture, colors, motion) when occasion/festival changes
    useEffect(() => {
      const preset = getStudioParticlePreset(particleTheme);
      particlePresetRef.current = preset;
      if (snowGroupRef.current) {
        snowGroupRef.current.visible = snowEnabledRef.current && preset.id !== 'valentines';
      }
      const geo = particleGeoRef.current;
      const mat = particleMatRef.current;
      const arr = particleArraysRef.current;
      if (!geo || !mat || !arr) return;

      const cache = particleTexturesRef.current;
      let tex = cache[preset.shape];
      if (!tex) {
        tex =
          preset.shape === 'petal'
            ? createPetalTexture()
            : preset.shape === 'spark'
              ? createSparkTexture()
              : preset.shape === 'star'
                ? createStarTexture()
                : preset.shape === 'powder'
                  ? createPowderTexture()
                  : preset.shape === 'diamond'
                    ? createConfettiDiamondTexture()
                    : createSnowflakeTexture();
        cache[preset.shape] = tex;
      }
      mat.uniforms.uMap.value = tex;

      const c = new THREE.Color();
      for (let i = 0; i < arr.count; i++) {
        const r = Math.random();
        const sz = preset.sizeMin + Math.pow(r, 1.3) * (preset.sizeMax - preset.sizeMin);
        arr.sizes[i] = sz;
        arr.alphas[i] = preset.alphaMin + Math.random() * (preset.alphaMax - preset.alphaMin);
        c.set(preset.colors[i % preset.colors.length]);
        arr.colors[i * 3] = c.r;
        arr.colors[i * 3 + 1] = c.g;
        arr.colors[i * 3 + 2] = c.b;
        arr.speeds[i] = (0.52 + sz * 1.35 + Math.random() * 0.42) * preset.speedMul;
        arr.drifts[i] = (0.25 + Math.random() * 0.52) * preset.driftMul;
      }

      (geo.attributes.aSize as THREE.BufferAttribute).needsUpdate = true;
      (geo.attributes.aAlpha as THREE.BufferAttribute).needsUpdate = true;
      (geo.attributes.aColor as THREE.BufferAttribute).needsUpdate = true;
      requestRenderRef.current();
    }, [particleTheme]);

    // Sync placed diorama models (rebuild on modelType or shapeStyle change)
    useEffect(() => {
      const group = modelsGroupRef.current;
      if (!group) return;
      const map = modelMapRef.current;
      const incomingIds = new Set(objects.map((o) => o.instanceId));

      for (const [id, meshGroup] of map.entries()) {
        if (!incomingIds.has(id)) {
          if (transformRef.current?.object === meshGroup) transformRef.current.detach();
          group.remove(meshGroup);
          meshGroup.traverse((c) => {
            if (c instanceof THREE.Mesh) {
              c.geometry.dispose();
              if (Array.isArray(c.material)) c.material.forEach((m) => m.dispose());
              else c.material.dispose();
            }
          });
          map.delete(id);
        }
      }

      for (const item of objects) {
        const desiredStyle = item.shapeStyle ?? 'classic';
        let meshGroup = map.get(item.instanceId);
        if (
          !meshGroup ||
          meshGroup.userData.modelType !== item.modelType ||
          meshGroup.userData.shapeStyle !== desiredStyle
        ) {
          if (meshGroup) {
            if (transformRef.current?.object === meshGroup) transformRef.current.detach();
            group.remove(meshGroup);
            meshGroup.traverse((c) => {
              if (c instanceof THREE.Mesh) {
                c.geometry.dispose();
                if (Array.isArray(c.material)) c.material.forEach((m) => m.dispose());
                else c.material.dispose();
              }
            });
          }
          meshGroup = createDioramaModel(
            item.modelType,
            item.color,
            item.secondaryColor,
            desiredStyle,
          );
          meshGroup.userData.instanceId = item.instanceId;
          meshGroup.userData.modelType = item.modelType;
          meshGroup.userData.shapeStyle = desiredStyle;
          group.add(meshGroup);
          map.set(item.instanceId, meshGroup);
        } else {
          applyObjectColors(meshGroup, item.color, item.secondaryColor);
        }

        if (!isDraggingGizmoRef.current && !isDraggingDirectRef.current) {
          const px = item.position[0];
          const py = item.position[1];
          const pz = item.position[2];
          meshGroup.position.set(px, clampY(px, py, pz), pz);
          meshGroup.rotation.set(item.rotation[0], item.rotation[1], item.rotation[2]);
          meshGroup.scale.set(item.scale[0], item.scale[1], item.scale[2]);
        }
      }

      requestRenderRef.current();
    }, [objects]);

    // Sync selection ring & TransformControls
    useEffect(() => {
      const tc = transformRef.current;
      const selRing = selectionRingRef.current;
      if (!tc || !selRing) return;

      if (readOnly || !selectedId || wrapState?.wrapped) {
        tc.detach();
        selRing.visible = false;
        requestRenderRef.current();
        return;
      }

      const targetObj = modelMapRef.current.get(selectedId);
      if (targetObj) {
        tc.setMode(gizmoMode);
        tc.showX = true;
        tc.showY = true;
        tc.showZ = true;
        tc.setSpace(gizmoMode === 'rotate' ? 'world' : 'local');
        tc.attach(targetObj);
        selRing.visible = true;
        selRing.position.x = targetObj.position.x;
        selRing.position.z = targetObj.position.z;
        selRing.position.y = heightFnRef.current(targetObj.position.x, targetObj.position.z) + 0.035;
        targetObj.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(targetObj);
        const s = box.getSize(_vec3);
        const radius = Math.max(0.55, Math.hypot(s.x, s.z) * 0.55);
        selRing.scale.setScalar(radius / 0.72);
      } else {
        tc.detach();
        selRing.visible = false;
      }
      requestRenderRef.current();
    }, [selectedId, gizmoMode, readOnly, objects, wrapState?.wrapped]);

    useEffect(() => {
      if (!wrapState?.bounds) return;
      if (wrapAnimRef.current.active) return;
      if (wrapState.wrapped) {
        rebuildWrapRig(
          wrapState.bounds,
          wrapState.wrappingColor,
          wrapState.ribbonColor,
          1,
        );
        requestRenderRef.current();
      }
    }, [wrapState?.wrapped, wrapState?.bounds, wrapState?.wrappingColor, wrapState?.ribbonColor]);

    return (
      <div
        ref={mountRef}
        className="w-full h-full absolute inset-0"
        style={{
          backgroundColor:
            theme === 'latte'
              ? mood?.lightBackdrop ?? '#292c3c'
              : mood?.darkBackdrop ?? '#c8d9df',
        }}
      />
    );
  },
);
