import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowDown,
  ArrowDownLeft,
  ArrowDownRight,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowUpLeft,
  ArrowUpRight,
  Box,
  ChevronDown,
  ChevronUp,
  Circle,
  Copy,
  Crosshair,
  Gift,
  GripHorizontal,
  HelpCircle,
  Hexagon,
  Layers,
  Lock,
  Move,
  Palette,
  PackageOpen,
  RectangleHorizontal,
  Redo2,
  RotateCcw,
  RotateCw,
  Save,
  Send,
  Scaling,
  Search,
  Shuffle,
  Snowflake,
  Sparkles,
  Square,
  Trash2,
  Triangle,
  Undo2,
  Unlock,
  X,
} from 'lucide-react';
import { api } from '../../lib/api';
import { SendGiftModal } from '../gifts/SendGiftModal';
import { GiftBoxIllustration } from '../gifts/GiftsGalleryView';
import { useAuth } from '../../contexts/AuthContext';
import { useFestival } from '../../contexts/FestivalContext';
import { useTheme } from '../../contexts/ThemeContext';
import { useToast } from '../../contexts/ToastContext';
import type { FestivalThemeId } from '../../shared/festivals';
import {
  FESTIVAL_CATALOG_LABELS,
  FESTIVAL_GIFT_CATALOG,
} from '../../shared/festivalCatalog';
import { PREPARED_GIFTS, type PreparedGiftTemplate } from '../../shared/preparedGifts';
import {
  BASE_SHAPE_OPTIONS,
  MODEL_CATALOG,
  OBJECT_SHAPE_OPTIONS,
  PADDING_VALUES,
  inferSeasonFromMonth,
  type BaseShape,
  type ConnectionItem,
  type DioramaObjectData,
  type GiftBoundsData,
  type ModelCatalogItem,
  type ModelCategory,
  type ModelType,
  type ObjectShapeStyle,
  type OccasionItem,
  type PaddingLevel,
} from '../../shared/models';
import {
  ALL_OBJECT_SWATCHES,
  MACCHIATO_SWATCHES,
  OCCASION_STUDIO_PALETTES,
  getOccasionPalette,
} from '../../shared/palette';
import { ColorSwatchPicker } from '../../components/ColorSwatchPicker';
import { ScrollBarControl } from '../../components/ScrollBarControl';
import {
  DioramaCanvas,
  type DioramaCanvasHandle,
  type GizmoMode,
} from './DioramaCanvas';
import { STUDIO_PARTICLE_PRESETS, getStudioParticlePreset } from './particlePresets';
import { playCozyChime } from './audioChime';
import { ModelPreviewThumb } from './ModelPreviewThumb';
import { FestivalAmbientOverlay } from '../festivals/FestivalDecorations';

type DockTab = 'objects' | 'prepared' | 'base' | 'edit' | 'colors' | 'wrap';

function createDefaultStarterScene(): DioramaObjectData[] {
  return [
    {
      instanceId: 'starter-cake',
      modelType: 'birthday_cake',
      position: [0, 0, -0.25],
      rotation: [0, 0.2, 0],
      scale: [1.05, 1.05, 1.05],
      color: '#f5bde6',
      secondaryColor: '#eed49f',
      shapeStyle: 'classic',
    },
    {
      instanceId: 'starter-balloons',
      modelType: 'balloon_bouquet',
      position: [-1.4, 0, -0.8],
      rotation: [0, 0.35, 0],
      scale: [1, 1, 1],
      color: '#7dc4e4',
      secondaryColor: '#f5bde6',
      shapeStyle: 'classic',
    },
    {
      instanceId: 'starter-bear',
      modelType: 'teddy_bear',
      position: [1.35, 0, 0.15],
      rotation: [0, -0.55, 0],
      scale: [1, 1, 1],
      color: '#f5a97f',
      secondaryColor: '#ed8796',
      shapeStyle: 'classic',
    },
    {
      instanceId: 'starter-gift',
      modelType: 'gift_box',
      position: [-0.95, 0, 0.9],
      rotation: [0, 0.45, 0],
      scale: [0.85, 0.85, 0.85],
      color: '#f5a97f',
      secondaryColor: '#eed49f',
      shapeStyle: 'classic',
    },
    {
      instanceId: 'starter-flowers',
      modelType: 'flower_bouquet',
      position: [0.65, 0, 1.1],
      rotation: [0, -0.35, 0],
      scale: [0.95, 0.95, 0.95],
      color: '#ed8796',
      secondaryColor: '#f4dbd6',
      shapeStyle: 'classic',
    },
  ];
}

function makeInstanceId() {
  return `obj-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function BaseShapeIcon({ shape }: { shape: BaseShape }) {
  switch (shape) {
    case 'round':
      return <Circle className="h-4 w-4" />;
    case 'rectangle':
      return <RectangleHorizontal className="h-4 w-4" />;
    case 'square':
      return <Square className="h-4 w-4" />;
    case 'triangle':
      return <Triangle className="h-4 w-4" />;
    case 'hexagon':
      return <Hexagon className="h-4 w-4" />;
  }
}

const CUSTOM_REASON = '__custom';

export function GiftStudioView() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { refreshProfile } = useAuth();
  const { activeThemeId, detectedFestival, apiState } = useFestival();
  const { theme } = useTheme();
  const { showToast } = useToast();

  const giftIdParam = searchParams.get('giftId');
  const recipientParam = searchParams.get('recipient');
  const modeParam = searchParams.get('mode');
  const isUnwrapViewer = modeParam === 'unwrap' && Boolean(giftIdParam);

  const canvasRef = useRef<DioramaCanvasHandle | null>(null);

  const [objects, setObjects] = useState<DioramaObjectData[]>(() =>
    giftIdParam ? [] : createDefaultStarterScene(),
  );
  const [historyPast, setHistoryPast] = useState<DioramaObjectData[][]>([]);
  const [historyFuture, setHistoryFuture] = useState<DioramaObjectData[][]>([]);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [gizmoMode, setGizmoMode] = useState<GizmoMode>('translate');
  const [snowEnabled, setSnowEnabled] = useState<boolean>(() => activeThemeId !== 'default');
  const [particleOverride, setParticleOverride] = useState<FestivalThemeId | null>(null);
  const [lockRatio, setLockRatio] = useState(false);
  const tabParam = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<DockTab>(() =>
    tabParam === 'prepared' ? 'prepared' : 'objects',
  );
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<ModelCategory | 'all'>('all');
  const [festivalFilter, setFestivalFilter] = useState<FestivalThemeId | 'all' | 'classic'>(() =>
    activeThemeId !== 'default' ? activeThemeId : 'all',
  );
  const [draggingCatalogItem, setDraggingCatalogItem] = useState<
    (ModelCatalogItem & { id?: string }) | null
  >(null);
  const catalogDragRef = useRef<{
    item: ModelCatalogItem & { id?: string };
    startX: number;
    startY: number;
    started3D: boolean;
  } | null>(null);
  const suppressCatalogClickRef = useRef(false);
  const handleAddObjectRef = useRef<
    (
      modelOrItem: ModelType | ModelCatalogItem,
      dropPosition?: [number, number, number],
    ) => void
  >(() => {});
  const [preparingId, setPreparingId] = useState<string | null>(null);
  const [preparedCreatedIds, setPreparedCreatedIds] = useState<Record<string, number>>({});
  const [unwrapHint, setUnwrapHint] = useState(false);
  const unwrapHintTimerRef = useRef<number | null>(null);
  const [objectSearch, setObjectSearch] = useState('');
  const [otherFestivalsPos, setOtherFestivalsPos] = useState<{ left: number; bottom: number } | null>(null);

  // Draggable Show/Hide Controls handle state
  const studioRootRef = useRef<HTMLDivElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const quickBarRef = useRef<HTMLDivElement | null>(null);
  const quickEditIdRef = useRef<string | null>(null);
  const [quickEdit, setQuickEdit] = useState<{
    id: string;
    x: number;
    y: number;
    activeAction: GizmoMode | null;
  } | null>(null);
  quickEditIdRef.current = quickEdit?.id ?? null;

  const positionQuickBar = useCallback((x: number, y: number, visible: boolean) => {
    const bar = quickBarRef.current;
    const vp = viewportRef.current;
    if (!bar || !vp) return;
    if (!visible) {
      bar.style.opacity = '0';
      bar.style.pointerEvents = 'none';
      return;
    }
    const vw = vp.clientWidth || 800;
    const vh = vp.clientHeight || 500;
    const halfW = (bar.offsetWidth || 280) / 2;
    const barH = bar.offsetHeight || 48;
    const clampedX = Math.max(halfW + 10, Math.min(vw - halfW - 10, x));
    const clampedY = Math.max(barH + 14, Math.min(vh - 14, y - 10));
    bar.style.left = `${clampedX}px`;
    bar.style.top = `${clampedY}px`;
    bar.style.opacity = '1';
    bar.style.pointerEvents = 'auto';
  }, []);

  useEffect(() => {
    if (!quickEdit) return;
    const id = window.requestAnimationFrame(() => {
      const pos = canvasRef.current?.getObjectScreenPosition(quickEdit.id);
      if (pos) positionQuickBar(pos.x, pos.y, true);
    });
    return () => window.cancelAnimationFrame(id);
  }, [quickEdit, positionQuickBar]);
  const [controlsTogglePos, setControlsTogglePos] = useState<{ x: number; y: number } | null>(null);
  const [draggingToggle, setDraggingToggle] = useState(false);
  const toggleDragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  }>({ active: false, moved: false, startX: 0, startY: 0, originX: 0, originY: 0 });
  const toggleBtnRef = useRef<HTMLButtonElement | null>(null);

  // Placement guide (auto-shown gently on first visit, toggleable anytime)
  const [guideOpen, setGuideOpen] = useState<boolean>(() => {
    try {
      return localStorage.getItem('kinfetti_studio_guide_seen') !== '1';
    } catch {
      return true;
    }
  });
  const dismissGuide = useCallback(() => {
    setGuideOpen(false);
    try {
      localStorage.setItem('kinfetti_studio_guide_seen', '1');
    } catch {
      // ignore storage failure
    }
  }, []);

  // Refs for scrollable containers managed by ScrollBarControl
  const catalogScrollRef = useRef<HTMLDivElement | null>(null);
  const preparedScrollRef = useRef<HTMLDivElement | null>(null);
  const dockTabsScrollRef = useRef<HTMLDivElement | null>(null);
  const categoryScrollRef = useRef<HTMLDivElement | null>(null);
  const otherFestivalsScrollRef = useRef<HTMLDivElement | null>(null);
  const tabContentScrollRef = useRef<HTMLDivElement | null>(null);

  // Festivals pinned up front: happening now or ended within 10 days (late gifts), plus the single next festival
  // if it starts within 30 days. Everything else goes under "Other festivals".
  const pinnedFestivals = useMemo(() => {
    // Older/cached API responses lack giftFestivals; rebuild the same window from the fields they do have.
    const fallback = [
      apiState?.activeFestival ?? detectedFestival,
      apiState?.recentFestival ?? null,
      ...(apiState?.upcomingFestivals ?? []),
    ].filter((e): e is NonNullable<typeof e> => Boolean(e));
    const events = apiState?.giftFestivals ?? fallback;
    const out: Array<{ id: FestivalThemeId; tag: string }> = [];
    const add = (id: FestivalThemeId, tag: string) => {
      if (id !== 'default' && !out.some((o) => o.id === id)) out.push({ id, tag });
    };
    for (const e of events) {
      if (e.isOngoing) add(e.themeId, 'now');
    }
    for (const e of events) {
      if (!e.isOngoing && e.daysSinceEnd >= 1 && e.daysSinceEnd <= 10) {
        add(e.themeId, e.daysSinceEnd === 1 ? 'ended yesterday' : `ended ${e.daysSinceEnd}d ago`);
      }
    }
    const next = events
      .filter((e) => !e.isOngoing && e.daysRemaining > 0 && e.daysRemaining <= 30)
      .sort((x, y) => x.daysRemaining - y.daysRemaining)[0];
    if (next) add(next.themeId, next.daysRemaining === 1 ? 'tomorrow' : `in ${next.daysRemaining}d`);
    return out;
  }, [apiState, detectedFestival]);

  const selectFestivalFilter = (id: FestivalThemeId | 'all' | 'classic') => {
    setFestivalFilter(id);
    playCozyChime('select');
    if (id !== 'all' && id !== 'classic') {
      setParticleOverride(id);
      setSnowEnabled(true);
    } else if (activeThemeId === 'default') {
      setParticleOverride(null);
      setSnowEnabled(false);
    }
  };

  useEffect(() => {
    if (activeThemeId === 'default') {
      setParticleOverride(null);
      setSnowEnabled(false);
    } else {
      setParticleOverride(null);
      setSnowEnabled(true);
    }
  }, [activeThemeId]);

  const activeParticleTheme: FestivalThemeId =
    particleOverride ?? (activeThemeId !== 'default' ? activeThemeId : 'christmas');
  const activeParticlePreset = getStudioParticlePreset(activeParticleTheme);

  // Customizable Diorama Base state (Round, Rectangle, Square, Triangle, Hexagon)
  const initialMoodPalette = getOccasionPalette(activeThemeId === 'default' ? 'custom' : activeThemeId);
  const [baseShape, setBaseShape] = useState<BaseShape>('round');
  const [baseSize, setBaseSize] = useState<number>(1.0);
  const [baseSideColor, setBaseSideColor] = useState<string>(initialMoodPalette.baseSideColor);
  const [baseTopColor, setBaseTopColor] = useState<string>(initialMoodPalette.baseTopColor);
  const [snowSeed, setSnowSeed] = useState<number>(() => Math.floor(Math.random() * 9000) + 100);
  const [snowDepth, setSnowDepth] = useState<number>(0.85);
  const [moodSlug, setMoodSlug] = useState<string>(initialMoodPalette.slug);

  const [connections, setConnections] = useState<ConnectionItem[]>([]);
  const [occasions, setOccasions] = useState<OccasionItem[]>([]);
  const [editingGiftId, setEditingGiftId] = useState<number | null>(
    giftIdParam ? Number(giftIdParam) : null,
  );
  const receivedGiftIdRef = useRef<number | null>(null);
  const autoSentRef = useRef<Set<number>>(new Set());

  // Wrapping & metadata form
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [recipientId, setRecipientId] = useState<string>(recipientParam ?? '');
  const [occasionId, setOccasionId] = useState<string>('');
  const [customReason, setCustomReason] = useState('');
  const [paddingLevel, setPaddingLevel] = useState<PaddingLevel>('cozy');
  const [wrappingColor, setWrappingColor] = useState(initialMoodPalette.wrappingColor);
  const [ribbonColor, setRibbonColor] = useState(initialMoodPalette.ribbonColor);
  const [isWrapped, setIsWrapped] = useState(false);
  const [isAnimatingWrap, setIsAnimatingWrap] = useState(false);
  const [computedBounds, setComputedBounds] = useState<GiftBoundsData | null>(null);
  const [saving, setSaving] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [loadingGift, setLoadingGift] = useState(Boolean(giftIdParam));
  const prevActiveThemeRef = useRef<FestivalThemeId>(activeThemeId);

  const isPinkStudioTheme = activeThemeId === 'valentines';

  // Sync Gift Studio mood palette, base, wrap, ribbon, particles & catalog filter whenever user switches themes
  useEffect(() => {
    if (prevActiveThemeRef.current === activeThemeId) return;
    prevActiveThemeRef.current = activeThemeId;
    const p = getOccasionPalette(activeThemeId === 'default' ? 'custom' : activeThemeId);
    setMoodSlug(p.slug);
    setBaseTopColor(p.baseTopColor);
    setBaseSideColor(p.baseSideColor);
    setWrappingColor(p.wrappingColor);
    setRibbonColor(p.ribbonColor);
    setFestivalFilter(activeThemeId === 'default' ? 'all' : activeThemeId);
    setSnowEnabled(activeThemeId !== 'default');
  }, [activeThemeId]);

  const selectedObj = useMemo(
    () => objects.find((o) => o.instanceId === selectedId) ?? null,
    [objects, selectedId],
  );

  const commitSnapshot = useCallback((snapshot: DioramaObjectData[]) => {
    setHistoryPast((prev) => [...prev.slice(-19), snapshot]);
    setHistoryFuture([]);
  }, []);

  useEffect(() => {
    let active = true;
    const init = async () => {
      try {
        const [connRes, occRes] = await Promise.all([
          api.getConnections(),
          api.getOccasions(),
        ]);
        if (!active) return;
        setConnections(connRes.connections);
        setOccasions(occRes.occasions);

        if (giftIdParam) {
          const { gift } = await api.getGift(Number(giftIdParam));
          if (!active) return;
          setEditingGiftId(gift.id);
          receivedGiftIdRef.current = gift.boundsJson?.direction === 'received' ? gift.id : null;
          setTitle(gift.title);
          setMessage(gift.message);
          setRecipientId(gift.connectionId ? String(gift.connectionId) : '');
          const savedCustom = gift.boundsJson?.customReason ?? '';
          setCustomReason(savedCustom);
          setOccasionId(gift.occasionId ? String(gift.occasionId) : savedCustom ? CUSTOM_REASON : '');
          const matchedOcc = occRes.occasions.find((o) => o.id === gift.occasionId);
          if (matchedOcc) setMoodSlug(getOccasionPalette(matchedOcc.slug).slug);
          setPaddingLevel(gift.paddingLevel);
          setWrappingColor(gift.wrappingColor);
          setRibbonColor(gift.ribbonColor);
          setObjects(gift.sceneJson ?? []);
          setComputedBounds(gift.boundsJson ?? null);
          if (gift.boundsJson?.baseShape) setBaseShape(gift.boundsJson.baseShape);
          if (gift.boundsJson?.baseSize) setBaseSize(gift.boundsJson.baseSize);
          if (gift.boundsJson?.baseColor) setBaseSideColor(gift.boundsJson.baseColor);
          if (gift.boundsJson?.baseTopColor) setBaseTopColor(gift.boundsJson.baseTopColor);
          if (typeof gift.boundsJson?.snowSeed === 'number') setSnowSeed(gift.boundsJson.snowSeed);
          if (typeof gift.boundsJson?.snowDepth === 'number') setSnowDepth(gift.boundsJson.snowDepth);
          setIsWrapped(isUnwrapViewer || gift.status === 'wrapped');
          if (isUnwrapViewer) setActiveTab('wrap');
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Unable to load studio data.', 'error');
      } finally {
        if (active) setLoadingGift(false);
      }
    };
    init();
    return () => {
      active = false;
    };
  }, [giftIdParam, isUnwrapViewer, showToast]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
      ) {
        return;
      }
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((p) => !p);
      } else if (!isUnwrapViewer && !isWrapped) {
        if (e.key === 'g' || e.key === 'G') setGizmoMode('translate');
        else if (e.key === 'r' || e.key === 'R') setGizmoMode('rotate');
        else if (e.key === 's' || e.key === 'S') setGizmoMode('scale');
        else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
          commitSnapshot(objects);
          setObjects((prev) => prev.filter((o) => o.instanceId !== selectedId));
          setSelectedId(null);
        } else if (
          selectedId &&
          (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight')
        ) {
          e.preventDefault();
          const step = e.altKey ? 0.1 : 0.25;
          const limit = 2.9 * baseSize;
          setObjects((prev) =>
            prev.map((item) => {
              if (item.instanceId !== selectedId) return item;
              const [px, py, pz] = item.position;
              if (e.shiftKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
                const nextY = Math.max(0, Math.min(3.2, Number((py + (e.key === 'ArrowUp' ? step : -step)).toFixed(2))));
                return { ...item, position: [px, nextY, pz] };
              }
              const dx = e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0;
              const dz = e.key === 'ArrowDown' ? step : e.key === 'ArrowUp' ? -step : 0;
              return {
                ...item,
                position: [
                  Math.max(-limit, Math.min(limit, Number((px + dx).toFixed(2)))),
                  py,
                  Math.max(-limit, Math.min(limit, Number((pz + dz).toFixed(2)))),
                ],
              };
            }),
          );
          playCozyChime('move');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isUnwrapViewer, isWrapped, selectedId, objects, baseSize, commitSnapshot]);

  const handleAddObject = (
    modelOrItem: ModelType | ModelCatalogItem,
    dropPosition?: [number, number, number],
  ) => {
    if (isWrapped) {
      setIsWrapped(false);
      setIsAnimatingWrap(false);
      canvasRef.current?.clearWrapBox();
    }
    const meta =
      typeof modelOrItem === 'string'
        ? MODEL_CATALOG.find((m) => m.type === modelOrItem) ??
          FESTIVAL_GIFT_CATALOG.find((m) => m.type === modelOrItem)
        : modelOrItem;
    if (!meta) return;

    let x: number;
    let y: number;
    let z: number;
    if (dropPosition) {
      [x, y, z] = dropPosition;
    } else {
      // Pick the clearest open spot facing the camera so clicked gifts never hide behind other items
      const limit = 2.4 * baseSize;
      const candidates: Array<[number, number]> = [
        [0, 1.35 * baseSize],
        [-1.15 * baseSize, 1.45 * baseSize],
        [1.15 * baseSize, 1.45 * baseSize],
        [0, 0.25 * baseSize],
        [-1.75 * baseSize, 0.65 * baseSize],
        [1.75 * baseSize, 0.65 * baseSize],
        [-0.75 * baseSize, 1.95 * baseSize],
        [0.75 * baseSize, 1.95 * baseSize],
        [-1.4 * baseSize, -0.45 * baseSize],
        [1.4 * baseSize, -0.45 * baseSize],
      ];
      let best: [number, number] = [0, 1.2 * baseSize];
      let bestScore = -Infinity;
      for (const [cx, cz] of candidates) {
        const sx = Math.max(-limit, Math.min(limit, cx));
        const sz = Math.max(-limit, Math.min(limit, cz));
        let minDist = 99;
        for (const existing of objects) {
          const d = Math.hypot(existing.position[0] - sx, existing.position[2] - sz);
          if (d < minDist) minDist = d;
        }
        // Favor open space and slightly prefer the front half facing the camera
        const score = minDist + sz * 0.14;
        if (score > bestScore) {
          bestScore = score;
          best = [sx, sz];
        }
      }
      x = Number(best[0].toFixed(2));
      y = 0;
      z = Number(best[1].toFixed(2));
    }

    const item: DioramaObjectData = {
      instanceId: makeInstanceId(),
      modelType: meta.type,
      position: [x, y, z],
      rotation: [0, 0, 0],
      scale: [meta.defaultScale, meta.defaultScale, meta.defaultScale],
      color: meta.defaultColor,
      secondaryColor: meta.defaultSecondaryColor ?? '#f5a97f',
      shapeStyle: 'classic',
    };

    commitSnapshot(objects);
    setObjects((prev) => [...prev, item]);
    setSelectedId(item.instanceId);
    if (dropPosition) {
      setGizmoMode('translate');
    }
    playCozyChime('place');
  };
  handleAddObjectRef.current = handleAddObject;

  // Pointer-based catalog dragging: NEVER spawns a flat 2D browser drag ghost —
  // only the real 3D gift model glides live on the base shape.
  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const drag = catalogDragRef.current;
      if (!drag) return;
      const vp = viewportRef.current;
      if (!vp) return;
      const rect = vp.getBoundingClientRect();
      const insideViewport =
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom;
      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      if (!drag.started3D) {
        const moveDist = Math.hypot(dx, dy);
        const draggedUpward = dy < -6 || (dy < -3 && moveDist > 8);
        if (!insideViewport && !draggedUpward) return;
        drag.started3D = true;
        suppressCatalogClickRef.current = true;
        setDraggingCatalogItem(drag.item);
        document.body.style.cursor = 'grabbing';
      }
      e.preventDefault();
      canvasRef.current?.previewDropAt(e.clientX, e.clientY, {
        type: drag.item.type,
        color: drag.item.defaultColor,
        secondaryColor: drag.item.defaultSecondaryColor,
        defaultScale: drag.item.defaultScale,
      });
    };

    const finishDrag = (e: PointerEvent, allowDrop: boolean) => {
      const drag = catalogDragRef.current;
      if (!drag) return;
      catalogDragRef.current = null;
      document.body.style.cursor = '';
      if (!drag.started3D) return;

      const vp = viewportRef.current;
      const rect = vp?.getBoundingClientRect();
      const overViewport = Boolean(
        allowDrop &&
          rect &&
          e.clientX >= rect.left &&
          e.clientX <= rect.right &&
          e.clientY >= rect.top &&
          e.clientY <= rect.bottom + 14,
      );
      const dropPos = overViewport
        ? (canvasRef.current?.previewDropAt(e.clientX, e.clientY) ?? undefined)
        : undefined;
      canvasRef.current?.clearDropPreview(Boolean(overViewport && dropPos));
      setDraggingCatalogItem(null);
      if (overViewport && dropPos) {
        handleAddObjectRef.current(drag.item, dropPos);
      }
      window.setTimeout(() => {
        suppressCatalogClickRef.current = false;
      }, 60);
    };

    const onPointerUp = (e: PointerEvent) => finishDrag(e, true);
    const onPointerCancel = (e: PointerEvent) => finishDrag(e, false);

    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    return () => {
      document.body.style.cursor = '';
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
    };
  }, []);

  const triggerUnwrapHint = useCallback(() => {
    setUnwrapHint(true);
    if (unwrapHintTimerRef.current) window.clearTimeout(unwrapHintTimerRef.current);
    unwrapHintTimerRef.current = window.setTimeout(() => setUnwrapHint(false), 2000);
  }, []);

  useEffect(() => {
    return () => {
      if (unwrapHintTimerRef.current) window.clearTimeout(unwrapHintTimerRef.current);
    };
  }, []);

  const handleLoadPreparedTemplate = (tpl: PreparedGiftTemplate) => {
    commitSnapshot(objects);
    const clonedObjects = tpl.sceneJson.map((obj) => ({
      ...obj,
      instanceId: makeInstanceId(),
      position: [...obj.position] as [number, number, number],
      rotation: [...obj.rotation] as [number, number, number],
      scale: [...obj.scale] as [number, number, number],
    }));
    setObjects(clonedObjects);
    setSelectedId(null);
    setEditingGiftId(null);
    receivedGiftIdRef.current = null;
    setIsWrapped(false);
    setIsAnimatingWrap(false);
    setComputedBounds(null);
    canvasRef.current?.clearWrapBox();
    setTitle(tpl.title);
    setMessage(tpl.message);
    setWrappingColor(tpl.wrappingColor);
    setRibbonColor(tpl.ribbonColor);
    setPaddingLevel(tpl.paddingLevel);
    setBaseShape(tpl.baseShape);
    setBaseSize(tpl.baseSize);
    setBaseSideColor(tpl.baseColor);
    setBaseTopColor(tpl.baseTopColor);
    if (typeof tpl.boundsJson.snowDepth === 'number') {
      setSnowDepth(tpl.boundsJson.snowDepth);
    }
    const matchedOcc = occasions.find(
      (o) => o.name.toLowerCase() === tpl.occasionLabel.toLowerCase(),
    );
    if (matchedOcc) {
      setOccasionId(String(matchedOcc.id));
      setCustomReason('');
    } else {
      setOccasionId(CUSTOM_REASON);
      setCustomReason(tpl.occasionLabel);
    }
    playCozyChime('prepared');
    showToast(`Loaded "${tpl.title}" onto your base shape. Drag items to customize!`);
  };

  const handleSendPreparedTemplate = async (tpl: PreparedGiftTemplate) => {
    playCozyChime('prepared');
    const existingId = preparedCreatedIds[tpl.id];
    if (existingId) {
      setSendTarget({ id: existingId, title: tpl.title });
      return;
    }
    setPreparingId(tpl.id);
    try {
      const now = new Date();
      const res = await api.createGift({
        connectionId: null,
        occasionId: null,
        title: tpl.title,
        message: tpl.message,
        wrappingColor: tpl.wrappingColor,
        ribbonColor: tpl.ribbonColor,
        paddingLevel: tpl.paddingLevel,
        sceneJson: tpl.sceneJson,
        boundsJson: {
          ...tpl.boundsJson,
          customReason: tpl.occasionLabel,
          season: inferSeasonFromMonth(now.getMonth()),
          year: now.getFullYear(),
        },
        status: 'wrapped',
      });
      setPreparedCreatedIds((prev) => ({ ...prev, [tpl.id]: res.gift.id }));
      setSendTarget({ id: res.gift.id, title: tpl.title });
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to prepare this gift right now.',
        'error',
      );
    } finally {
      setPreparingId(null);
    }
  };

  const handleObjectTransform = useCallback(
    (
      id: string,
      patch: Partial<Pick<DioramaObjectData, 'position' | 'rotation' | 'scale'>>,
    ) => {
      setObjects((prev) =>
        prev.map((item) => (item.instanceId === id ? { ...item, ...patch } : item)),
      );
    },
    [],
  );

  const handleColorChange = (role: 'primary' | 'secondary', hex: string) => {
    if (!selectedId) return;
    commitSnapshot(objects);
    setObjects((prev) =>
      prev.map((item) =>
        item.instanceId === selectedId
          ? role === 'primary'
            ? { ...item, color: hex }
            : { ...item, secondaryColor: hex }
          : item,
      ),
    );
  };

  const handleRandomizeColors = () => {
    if (!selectedObj) return;
    commitSnapshot(objects);
    const p = MACCHIATO_SWATCHES[Math.floor(Math.random() * MACCHIATO_SWATCHES.length)].hex;
    let s = MACCHIATO_SWATCHES[Math.floor(Math.random() * MACCHIATO_SWATCHES.length)].hex;
    if (s === p) s = MACCHIATO_SWATCHES[(MACCHIATO_SWATCHES.findIndex((x) => x.hex === p) + 4) % MACCHIATO_SWATCHES.length].hex;
    setObjects((prev) =>
      prev.map((item) =>
        item.instanceId === selectedObj.instanceId
          ? { ...item, color: p, secondaryColor: s }
          : item,
      ),
    );
  };

  const handleShapeStyleChange = (nextStyle: ObjectShapeStyle) => {
    if (!selectedObj) return;
    commitSnapshot(objects);
    setObjects((prev) =>
      prev.map((item) =>
        item.instanceId === selectedObj.instanceId ? { ...item, shapeStyle: nextStyle } : item,
      ),
    );
  };

  const handleScaleAxis = (axis: 'all' | 'x' | 'y' | 'z', val: number) => {
    if (!selectedObj) return;
    const [cx, cy, cz] = selectedObj.scale;
    const nextScale: [number, number, number] =
      axis === 'all' || lockRatio
        ? [val, val, val]
        : axis === 'x'
          ? [val, cy, cz]
          : axis === 'y'
            ? [cx, val, cz]
            : [cx, cy, val];
    handleObjectTransform(selectedObj.instanceId, { scale: nextScale });
  };

  const handleDuplicateSelected = () => {
    if (!selectedObj) return;
    commitSnapshot(objects);
    const copy: DioramaObjectData = {
      ...selectedObj,
      instanceId: makeInstanceId(),
      position: [
        Math.min(3.2 * baseSize, Number((selectedObj.position[0] + 0.75).toFixed(2))),
        0,
        Math.min(2.8 * baseSize, Number((selectedObj.position[2] + 0.55).toFixed(2))),
      ],
    };
    setObjects((prev) => [...prev, copy]);
    setSelectedId(copy.instanceId);
  };

  const handleReplaceSelected = (nextType: ModelType) => {
    if (!selectedObj) return;
    const meta =
      MODEL_CATALOG.find((m) => m.type === nextType) ??
      FESTIVAL_GIFT_CATALOG.find((m) => m.type === nextType);
    if (!meta) return;
    commitSnapshot(objects);
    setObjects((prev) =>
      prev.map((item) =>
        item.instanceId === selectedObj.instanceId
          ? {
              ...item,
              modelType: nextType,
              color: meta.defaultColor,
              secondaryColor: meta.defaultSecondaryColor ?? '#f5a97f',
            }
          : item,
      ),
    );
    playCozyChime('select');
  };

  const handleNudgeSelected = (dx: number, dz: number) => {
    if (!selectedObj) return;
    const limit = 2.9 * baseSize;
    const nextX = Math.max(-limit, Math.min(limit, Number((selectedObj.position[0] + dx).toFixed(2))));
    const nextZ = Math.max(-limit, Math.min(limit, Number((selectedObj.position[2] + dz).toFixed(2))));
    commitSnapshot(objects);
    handleObjectTransform(selectedObj.instanceId, {
      position: [nextX, selectedObj.position[1], nextZ],
    });
    playCozyChime('move');
  };

  const handleElevationChange = (nextY: number) => {
    if (!selectedObj) return;
    const clamped = Math.max(0, Math.min(3.2, Number(nextY.toFixed(2))));
    handleObjectTransform(selectedObj.instanceId, {
      position: [selectedObj.position[0], clamped, selectedObj.position[2]],
    });
  };

  const handleCenterSelected = () => {
    if (!selectedObj) return;
    commitSnapshot(objects);
    handleObjectTransform(selectedObj.instanceId, {
      position: [0, 0, 0],
    });
    playCozyChime('select');
  };

  const handleDeleteSelected = () => {
    if (!selectedId) return;
    commitSnapshot(objects);
    setObjects((prev) => prev.filter((o) => o.instanceId !== selectedId));
    setSelectedId(null);
  };

  const handleUndo = () => {
    if (historyPast.length === 0) return;
    const previous = historyPast[historyPast.length - 1];
    setHistoryPast((prev) => prev.slice(0, -1));
    setHistoryFuture((prev) => [objects, ...prev.slice(0, 19)]);
    setObjects(previous);
  };

  const handleRedo = () => {
    if (historyFuture.length === 0) return;
    const next = historyFuture[0];
    setHistoryFuture((prev) => prev.slice(1));
    setHistoryPast((prev) => [...prev, objects]);
    setObjects(next);
  };

  const handleRotateStep = (delta: number) => {
    if (!selectedObj) return;
    commitSnapshot(objects);
    let nextY = selectedObj.rotation[1] + delta;
    while (nextY > Math.PI) nextY -= Math.PI * 2;
    while (nextY < -Math.PI) nextY += Math.PI * 2;
    handleObjectTransform(selectedObj.instanceId, {
      rotation: [
        selectedObj.rotation[0],
        Number(nextY.toFixed(3)),
        selectedObj.rotation[2],
      ],
    });
  };

  const handleRotationAxis = (axis: 'x' | 'y' | 'z', degrees: number) => {
    if (!selectedObj) return;
    const rad = Number(((degrees * Math.PI) / 180).toFixed(3));
    const [rx, ry, rz] = selectedObj.rotation;
    const nextRot: [number, number, number] =
      axis === 'x' ? [rad, ry, rz] : axis === 'y' ? [rx, rad, rz] : [rx, ry, rad];
    handleObjectTransform(selectedObj.instanceId, { rotation: nextRot });
  };

  const handleResetRotation = () => {
    if (!selectedObj) return;
    commitSnapshot(objects);
    handleObjectTransform(selectedObj.instanceId, { rotation: [0, 0, 0] });
  };

  const handleWrapPresent = () => {
    if (objects.length === 0) {
      showToast('Place at least one gift object before wrapping.', 'info');
      return;
    }
    const padding = PADDING_VALUES[paddingLevel];
    const bounds = canvasRef.current?.computeBounds(padding);
    if (!bounds) return;
    setComputedBounds(bounds);
    setSelectedId(null);
    setIsAnimatingWrap(true);
    playCozyChime('wrap');
    canvasRef.current?.triggerWrapAnimation({
      target: 'wrap',
      bounds,
      wrappingColor,
      ribbonColor,
      onComplete: () => {
        setIsWrapped(true);
        setIsAnimatingWrap(false);
        showToast('Gift wrapped to fit your diorama!');
      },
    });
  };

  const handleUnwrapPreview = () => {
    const bounds =
      computedBounds ??
      canvasRef.current?.computeBounds(PADDING_VALUES[paddingLevel]);
    if (!bounds) {
      setIsWrapped(false);
      canvasRef.current?.clearWrapBox();
      return;
    }
    setIsAnimatingWrap(true);
    playCozyChime('unwrap');
    canvasRef.current?.triggerWrapAnimation({
      target: 'unwrap',
      bounds,
      wrappingColor,
      ribbonColor,
      onComplete: () => {
        setIsWrapped(false);
        setIsAnimatingWrap(false);
        canvasRef.current?.clearWrapBox();
        if (receivedGiftIdRef.current) {
          void api.openReceivedGift(receivedGiftIdRef.current).catch(() => undefined);
        }
      },
    });
  };

  const reasonMissing = !occasionId || (occasionId === CUSTOM_REASON && !customReason.trim());
  const sendBlocker = !title.trim()
    ? 'Give your gift a title before sending it.'
    : reasonMissing
      ? 'Choose a gift reason (or type a Custom one) before sending.'
      : null;
  const [wrapHint, setWrapHint] = useState<'save' | 'send' | null>(null);
  const showWrapHint = (which: 'save' | 'send') => {
    setWrapHint(which);
    window.setTimeout(() => setWrapHint((cur) => (cur === which ? null : cur)), 2800);
  };
  const [sendTarget, setSendTarget] = useState<{ id: number; title: string } | null>(null);

  const handleSaveGift = async (
    saveStatus: 'draft' | 'wrapped',
    opts: { skipDeliver?: boolean } = {},
  ): Promise<number | null> => {
    if (!title.trim()) {
      showToast('Please give your gift a short title.', 'info');
      return null;
    }
    if (objects.length === 0) {
      showToast('Add at least one object before saving.', 'info');
      return null;
    }
    setSaving(true);
    try {
      const padding = PADDING_VALUES[paddingLevel];
      const baseCalculated = canvasRef.current?.computeBounds(padding);
      const bounds: GiftBoundsData | null = baseCalculated
        ? {
            ...baseCalculated,
            baseShape,
            baseSize,
            baseColor: baseSideColor,
            baseTopColor,
            snowSeed,
            snowDepth,
            ...(occasionId === CUSTOM_REASON && customReason.trim() ? { customReason: customReason.trim() } : {}),
          }
        : computedBounds
          ? {
              ...computedBounds,
              baseShape,
              baseSize,
              baseColor: baseSideColor,
              baseTopColor,
              snowSeed,
              snowDepth,
              ...(occasionId === CUSTOM_REASON && customReason.trim() ? { customReason: customReason.trim() } : {}),
            }
          : null;

      const payload = {
        connectionId: recipientId ? Number(recipientId) : null,
        occasionId: occasionId && occasionId !== CUSTOM_REASON ? Number(occasionId) : null,
        title: title.trim(),
        message: message.trim(),
        wrappingColor,
        ribbonColor,
        paddingLevel,
        sceneJson: objects,
        boundsJson: bounds,
        status: saveStatus,
      };

      // Deliver to the chosen recipient (once per gift in this session) when the gift is wrapped, not a draft.
      const deliverIfNeeded = async (giftId: number): Promise<string | null> => {
        if (opts.skipDeliver || !recipientId || saveStatus === 'draft' || autoSentRef.current.has(giftId)) return null;
        const conn = connections.find((c) => String(c.id) === recipientId);
        try {
          const sent = await api.sendGift(giftId, { connectionId: Number(recipientId) });
          autoSentRef.current.add(giftId);
          if (sent.gift.status === 'delivered') return ` Delivered to ${conn?.name ?? 'your friend'}.`;
          return conn?.email
            ? ` Sent to ${conn.name}: it will appear once they sign in with Google as ${conn.email}.`
            : ` ${conn?.name ?? 'This person'} has no email saved, so it can't reach them yet. Add their email under Connections, then press Send on the gift in your gallery.`;
        } catch (err) {
          return ` Couldn't deliver it: ${err instanceof Error ? err.message : 'unknown error'}.`;
        }
      };

      if (editingGiftId) {
        await api.updateGift(editingGiftId, payload);
        const note = await deliverIfNeeded(editingGiftId);
        showToast(`Gift changes saved.${note ?? ''}`);
        return editingGiftId;
      } else {
        const res = await api.createGift(payload);
        setEditingGiftId(res.gift.id);
        if (res.rewardFeedback) {
          void refreshProfile();
        }
        const note = await deliverIfNeeded(res.gift.id);
        showToast(
          (res.rewardFeedback
            ? `Gift saved! ${res.rewardFeedback}`
            : 'Gift saved to your gallery!') + (note ?? ''),
        );
        return res.gift.id;
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save gift.', 'error');
      return null;
    } finally {
      setSaving(false);
    }
  };

  const allCatalogItems = useMemo(() => {
    const classicItems = MODEL_CATALOG.map((m) => ({
      ...m,
      id: `classic_${m.type}`,
      festival: 'default' as FestivalThemeId,
    }));
    return [...FESTIVAL_GIFT_CATALOG, ...classicItems];
  }, []);

  const uniqueModelTypes = useMemo(() => {
    const seen = new Set<ModelType>();
    return allCatalogItems.filter((item) => {
      if (seen.has(item.type)) return false;
      seen.add(item.type);
      return true;
    });
  }, [allCatalogItems]);

  const filteredCatalog = useMemo(() => {
    const q = objectSearch.trim().toLowerCase();
    return allCatalogItems.filter((m) => {
      const matchesFest =
        festivalFilter === 'all'
          ? true
          : festivalFilter === 'classic'
            ? m.festival === 'default'
            : m.festival === festivalFilter;
      const matchesCat = categoryFilter === 'all' || m.category === categoryFilter;
      const matchesQuery =
        !q ||
        m.name.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q) ||
        m.occasionTags.some((t) => t.toLowerCase().includes(q));
      return matchesFest && matchesCat && matchesQuery;
    });
  }, [allCatalogItems, festivalFilter, categoryFilter, objectSearch]);

  const activeMood = useMemo(() => getOccasionPalette(moodSlug), [moodSlug]);

  const applyOccasionMood = (slug: string, notify = false) => {
    const p = getOccasionPalette(slug);
    setMoodSlug(p.slug);
    setBaseTopColor(p.baseTopColor);
    setBaseSideColor(p.baseSideColor);
    setWrappingColor(p.wrappingColor);
    setRibbonColor(p.ribbonColor);
    if (notify) {
      showToast(`Applied ${p.label} palette to base, wrap, and lighting.`);
    }
  };

  const selectedMeta = selectedObj
    ? allCatalogItems.find((m) => m.type === selectedObj.modelType)
    : null;


  const handleTogglePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.button !== 0) return;
    const root = studioRootRef.current;
    const btn = toggleBtnRef.current;
    if (!root || !btn) return;
    const rootRect = root.getBoundingClientRect();
    const btnRect = btn.getBoundingClientRect();
    toggleDragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      originX: btnRect.left - rootRect.left,
      originY: btnRect.top - rootRect.top,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraggingToggle(true);
  };

  const handleTogglePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = toggleDragRef.current;
    if (!drag.active) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (Math.hypot(dx, dy) > 5) {
      drag.moved = true;
    }
    if (!drag.moved) return;
    const root = studioRootRef.current;
    const btn = toggleBtnRef.current;
    if (!root || !btn) return;
    const maxX = Math.max(8, root.clientWidth - btn.offsetWidth - 8);
    const maxY = Math.max(8, root.clientHeight - btn.offsetHeight - 8);
    setControlsTogglePos({
      x: Math.max(8, Math.min(maxX, drag.originX + dx)),
      y: Math.max(8, Math.min(maxY, drag.originY + dy)),
    });
  };

  const handleTogglePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = toggleDragRef.current;
    if (!drag.active) return;
    drag.active = false;
    setDraggingToggle(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (!drag.moved) {
      playCozyChime('select');
      setDockCollapsed((p) => !p);
    }
  };

  return (
    <div
      ref={studioRootRef}
      className="relative flex flex-col w-full h-[calc(100vh-4rem)] overflow-hidden select-none"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      {/* Unobstructed 3D Viewport Area — always sits completely above the dock */}
      <div
        ref={viewportRef}
        className="relative flex-1 min-h-0 w-full overflow-hidden"
      >
        <DioramaCanvas
          ref={canvasRef}
          objects={objects}
          selectedId={selectedId}
          gizmoMode={gizmoMode}
          snowEnabled={snowEnabled}
          particleTheme={activeParticleTheme}
          theme={theme}
          mood={activeMood}
          baseConfig={{
            shape: baseShape,
            size: baseSize,
            sideColor: baseSideColor,
            topColor: baseTopColor,
            snowSeed,
            snowDepth,
          }}
          readOnly={isUnwrapViewer || isWrapped}
          wrapState={{
            wrapped: isWrapped,
            bounds: computedBounds,
            wrappingColor,
            ribbonColor,
          }}
          onSelect={(id) => {
            setSelectedId(id);
            if (!id) {
              setQuickEdit(null);
            } else {
              setQuickEdit((prev) => (prev && prev.id !== id ? null : prev));
              playCozyChime('select');
            }
          }}
          onObjectDoubleClick={(id, screenPos) => {
            setSelectedId(id);
            playCozyChime('select');
            const vp = viewportRef.current;
            const vw = vp?.clientWidth ?? 800;
            const vh = vp?.clientHeight ?? 500;
            const x = Math.max(150, Math.min(vw - 150, screenPos.x));
            const y = Math.max(66, Math.min(vh - 16, screenPos.y - 10));
            setQuickEdit({ id, x, y, activeAction: null });
          }}
          onObjectScreenAnchor={(id, screenPos) => {
            if (quickEditIdRef.current !== id) return;
            positionQuickBar(screenPos.x, screenPos.y, screenPos.visible);
          }}
          onObjectTransform={handleObjectTransform}
          onWrapBoxDoubleClick={() => {
            if (isWrapped && !isAnimatingWrap) {
              handleUnwrapPreview();
            }
          }}
          onContextStatusChange={setContextLost}
        />
        {snowEnabled && <FestivalAmbientOverlay contained />}

        {/* Floating Gift Action Bar (appears directly above double-clicked 3D gift) */}
        {!isUnwrapViewer &&
          !isWrapped &&
          quickEdit &&
          selectedObj &&
          selectedObj.instanceId === quickEdit.id && (
            <div
              ref={quickBarRef}
              role="toolbar"
              aria-label={`Actions for ${selectedMeta?.name ?? 'gift'}`}
              className="absolute z-20 -translate-x-1/2 -translate-y-full rounded-xl border p-1.5 shadow-xl pointer-events-auto"
              style={{
                left: `${quickEdit.x}px`,
                top: `${quickEdit.y}px`,
                backgroundColor:
                  theme === 'macchiato' ? '#e6eff2' : '#292c3c',
                borderColor: 'var(--accent)',
                color: 'var(--text-primary)',
              }}
              onPointerDown={(e) => e.stopPropagation()}
              onDoubleClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center gap-1 whitespace-nowrap">
                {(
                  [
                    ['translate', 'Move', Move],
                    ['scale', 'Resize', Scaling],
                    ['rotate', 'Rotate', RotateCw],
                  ] as const
                ).map(([mode, label, Icon]) => {
                  const active = quickEdit.activeAction === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => {
                        setGizmoMode(mode);
                        setQuickEdit((prev) =>
                          prev ? { ...prev, activeAction: mode } : prev,
                        );
                        playCozyChime('select');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border cursor-pointer transition-colors"
                      style={{
                        backgroundColor: active ? 'var(--accent)' : 'var(--bg-surface)',
                        borderColor: active ? 'var(--accent)' : 'var(--border-hairline)',
                        color: active ? 'var(--accent-contrast)' : 'var(--text-primary)',
                      }}
                    >
                      <Icon className="h-3 w-3" />
                      <span>{label}</span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => {
                    handleDeleteSelected();
                    setQuickEdit(null);
                    playCozyChime('select');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border cursor-pointer transition-colors hover:opacity-90"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-hairline)',
                    color: 'var(--danger)',
                  }}
                  title="Delete gift"
                  aria-label="Delete gift"
                >
                  <Trash2 className="h-3 w-3" />
                  <span>Delete</span>
                </button>

                <button
                  type="button"
                  onClick={() => setQuickEdit(null)}
                  className="p-1 rounded-lg opacity-65 hover:opacity-100 cursor-pointer"
                  aria-label="Close actions"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>

              {quickEdit.activeAction === 'translate' && (
                <div
                  className="mt-1.5 pt-1.5 border-t space-y-1"
                  style={{ borderColor: 'var(--border-hairline)' }}
                >
                  <div className="flex items-center gap-2 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                    <span className="shrink-0">Lift</span>
                    <input
                      type="range"
                      min={0}
                      max={3.2}
                      step={0.05}
                      value={selectedObj.position[1]}
                      onChange={(e) => handleElevationChange(Number(e.target.value))}
                      className="flex-1 min-w-[90px] accent-[var(--accent)]"
                    />
                    <span className="font-mono-tabular w-8 text-right">
                      {selectedObj.position[1].toFixed(2)}
                    </span>
                    <button
                      type="button"
                      onClick={handleCenterSelected}
                      className="px-1.5 py-0.5 rounded border text-[10px] font-medium cursor-pointer shrink-0"
                      style={{
                        borderColor: 'var(--border-hairline)',
                        backgroundColor: 'var(--bg-surface)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      Center
                    </button>
                  </div>
                  <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    Drag gift freely in 360° on the base (Shift+drag to lift).
                  </p>
                </div>
              )}

              {quickEdit.activeAction === 'rotate' && (
                <div
                  className="mt-1.5 pt-1.5 border-t flex items-center gap-1.5 text-[11px]"
                  style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
                >
                  <button
                    type="button"
                    onClick={() => handleRotateStep(-Math.PI / 4)}
                    className="px-1.5 py-0.5 rounded border text-[10px] font-medium cursor-pointer shrink-0"
                    style={{
                      borderColor: 'var(--border-hairline)',
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--text-primary)',
                    }}
                    title="Rotate left 45°"
                  >
                    -45°
                  </button>
                  <input
                    type="range"
                    min={-180}
                    max={180}
                    step={1}
                    value={(((Math.round((selectedObj.rotation[1] * 180) / Math.PI) + 540) % 360) - 180)}
                    onChange={(e) => handleRotationAxis('y', Number(e.target.value))}
                    className="flex-1 min-w-[90px] accent-[var(--warm)]"
                    aria-label="Rotate angle"
                  />
                  <span className="font-mono-tabular w-8 text-right">
                    {(((Math.round((selectedObj.rotation[1] * 180) / Math.PI) + 540) % 360) - 180)}°
                  </span>
                  <button
                    type="button"
                    onClick={() => handleRotateStep(Math.PI / 4)}
                    className="px-1.5 py-0.5 rounded border text-[10px] font-medium cursor-pointer shrink-0"
                    style={{
                      borderColor: 'var(--border-hairline)',
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--text-primary)',
                    }}
                    title="Rotate right 45°"
                  >
                    +45°
                  </button>
                  <button
                    type="button"
                    onClick={handleResetRotation}
                    className="p-1 rounded border cursor-pointer shrink-0"
                    style={{
                      borderColor: 'var(--border-hairline)',
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--text-primary)',
                    }}
                    title="Reset angle"
                    aria-label="Reset angle"
                  >
                    <RotateCcw className="h-3 w-3" />
                  </button>
                </div>
              )}

              {quickEdit.activeAction === 'scale' && (
                <div
                  className="mt-1.5 pt-1.5 border-t flex items-center gap-1.5 text-[11px]"
                  style={{ borderColor: 'var(--border-hairline)', color: 'var(--text-secondary)' }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      const next = Math.max(0.35, Number((selectedObj.scale[0] - 0.1).toFixed(2)));
                      handleScaleAxis('all', next);
                    }}
                    className="px-2 py-0.5 rounded border text-xs font-semibold cursor-pointer shrink-0"
                    style={{
                      borderColor: 'var(--border-hairline)',
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--text-primary)',
                    }}
                    aria-label="Make smaller"
                  >
                    −
                  </button>
                  <input
                    type="range"
                    min={0.35}
                    max={2.4}
                    step={0.05}
                    value={Number(((selectedObj.scale[0] + selectedObj.scale[1] + selectedObj.scale[2]) / 3).toFixed(2))}
                    onChange={(e) => handleScaleAxis('all', Number(e.target.value))}
                    className="flex-1 min-w-[90px] accent-[var(--accent)]"
                    aria-label="Resize gift"
                  />
                  <span className="font-mono-tabular w-9 text-right">
                    {((selectedObj.scale[0] + selectedObj.scale[1] + selectedObj.scale[2]) / 3).toFixed(2)}×
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const next = Math.min(2.4, Number((selectedObj.scale[0] + 0.1).toFixed(2)));
                      handleScaleAxis('all', next);
                    }}
                    className="px-2 py-0.5 rounded border text-xs font-semibold cursor-pointer shrink-0"
                    style={{
                      borderColor: 'var(--border-hairline)',
                      backgroundColor: 'var(--bg-surface)',
                      color: 'var(--text-primary)',
                    }}
                    aria-label="Make larger"
                  >
                    +
                  </button>
                </div>
              )}

              {/* Downward pointer arrow anchored toward the gift */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 -bottom-[7px] -translate-x-1/2 w-3 h-3 rotate-45 border-r border-b"
                style={{
                  backgroundColor: theme === 'macchiato' ? '#e6eff2' : '#292c3c',
                  borderColor: 'var(--accent)',
                }}
              />
            </div>
          )}

      {contextLost && (
        <div
          className="absolute inset-0 z-20 flex items-center justify-center p-6 text-center"
          style={{
            backgroundColor:
              theme === 'macchiato' ? 'rgba(200, 217, 223, 0.94)' : 'rgba(41, 44, 60, 0.92)',
          }}
        >
          <div className="max-w-sm space-y-2">
            <h2 className="font-display text-2xl font-semibold" style={{ color: 'var(--text-primary)' }}>
              3D view paused
            </h2>
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              Your graphics context temporarily paused. Restoring automatically in a moment.
            </p>
          </div>
        </div>
      )}

      {loadingGift && (
        <div
          className="absolute inset-0 z-20 flex items-center justify-center text-sm"
          style={{
            backgroundColor:
              theme === 'macchiato' ? 'rgba(200, 217, 223, 0.72)' : 'rgba(41, 44, 60, 0.7)',
            color: 'var(--text-primary)',
          }}
        >
          Loading diorama...
        </div>
      )}

      {/* Minimal Top-Left Guide Button */}
      <div className="absolute top-4 left-4 z-10 flex flex-col items-start gap-2 pointer-events-auto max-w-[310px]">
        {!isUnwrapViewer ? (
          <button
            type="button"
            onClick={() => {
              playCozyChime('select');
              setGuideOpen((prev) => !prev);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold shadow-lg backdrop-blur-md cursor-pointer transition-opacity hover:opacity-100 opacity-95"
            style={{
              borderColor: guideOpen
                ? 'var(--accent)'
                : isPinkStudioTheme
                  ? '#f5a6c7'
                  : 'var(--border-hairline)',
              backgroundColor: guideOpen
                ? 'var(--accent)'
                : isPinkStudioTheme
                  ? 'rgba(255, 224, 236, 0.94)'
                  : 'var(--bg-mantle)',
              color: guideOpen
                ? 'var(--accent-contrast)'
                : isPinkStudioTheme
                  ? '#4a1f2e'
                  : 'var(--text-primary)',
            }}
            aria-expanded={guideOpen}
          >
            <HelpCircle className="h-3.5 w-3.5" />
            <span>Guide</span>
          </button>
        ) : isWrapped ? (
          <div
            className="rounded-xl border px-3.5 py-2 text-xs font-medium shadow-lg backdrop-blur-md"
            style={{
              backgroundColor: isPinkStudioTheme ? 'rgba(255, 224, 236, 0.94)' : 'var(--bg-mantle)',
              borderColor: isPinkStudioTheme ? '#f5a6c7' : 'var(--border-hairline)',
              color: isPinkStudioTheme ? '#5c283b' : 'var(--text-secondary)',
            }}
          >
            Double-click the gift box to unwrap it
          </div>
        ) : null}

        {!isUnwrapViewer && guideOpen && (
          <div
            className="rounded-xl border px-3.5 py-3 shadow-xl backdrop-blur-md space-y-2 text-[11px] leading-relaxed"
            style={{
              backgroundColor:
                theme === 'macchiato' ? 'rgba(230, 239, 242, 0.96)' : 'rgba(41, 44, 60, 0.95)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold text-xs">How to place &amp; move gifts</p>
              <button
                type="button"
                onClick={dismissGuide}
                className="p-0.5 rounded opacity-65 hover:opacity-100 cursor-pointer"
                aria-label="Close guide"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <ol className="list-decimal list-inside space-y-1" style={{ color: 'var(--text-secondary)' }}>
              <li>
                <strong style={{ color: 'var(--text-primary)' }}>Drag or add gifts:</strong> Drag any gift from the <strong>Gifts</strong> tray directly onto the base shape (or tap it to add).
              </li>
              <li>
                <strong style={{ color: 'var(--text-primary)' }}>Double-click any gift:</strong> Opens <strong>Move</strong> (360° drag), <strong>Resize</strong>, <strong>Rotate</strong>, and <strong>Delete</strong> right above the gift.
              </li>
              <li>
                <strong style={{ color: 'var(--text-primary)' }}>Prepared templates:</strong> Open the <strong>Prepared</strong> tab for ready-made 3D gifts you can load or send right away.
              </li>
              <li>
                <strong style={{ color: 'var(--text-primary)' }}>Wrap &amp; unwrap:</strong> Double-click &amp; drag empty space to orbit. After wrapping, <strong>double-click the gift box</strong> to unwrap it.
              </li>
            </ol>
            <button
              type="button"
              onClick={dismissGuide}
              className="w-full py-1 rounded-lg text-[11px] font-semibold cursor-pointer transition-opacity hover:opacity-90"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-contrast)',
              }}
            >
              Got it
            </button>
          </div>
        )}
      </div>

      {/* Quick Transform & Snow Bar (Top-Right of 3D Viewport) */}
      {!isUnwrapViewer && !isWrapped && (
        <div
          className="absolute top-4 right-4 z-10 flex flex-wrap items-center justify-end gap-1 rounded-xl border p-1 shadow-lg pointer-events-auto backdrop-blur-md"
          style={{
            backgroundColor: 'var(--bg-mantle)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <button
            type="button"
            onClick={() => setSnowEnabled((s) => !s)}
            className="inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg transition-colors cursor-pointer text-xs font-medium"
            style={{
              backgroundColor: snowEnabled ? 'var(--bg-elevated)' : 'transparent',
              color: snowEnabled ? 'var(--accent)' : 'var(--text-muted)',
            }}
            title={
              snowEnabled
                ? `Hide ${activeParticlePreset.label}`
                : `Show ${activeParticlePreset.label}`
            }
            aria-label={
              snowEnabled
                ? `Hide ${activeParticlePreset.label}`
                : `Show ${activeParticlePreset.label}`
            }
          >
            {activeParticleTheme === 'christmas' ? (
              <Snowflake className="h-3.5 w-3.5" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
          </button>

          <select
            value={activeParticleTheme}
            onChange={(e) => {
              const next = e.target.value as FestivalThemeId;
              setParticleOverride(next);
              setSnowEnabled(true);
            }}
            aria-label="Ambient particle effect"
            className="rounded-lg px-1.5 py-1 text-[11px] font-medium outline-none cursor-pointer bg-transparent"
            style={{ color: 'var(--text-primary)' }}
          >
            {Object.values(STUDIO_PARTICLE_PRESETS).map((preset) => (
              <option
                key={preset.id}
                value={preset.id}
                style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)' }}
              >
                {preset.label}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Viewer Unwrap Floating CTA */}
      {isUnwrapViewer && (
        <div className="absolute top-4 right-4 z-10 flex items-center gap-2 pointer-events-auto">
          <span className="relative inline-flex">
            {unwrapHint && isWrapped && (
              <span
                role="status"
                className="absolute top-full mt-2 right-0 z-20 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium shadow-lg"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-strong)',
                }}
              >
                Double-click the gift box (or button) to unwrap!
              </span>
            )}
            <button
              type="button"
              disabled={isAnimatingWrap}
              onClick={isWrapped ? triggerUnwrapHint : handleWrapPresent}
              onDoubleClick={isWrapped && !isAnimatingWrap ? handleUnwrapPreview : undefined}
              title={isWrapped ? 'Double-click to unwrap this present' : 'Wrap the present again'}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-xl shadow-lg cursor-pointer disabled:opacity-60 select-none"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-contrast)',
              }}
            >
              {isWrapped ? <PackageOpen className="h-4 w-4" /> : <Gift className="h-4 w-4" />}
              <span>{isWrapped ? 'Double-click to Unwrap' : 'Re-wrap Present'}</span>
            </button>
          </span>
          <button
            type="button"
            onClick={() => navigate(`/studio?giftId=${editingGiftId}`)}
            className="px-4 py-2.5 text-sm font-medium rounded-xl border cursor-pointer"
            style={{
              backgroundColor:
                theme === 'macchiato' ? 'rgba(200, 217, 223, 0.94)' : 'rgba(41, 44, 60, 0.92)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            Edit Scene
          </button>
        </div>
      )}
      </div>

      {/* Draggable Show / Hide Controls Pill */}
      {!isUnwrapViewer && (
        <div
          className={
            controlsTogglePos
              ? 'contents'
              : 'relative shrink-0 h-0 flex justify-center z-30 pointer-events-none'
          }
        >
          <button
            ref={toggleBtnRef}
            type="button"
            onPointerDown={handleTogglePointerDown}
            onPointerMove={handleTogglePointerMove}
            onPointerUp={handleTogglePointerUp}
            onPointerCancel={handleTogglePointerUp}
            onDoubleClick={(e) => {
              e.preventDefault();
              setControlsTogglePos(null);
            }}
            title="Click to toggle controls · Drag anywhere to move · Double-click to recenter"
            className={`pointer-events-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 text-[11px] font-semibold rounded-full border shadow-lg backdrop-blur-md transition-shadow touch-none select-none z-30 ${
              controlsTogglePos ? 'absolute' : 'relative -translate-y-1/2'
            } ${dockCollapsed && !controlsTogglePos ? '-mt-7' : ''} ${
              draggingToggle ? 'cursor-grabbing scale-105 shadow-xl' : 'cursor-grab hover:shadow-xl'
            }`}
            style={{
              ...(controlsTogglePos
                ? {
                    left: `${controlsTogglePos.x}px`,
                    top: `${controlsTogglePos.y}px`,
                  }
                : {}),
              backgroundColor: isPinkStudioTheme ? 'rgba(255, 224, 236, 0.95)' : 'var(--bg-mantle)',
              borderColor: isPinkStudioTheme ? '#f5a6c7' : 'var(--border-strong)',
              color: isPinkStudioTheme ? '#4a1f2e' : 'var(--text-primary)',
            }}
          >
            <GripHorizontal className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
            {dockCollapsed ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
            <span>{dockCollapsed ? 'Show Controls' : 'Hide Controls'}</span>
          </button>
        </div>
      )}

      {/* Bottom Control Dock — stacked cleanly below the 3D viewport so it never obscures the base */}
      {!isUnwrapViewer && !dockCollapsed && (
        <div
          className="shrink-0 w-full border-t z-20 flex flex-col items-center pt-3"
          style={{
            backgroundColor: 'var(--bg-mantle)',
            borderColor: 'var(--border-strong)',
          }}
        >
            <div
              className="w-full max-w-[1060px] mx-auto px-3 pb-2"
              style={{ color: 'var(--text-primary)' }}
            >
              <div
                className="w-full rounded-xl border overflow-hidden"
                style={{
                  backgroundColor: 'var(--bg-canvas)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
            {/* Dock Tab Row */}
            <div
              className="px-3 py-2 border-b space-y-1.5"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  ref={dockTabsScrollRef}
                  className="flex items-center gap-1 overflow-x-auto scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden max-w-full"
                >
                  {(
                    [
                      { id: 'objects', label: 'Gifts', icon: Box },
                      { id: 'prepared', label: `Prepared (${PREPARED_GIFTS.length})`, icon: Sparkles },
                      { id: 'base', label: 'Base Shape', icon: Layers },
                      { id: 'edit', label: 'Size & Shape', icon: Move },
                      { id: 'colors', label: 'Colors', icon: Palette },
                      { id: 'wrap', label: 'Wrap & Save', icon: Gift },
                    ] as const
                  ).map(({ id, label, icon: Icon }) => {
                    const active = activeTab === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setActiveTab(id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${id === 'wrap' ? 'btn-mauve' : ''} ${id === 'wrap' && active ? 'ring-2 ring-offset-1 ring-[var(--ctp-mauve)]' : ''}`}
                        style={
                          id === 'wrap'
                            ? undefined
                            : {
                                backgroundColor: active ? 'var(--accent)' : 'transparent',
                                color: active ? 'var(--accent-contrast)' : 'var(--text-secondary)',
                              }
                        }
                      >
                        <Icon className="h-3.5 w-3.5" />
                        <span>{label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleUndo}
                    disabled={historyPast.length === 0}
                    className="p-1.5 rounded-lg opacity-75 hover:opacity-100 disabled:opacity-30 cursor-pointer"
                    title="Undo"
                    aria-label="Undo"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={handleRedo}
                    disabled={historyFuture.length === 0}
                    className="p-1.5 rounded-lg opacity-75 hover:opacity-100 disabled:opacity-30 cursor-pointer"
                    title="Redo"
                    aria-label="Redo"
                  >
                    <Redo2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => canvasRef.current?.resetCamera()}
                    className="px-2.5 py-1 text-xs rounded-lg border opacity-85 hover:opacity-100 cursor-pointer whitespace-nowrap"
                    style={{ borderColor: 'var(--border-hairline)' }}
                  >
                    Reset View
                  </button>
                </div>
              </div>
              <ScrollBarControl
                targetRef={dockTabsScrollRef}
                orientation="horizontal"
                label="studio tabs"
                compact
                step={180}
                onStep={() => playCozyChime('move')}
                refreshKey={`${dockCollapsed}-${activeTab}`}
              />
            </div>

            {/* Tab Content Area */}
            <div
              ref={tabContentScrollRef}
              className="relative px-4 py-2.5 max-h-[248px] overflow-y-auto scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {/* OBJECTS / GIFTS LIBRARY (~20 gifts per festival + 33 everyday classics) */}
              {activeTab === 'objects' && (
                <div className="space-y-2">
                  {/* Festival filter: current festival up front, the rest in an "Other festivals" flyout */}
                  <div className="flex items-center gap-1.5 flex-wrap pb-0.5">
                    {(() => {
                      const countFor = (id: FestivalThemeId | 'all' | 'classic') =>
                        id === 'all'
                          ? allCatalogItems.length
                          : id === 'classic'
                            ? MODEL_CATALOG.length
                            : FESTIVAL_GIFT_CATALOG.filter((g) => g.festival === id).length;
                      const tagFor = new Map(pinnedFestivals.map((p) => [p.id as string, p.tag]));
                      const pinned = [
                        FESTIVAL_CATALOG_LABELS.find((c) => c.id === 'all'),
                        ...pinnedFestivals.map((p) => FESTIVAL_CATALOG_LABELS.find((c) => c.id === p.id)),
                        FESTIVAL_CATALOG_LABELS.find((c) => c.id === 'classic'),
                      ].filter((c): c is (typeof FESTIVAL_CATALOG_LABELS)[number] => Boolean(c));
                      const others = FESTIVAL_CATALOG_LABELS.filter(
                        (c) => c.id !== 'all' && c.id !== 'classic' && !tagFor.has(c.id),
                      );
                      const activeOther = others.find((c) => c.id === festivalFilter);
                      const chipStyle = (active: boolean) => ({
                        backgroundColor: active ? 'var(--accent)' : 'var(--bg-surface)',
                        color: active ? 'var(--accent-contrast)' : 'var(--text-secondary)',
                        borderColor: active ? 'var(--accent)' : 'var(--border-hairline)',
                      });
                      return (
                        <>
                          {pinned.map((chip) => (
                            <button
                              key={chip.id}
                              type="button"
                              onClick={() => selectFestivalFilter(chip.id)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-full border transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                              style={chipStyle(festivalFilter === chip.id)}
                            >
                              <span aria-hidden="true">{chip.emoji}</span>
                              <span>{tagFor.has(chip.id) ? `${chip.label} · ${tagFor.get(chip.id)}` : chip.label}</span>
                              <span className="opacity-70 text-[10px]">({countFor(chip.id)})</span>
                            </button>
                          ))}
                          <button
                            type="button"
                            aria-haspopup="menu"
                            aria-expanded={otherFestivalsPos !== null}
                            onClick={(e) => {
                              if (otherFestivalsPos) {
                                setOtherFestivalsPos(null);
                                return;
                              }
                              const rect = e.currentTarget.getBoundingClientRect();
                              const left = rect.right + 8 + 220 > window.innerWidth ? Math.max(8, rect.left - 228) : rect.right + 8;
                              setOtherFestivalsPos({ left, bottom: Math.max(8, window.innerHeight - rect.bottom) });
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded-full border transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            style={chipStyle(Boolean(activeOther) || otherFestivalsPos !== null)}
                          >
                            <span>{activeOther ? `Other: ${activeOther.label}` : 'Other festivals'}</span>
                            <span aria-hidden="true">›</span>
                          </button>
                          {otherFestivalsPos && (
                            <>
                              <div className="fixed inset-0 z-[60]" onClick={() => setOtherFestivalsPos(null)} aria-hidden="true" />
                              <div
                                role="menu"
                                className="fixed z-[61] w-[220px] max-h-[60vh] flex flex-col rounded-xl border shadow-xl overflow-hidden"
                                style={{
                                  left: otherFestivalsPos.left,
                                  bottom: otherFestivalsPos.bottom,
                                  backgroundColor: 'var(--bg-elevated)',
                                  borderColor: 'var(--border-strong)',
                                }}
                              >
                                <div
                                  ref={otherFestivalsScrollRef}
                                  className="flex-1 min-h-0 overflow-y-auto p-1.5 scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                                >
                                  {others.map((chip) => (
                                    <button
                                      key={chip.id}
                                      type="button"
                                      role="menuitem"
                                      onClick={() => {
                                        selectFestivalFilter(chip.id);
                                        setOtherFestivalsPos(null);
                                      }}
                                      className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs rounded-lg text-left cursor-pointer hover:opacity-90"
                                      style={{
                                        backgroundColor: festivalFilter === chip.id ? 'var(--accent)' : 'transparent',
                                        color: festivalFilter === chip.id ? 'var(--accent-contrast)' : 'var(--text-primary)',
                                      }}
                                    >
                                      <span className="flex items-center gap-2">
                                        <span aria-hidden="true">{chip.emoji}</span>
                                        <span>{chip.label}</span>
                                      </span>
                                      <span className="opacity-70 text-[10px]">({countFor(chip.id)})</span>
                                    </button>
                                  ))}
                                </div>
                                <ScrollBarControl
                                  targetRef={otherFestivalsScrollRef}
                                  orientation="vertical"
                                  label="other festivals"
                                  compact
                                  step={120}
                                  onStep={() => playCozyChime('move')}
                                  refreshKey={otherFestivalsPos !== null}
                                  className="py-1.5 border-t"
                                  style={{ borderColor: 'var(--border-hairline)' }}
                                />
                              </div>
                            </>
                          )}
                        </>
                      );
                    })()}
                  </div>

                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div
                        ref={categoryScrollRef}
                        className="flex items-center gap-1 overflow-x-auto scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden max-w-full"
                      >
                        {(
                          [
                            ['all', `All (${filteredCatalog.length})`],
                            ['festive', 'Festive'],
                            ['celebration', 'Celebration'],
                            ['keepsake', 'Keepsakes'],
                            ['cozy', 'Cozy'],
                            ['nature', 'Nature'],
                            ['furniture', 'Furniture'],
                          ] as const
                        ).map(([key, label]) => {
                          const active = categoryFilter === key;
                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() => setCategoryFilter(key)}
                              className="px-2.5 py-1 text-xs rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                              style={{
                                backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                                color: active ? 'var(--text-primary)' : 'var(--text-muted)',
                              }}
                            >
                              {label}
                            </button>
                          );
                        })}
                      </div>

                      <div className="relative w-44 shrink-0">
                        <Search
                          className="h-3 w-3 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                          style={{ color: 'var(--text-muted)' }}
                        />
                        <input
                          type="text"
                          value={objectSearch}
                          onChange={(e) => setObjectSearch(e.target.value)}
                          placeholder="Find a gift..."
                          className="w-full rounded-lg border pl-7 pr-2.5 py-1 text-xs outline-none"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-hairline)',
                          }}
                        />
                      </div>
                    </div>
                    <ScrollBarControl
                      targetRef={categoryScrollRef}
                      orientation="horizontal"
                      label="categories"
                      compact
                      step={160}
                      onStep={() => playCozyChime('move')}
                      refreshKey={`${activeTab}-${dockCollapsed}-${categoryFilter}`}
                    />
                  </div>

                  <div
                    ref={catalogScrollRef}
                    className="flex items-stretch gap-2.5 overflow-x-auto pb-1 scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                  >
                    {filteredCatalog.slice(0, 60).map((item) => (
                      <div
                        key={item.id}
                        role="button"
                        tabIndex={0}
                        onDragStart={(e) => e.preventDefault()}
                        onPointerDown={(e) => {
                          if (e.pointerType !== 'touch' && e.button !== 0) return;
                          catalogDragRef.current = {
                            item,
                            startX: e.clientX,
                            startY: e.clientY,
                            started3D: false,
                          };
                        }}
                        onClick={() => {
                          if (suppressCatalogClickRef.current) return;
                          handleAddObject(item);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleAddObject(item);
                          }
                        }}
                        title={`Drag ${item.name} onto the base shape or click to add`}
                        className={`group shrink-0 w-[126px] text-left rounded-xl border p-2 transition-all hover:border-[var(--accent)] cursor-grab active:cursor-grabbing flex flex-col justify-between touch-pan-x select-none ${
                          draggingCatalogItem?.id === item.id
                            ? '-translate-y-1.5 scale-[0.94] border-dashed opacity-50'
                            : ''
                        }`}
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor:
                            draggingCatalogItem?.id === item.id
                              ? 'var(--accent)'
                              : 'var(--border-hairline)',
                        }}
                      >
                        <div
                          className="w-full rounded-lg px-1.5 py-1.5 flex items-center justify-center mb-1.5 pointer-events-none"
                          style={{ backgroundColor: 'var(--bg-elevated)' }}
                        >
                          <ModelPreviewThumb
                            modelType={item.type}
                            color={item.defaultColor}
                            secondaryColor={item.defaultSecondaryColor}
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-semibold truncate">{item.name}</p>
                          <div className="flex items-center justify-between gap-1 mt-0.5">
                            <span
                              className="text-[10px] capitalize truncate"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              {item.festival !== 'default'
                                ? item.festival.replace('_', ' ')
                                : item.category}
                            </span>
                            <span
                              className="text-[10px] font-medium shrink-0 opacity-75 group-hover:opacity-100"
                              style={{ color: 'var(--accent)' }}
                            >
                              Drag / +
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                    {filteredCatalog.length > 60 && (
                      <div
                        className="shrink-0 w-[140px] rounded-xl border p-3 flex flex-col items-center justify-center text-center text-[11px]"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-hairline)',
                          color: 'var(--text-muted)',
                        }}
                      >
                        +{filteredCatalog.length - 60} more. Pick a festival or search to narrow down.
                      </div>
                    )}
                    {filteredCatalog.length === 0 && (
                      <p className="text-xs py-3" style={{ color: 'var(--text-muted)' }}>
                        No gift models match “{objectSearch}”.
                      </p>
                    )}
                  </div>

                  {/* Centered interactive scroll bar for easy browsing */}
                  <ScrollBarControl
                    targetRef={catalogScrollRef}
                    orientation="horizontal"
                    label="gifts"
                    step={280}
                    onStep={() => playCozyChime('move')}
                    refreshKey={`${activeTab}-${dockCollapsed}-${festivalFilter}-${categoryFilter}-${filteredCatalog.length}`}
                  />
                </div>
              )}

              {/* PREPARED GIFTS — READY-MADE 3D TEMPLATES */}
              {activeTab === 'prepared' && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold flex items-center gap-1.5">
                        <Sparkles className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                        <span>Prepared Gifts</span>
                      </p>
                      <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        Ready-made 3D arrangements — load one onto your base shape to customize, or send it directly.
                      </p>
                    </div>
                  </div>
                  <div
                    ref={preparedScrollRef}
                    className="flex items-stretch gap-3 overflow-x-auto pb-1 scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                  >
                    {PREPARED_GIFTS.map((tpl) => {
                      const busy = preparingId === tpl.id;
                      return (
                        <div
                          key={tpl.id}
                          className="shrink-0 w-[236px] rounded-xl border overflow-hidden flex flex-col justify-between transition-colors hover:border-[var(--accent)]"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-hairline)',
                          }}
                        >
                          <div>
                            <div
                              className="relative px-3 py-2 flex items-center justify-center border-b"
                              style={{
                                backgroundColor: 'var(--bg-elevated)',
                                borderColor: 'var(--border-hairline)',
                              }}
                            >
                              <span
                                className="absolute top-2 left-2 text-[10px] font-semibold px-1.5 py-0.5 rounded border"
                                style={{
                                  backgroundColor: 'var(--bg-surface)',
                                  borderColor: 'var(--border-hairline)',
                                  color: 'var(--text-secondary)',
                                }}
                              >
                                {tpl.occasionLabel}
                              </span>
                              <span
                                className="absolute top-2 right-2 text-[10px] font-mono-tabular px-1.5 py-0.5 rounded"
                                style={{
                                  backgroundColor: 'var(--bg-surface)',
                                  color: 'var(--text-muted)',
                                }}
                              >
                                {tpl.sceneJson.length} items
                              </span>
                              <GiftBoxIllustration
                                wrappingColor={tpl.wrappingColor}
                                ribbonColor={tpl.ribbonColor}
                                className="w-full h-20"
                              />
                            </div>
                            <div className="p-2.5">
                              <h3 className="font-display text-sm font-semibold truncate">
                                {tpl.title}
                              </h3>
                              <p
                                className="mt-0.5 text-[11px] line-clamp-2 leading-snug"
                                style={{ color: 'var(--text-muted)' }}
                              >
                                {tpl.tagline}
                              </p>
                            </div>
                          </div>
                          <div
                            className="px-2.5 py-2 border-t flex items-center gap-1.5"
                            style={{ borderColor: 'var(--border-hairline)' }}
                          >
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => handleLoadPreparedTemplate(tpl)}
                              className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg border cursor-pointer whitespace-nowrap disabled:opacity-60 hover:opacity-90"
                              style={{
                                borderColor: 'var(--border-strong)',
                                backgroundColor: 'var(--bg-elevated)',
                                color: 'var(--text-primary)',
                              }}
                            >
                              <Box className="h-3 w-3" />
                              <span>Use in Studio</span>
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleSendPreparedTemplate(tpl)}
                              className="inline-flex items-center justify-center gap-1 px-2.5 py-1 text-[11px] font-semibold rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-60 hover:opacity-90"
                              style={{
                                backgroundColor: 'var(--accent)',
                                color: 'var(--accent-contrast)',
                              }}
                            >
                              <Send className="h-3 w-3" />
                              <span>{busy ? '...' : 'Send'}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <ScrollBarControl
                    targetRef={preparedScrollRef}
                    orientation="horizontal"
                    label="prepared gifts"
                    step={280}
                    onStep={() => playCozyChime('move')}
                    refreshKey={`${activeTab}-${dockCollapsed}-${PREPARED_GIFTS.length}`}
                  />
                </div>
              )}

              {/* BASE SHAPE & BASE CUSTOMIZATION TAB */}
              {activeTab === 'base' && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {BASE_SHAPE_OPTIONS.map((opt) => {
                        const active = baseShape === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setBaseShape(opt.value)}
                            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-xl border transition-colors cursor-pointer whitespace-nowrap"
                            style={{
                              backgroundColor: active ? 'var(--accent)' : 'var(--bg-surface)',
                              borderColor: active ? 'var(--accent)' : 'var(--border-hairline)',
                              color: active ? 'var(--accent-contrast)' : 'var(--text-primary)',
                            }}
                          >
                            <BaseShapeIcon shape={opt.value} />
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex flex-wrap items-center gap-4">
                      <label
                        className="flex items-center gap-2 text-xs"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <span>Base Size</span>
                        <input
                          type="range"
                          min={0.7}
                          max={1.45}
                          step={0.05}
                          value={baseSize}
                          onChange={(e) => setBaseSize(Number(e.target.value))}
                          className="w-24 accent-[var(--accent)]"
                        />
                        <span className="font-mono-tabular w-9">{baseSize.toFixed(2)}x</span>
                      </label>

                      <label
                        className="flex items-center gap-2 text-xs"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <span>Snow Drifts</span>
                        <input
                          type="range"
                          min={0}
                          max={1.5}
                          step={0.05}
                          value={snowDepth}
                          onChange={(e) => setSnowDepth(Number(e.target.value))}
                          className="w-24 accent-[var(--accent)]"
                        />
                        <span className="font-mono-tabular w-10">{Math.round(snowDepth * 100)}%</span>
                      </label>

                      <button
                        type="button"
                        onClick={() => setSnowSeed(Math.floor(Math.random() * 900000) + 1)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border cursor-pointer whitespace-nowrap"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-hairline)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        <Shuffle className="h-3 w-3" />
                        <span>New Drifts</span>
                      </button>
                    </div>
                  </div>

                  {/* Quick Occasion Mood Theme Selector */}
                  <div
                    className="flex flex-wrap items-center gap-1.5 pt-2 border-t"
                    style={{ borderColor: 'var(--border-hairline)' }}
                  >
                    <span className="text-xs mr-1" style={{ color: 'var(--text-muted)' }}>
                      Occasion Mood
                    </span>
                    {OCCASION_STUDIO_PALETTES.map((pal) => {
                      const active = moodSlug === pal.slug;
                      return (
                        <button
                          key={pal.slug}
                          type="button"
                          onClick={() => applyOccasionMood(pal.slug, true)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-lg border cursor-pointer transition-colors whitespace-nowrap"
                          style={{
                            backgroundColor: active ? 'var(--bg-elevated)' : 'var(--bg-surface)',
                            borderColor: active ? 'var(--accent)' : 'var(--border-hairline)',
                            color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                          }}
                        >
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: pal.swatch }}
                            aria-hidden="true"
                          />
                          <span>{pal.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                    <ColorSwatchPicker
                      label="Base Top Surface"
                      includeNeutrals
                      size="sm"
                      value={baseTopColor}
                      onChange={(hex) => setBaseTopColor(hex)}
                    />
                    <ColorSwatchPicker
                      label="Base Side & Body"
                      includeNeutrals
                      size="sm"
                      value={baseSideColor}
                      onChange={(hex) => setBaseSideColor(hex)}
                    />
                  </div>
                </div>
              )}

              {/* SIZE, SHAPE STYLE & TRANSFORM TAB */}
              {activeTab === 'edit' && (
                <div className="space-y-3">
                  {!selectedObj ? (
                    <p className="text-sm py-2" style={{ color: 'var(--text-secondary)' }}>
                      Click any gift in the 3D scene to customize its shape style, width, height, depth, rotation, or swap it for another item.
                    </p>
                  ) : (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          {(
                            [
                              ['translate', 'Move (G)', Move],
                              ['rotate', 'Rotate (R)', RotateCw],
                              ['scale', 'Resize (S)', Scaling],
                            ] as const
                          ).map(([mode, label, Icon]) => {
                            const active = gizmoMode === mode;
                            return (
                              <button
                                key={mode}
                                type="button"
                                onClick={() => setGizmoMode(mode)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border cursor-pointer whitespace-nowrap"
                                style={{
                                  backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                                  borderColor: active ? 'var(--accent)' : 'var(--border-hairline)',
                                }}
                              >
                                <Icon className="h-3.5 w-3.5" />
                                <span>{label}</span>
                              </button>
                            );
                          })}

                          <button
                            type="button"
                            onClick={() => handleRotateStep(-Math.PI / 8)}
                            className="p-1.5 rounded-lg border cursor-pointer"
                            style={{ borderColor: 'var(--border-hairline)' }}
                            title="Rotate left"
                            aria-label="Rotate left"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRotateStep(Math.PI / 8)}
                            className="p-1.5 rounded-lg border cursor-pointer"
                            style={{ borderColor: 'var(--border-hairline)' }}
                            title="Rotate right"
                            aria-label="Rotate right"
                          >
                            <RotateCw className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="flex items-center gap-2">
                          <select
                            aria-label="Replace selected object"
                            value={selectedObj.modelType}
                            onChange={(e) => handleReplaceSelected(e.target.value as ModelType)}
                            className="rounded-lg border px-2 py-1 text-xs outline-none max-w-[150px]"
                            style={{
                              backgroundColor: 'var(--bg-surface)',
                              borderColor: 'var(--border-hairline)',
                            }}
                          >
                            {uniqueModelTypes.map((m) => (
                              <option key={m.type} value={m.type}>
                                {m.name}
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            onClick={handleDuplicateSelected}
                            className="p-1.5 rounded-lg border cursor-pointer"
                            style={{ borderColor: 'var(--border-hairline)' }}
                            title="Duplicate"
                            aria-label="Duplicate selected object"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={handleDeleteSelected}
                            className="p-1.5 rounded-lg border cursor-pointer"
                            style={{
                              borderColor: 'var(--border-hairline)',
                              color: 'var(--danger)',
                            }}
                            title="Remove"
                            aria-label="Remove selected object"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Object Shape Style + Width / Height / Depth Sliders */}
                      <div className="flex flex-wrap items-center justify-between gap-4 pt-1 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs mr-1" style={{ color: 'var(--text-muted)' }}>
                            Shape
                          </span>
                          {OBJECT_SHAPE_OPTIONS.map((opt) => {
                            const active = (selectedObj.shapeStyle ?? 'classic') === opt.value;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                onClick={() => handleShapeStyleChange(opt.value)}
                                className="px-2.5 py-1 text-xs font-medium rounded-md border cursor-pointer whitespace-nowrap"
                                style={{
                                  backgroundColor: active ? 'var(--accent)' : 'var(--bg-surface)',
                                  borderColor: active ? 'var(--accent)' : 'var(--border-hairline)',
                                  color: active ? 'var(--accent-contrast)' : 'var(--text-secondary)',
                                }}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>

                        <button
                          type="button"
                          onClick={() => setLockRatio((p) => !p)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-md border cursor-pointer"
                          style={{
                            borderColor: 'var(--border-hairline)',
                            backgroundColor: lockRatio ? 'var(--bg-surface)' : 'transparent',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          {lockRatio ? (
                            <Lock className="h-3 w-3" />
                          ) : (
                            <Unlock className="h-3 w-3" />
                          )}
                          <span>{lockRatio ? 'Proportions Locked' : 'Free Resize'}</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <label className="flex items-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                          <span className="w-12">Width</span>
                          <input
                            type="range"
                            min={0.35}
                            max={2.4}
                            step={0.05}
                            value={selectedObj.scale[0]}
                            onChange={(e) => handleScaleAxis('x', Number(e.target.value))}
                            className="flex-1 accent-[var(--accent)]"
                          />
                          <span className="font-mono-tabular w-8">{selectedObj.scale[0].toFixed(2)}</span>
                        </label>
                        <label className="flex items-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                          <span className="w-12">Height</span>
                          <input
                            type="range"
                            min={0.35}
                            max={2.4}
                            step={0.05}
                            value={selectedObj.scale[1]}
                            onChange={(e) => handleScaleAxis('y', Number(e.target.value))}
                            className="flex-1 accent-[var(--warm)]"
                          />
                          <span className="font-mono-tabular w-8">{selectedObj.scale[1].toFixed(2)}</span>
                        </label>
                        <label className="flex items-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                          <span className="w-12">Depth</span>
                          <input
                            type="range"
                            min={0.35}
                            max={2.4}
                            step={0.05}
                            value={selectedObj.scale[2]}
                            onChange={(e) => handleScaleAxis('z', Number(e.target.value))}
                            className="flex-1 accent-[var(--info)]"
                          />
                          <span className="font-mono-tabular w-8">{selectedObj.scale[2].toFixed(2)}</span>
                        </label>
                      </div>

                      {/* Rotation Sliders (Turn Y, Tilt X, Roll Z) */}
                      <div
                        className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_1fr_auto] gap-3 items-center pt-1.5 border-t"
                        style={{ borderColor: 'var(--border-hairline)' }}
                      >
                        <label className="flex items-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                          <span className="w-12">Turn</span>
                          <input
                            type="range"
                            min={-180}
                            max={180}
                            step={1}
                            value={Math.round((selectedObj.rotation[1] * 180) / Math.PI)}
                            onChange={(e) => handleRotationAxis('y', Number(e.target.value))}
                            className="flex-1 accent-[var(--warm)]"
                          />
                          <span className="font-mono-tabular w-9 text-right">
                            {Math.round((selectedObj.rotation[1] * 180) / Math.PI)}°
                          </span>
                        </label>
                        <label className="flex items-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                          <span className="w-12">Tilt X</span>
                          <input
                            type="range"
                            min={-180}
                            max={180}
                            step={1}
                            value={Math.round((selectedObj.rotation[0] * 180) / Math.PI)}
                            onChange={(e) => handleRotationAxis('x', Number(e.target.value))}
                            className="flex-1 accent-[var(--rose)]"
                          />
                          <span className="font-mono-tabular w-9 text-right">
                            {Math.round((selectedObj.rotation[0] * 180) / Math.PI)}°
                          </span>
                        </label>
                        <label className="flex items-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                          <span className="w-12">Roll Z</span>
                          <input
                            type="range"
                            min={-180}
                            max={180}
                            step={1}
                            value={Math.round((selectedObj.rotation[2] * 180) / Math.PI)}
                            onChange={(e) => handleRotationAxis('z', Number(e.target.value))}
                            className="flex-1 accent-[var(--info)]"
                          />
                          <span className="font-mono-tabular w-9 text-right">
                            {Math.round((selectedObj.rotation[2] * 180) / Math.PI)}°
                          </span>
                        </label>
                        <button
                          type="button"
                          onClick={handleResetRotation}
                          className="px-2.5 py-1 text-[11px] font-medium rounded-md border cursor-pointer whitespace-nowrap"
                          style={{
                            borderColor: 'var(--border-hairline)',
                            backgroundColor: 'var(--bg-surface)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          Reset Angle
                        </button>
                      </div>

                      {/* 8-Way Portable Movement Pad + Vertical Lift (Y) */}
                      <div
                        className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t"
                        style={{ borderColor: 'var(--border-hairline)' }}
                      >
                        <div className="flex items-center gap-3">
                          <div className="grid grid-cols-3 gap-1 shrink-0" aria-label="Move gift in 8 directions">
                            {([
                              [-0.25, -0.25, ArrowUpLeft, 'Back-Left'],
                              [0, -0.25, ArrowUp, 'Back'],
                              [0.25, -0.25, ArrowUpRight, 'Back-Right'],
                              [-0.25, 0, ArrowLeft, 'Left'],
                              [0, 0, Crosshair, 'Center'],
                              [0.25, 0, ArrowRight, 'Right'],
                              [-0.25, 0.25, ArrowDownLeft, 'Front-Left'],
                              [0, 0.25, ArrowDown, 'Front'],
                              [0.25, 0.25, ArrowDownRight, 'Front-Right'],
                            ] as const).map(([dx, dz, Icon, label]) => (
                              <button
                                key={label}
                                type="button"
                                onClick={() => (dx === 0 && dz === 0 ? handleCenterSelected() : handleNudgeSelected(dx, dz))}
                                title={`Move ${label}`}
                                aria-label={`Move ${label}`}
                                className="h-7 w-7 rounded-lg border flex items-center justify-center cursor-pointer transition-colors hover:border-[var(--accent)]"
                                style={{
                                  backgroundColor: dx === 0 && dz === 0 ? 'var(--bg-elevated)' : 'var(--bg-surface)',
                                  borderColor: 'var(--border-hairline)',
                                  color: dx === 0 && dz === 0 ? 'var(--accent)' : 'var(--text-primary)',
                                }}
                              >
                                <Icon className="h-3.5 w-3.5" />
                              </button>
                            ))}
                          </div>
                          <div className="text-[11px] leading-snug max-w-[190px]" style={{ color: 'var(--text-muted)' }}>
                            <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>Move in any direction</p>
                            <p>Drag freely in 360° on the base, use all 8 arrows (diagonals included), or arrow keys.</p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[220px] max-w-[340px]">
                          <label className="flex items-center gap-2 text-xs flex-1" style={{ color: 'var(--text-muted)' }}>
                            <span className="w-12 shrink-0">Lift Y</span>
                            <input
                              type="range"
                              min={0}
                              max={3.2}
                              step={0.05}
                              value={selectedObj.position[1]}
                              onChange={(e) => handleElevationChange(Number(e.target.value))}
                              className="flex-1 accent-[var(--accent)]"
                            />
                            <span className="font-mono-tabular w-9 text-right">
                              {selectedObj.position[1].toFixed(2)}
                            </span>
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              handleElevationChange(0);
                              playCozyChime('move');
                            }}
                            className="px-2.5 py-1 text-[11px] font-medium rounded-md border cursor-pointer whitespace-nowrap"
                            style={{
                              borderColor: 'var(--border-hairline)',
                              backgroundColor: 'var(--bg-surface)',
                              color: 'var(--text-secondary)',
                            }}
                          >
                            Drop to base
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* COLORS TAB */}
              {activeTab === 'colors' && (
                <div className="space-y-3">
                  {!selectedObj ? (
                    <div className="space-y-3">
                      <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                        Select any gift object to recolor it — or customize the diorama base palette below:
                      </p>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <ColorSwatchPicker
                          label="Base Top Color"
                          swatches={ALL_OBJECT_SWATCHES}
                          size="sm"
                          value={baseTopColor}
                          onChange={(hex) => setBaseTopColor(hex)}
                        />
                        <ColorSwatchPicker
                          label="Base Side Color"
                          swatches={ALL_OBJECT_SWATCHES}
                          size="sm"
                          value={baseSideColor}
                          onChange={(hex) => setBaseSideColor(hex)}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                          Recoloring <strong style={{ color: 'var(--text-primary)' }}>{selectedMeta?.name}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={handleRandomizeColors}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs rounded-lg border cursor-pointer"
                          style={{
                            borderColor: 'var(--border-hairline)',
                            backgroundColor: 'var(--bg-surface)',
                          }}
                        >
                          <Shuffle className="h-3 w-3" />
                          <span>Shuffle Colors</span>
                        </button>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <ColorSwatchPicker
                          label="Primary Color"
                          includeNeutrals
                          size="sm"
                          value={selectedObj.color}
                          onChange={(hex) => handleColorChange('primary', hex)}
                        />
                        <ColorSwatchPicker
                          label="Accent / Ribbon / Trim"
                          swatches={MACCHIATO_SWATCHES}
                          size="sm"
                          value={selectedObj.secondaryColor ?? '#f5a97f'}
                          onChange={(hex) => handleColorChange('secondary', hex)}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* WRAP & SAVE TAB */}
              {activeTab === 'wrap' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Gift title"
                      maxLength={80}
                      className="rounded-lg border px-3 py-1.5 text-xs outline-none"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-hairline)',
                      }}
                    />
                    <select
                      value={recipientId}
                      onChange={(e) => setRecipientId(e.target.value)}
                      aria-label="Intended recipient"
                      className="rounded-lg border px-3 py-1.5 text-xs outline-none"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-hairline)',
                      }}
                    >
                      <option value="">Recipient (optional)</option>
                      {connections.map((c) => (
                        <option key={c.id} value={String(c.id)}>
                          {c.name} ({c.relationship})
                        </option>
                      ))}
                    </select>
                    <select
                      value={occasionId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setOccasionId(nextId);
                        const occ = occasions.find((o) => String(o.id) === nextId);
                        if (occ) applyOccasionMood(occ.slug, true);
                      }}
                      aria-label="Gift reason"
                      className="rounded-lg border px-3 py-1.5 text-xs outline-none"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-hairline)',
                      }}
                    >
                      <option value="" disabled>
                        Gift reason
                      </option>
                      {occasions.map((o) => (
                        <option key={o.id} value={String(o.id)}>
                          {o.name}
                          {o.isActive ? '' : ' (Preview)'}
                        </option>
                      ))}
                      <option value={CUSTOM_REASON}>Custom</option>
                    </select>
                    {occasionId === CUSTOM_REASON && (
                      <input
                        type="text"
                        value={customReason}
                        onChange={(e) => setCustomReason(e.target.value)}
                        placeholder="Type your own reason (e.g. Just because)"
                        maxLength={120}
                        aria-label="Custom gift reason"
                        className="sm:col-span-3 rounded-lg border px-3 py-1.5 text-xs outline-none"
                        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-hairline)' }}
                      />
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <ColorSwatchPicker
                      label="Wrapping Paper"
                      swatches={MACCHIATO_SWATCHES}
                      size="sm"
                      value={wrappingColor}
                      onChange={(hex) => setWrappingColor(hex)}
                    />
                    <ColorSwatchPicker
                      label="Ribbon & Bow"
                      swatches={MACCHIATO_SWATCHES}
                      size="sm"
                      value={ribbonColor}
                      onChange={(hex) => setRibbonColor(hex)}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                    <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                      <input
                        type="text"
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        placeholder="Write a warm note to tuck inside..."
                        maxLength={500}
                        className="flex-1 rounded-lg border px-3 py-1.5 text-xs outline-none"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-hairline)',
                        }}
                      />
                      <select
                        value={paddingLevel}
                        onChange={(e) => setPaddingLevel(e.target.value as PaddingLevel)}
                        aria-label="Box padding"
                        className="rounded-lg border px-2.5 py-1.5 text-xs outline-none"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-hairline)',
                        }}
                      >
                        <option value="snug">Snug Fit</option>
                        <option value="cozy">Cozy Padding</option>
                        <option value="generous">Generous Box</option>
                      </select>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="relative inline-flex">
                        {unwrapHint && isWrapped && (
                          <span
                            role="status"
                            className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 z-20 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium shadow-lg"
                            style={{
                              backgroundColor: 'var(--bg-elevated)',
                              color: 'var(--text-primary)',
                              border: '1px solid var(--border-strong)',
                            }}
                          >
                            Double-click the gift box (or button) to unwrap!
                          </span>
                        )}
                        <button
                          type="button"
                          disabled={isAnimatingWrap}
                          onClick={isWrapped ? triggerUnwrapHint : handleWrapPresent}
                          onDoubleClick={isWrapped && !isAnimatingWrap ? handleUnwrapPreview : undefined}
                          title={isWrapped ? 'Double-click to unwrap' : 'Wrap your diorama'}
                          className="btn-mauve inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg border border-transparent cursor-pointer disabled:opacity-50 whitespace-nowrap select-none"
                        >
                          {isWrapped ? (
                            <PackageOpen className="h-3.5 w-3.5" />
                          ) : (
                            <Gift className="h-3.5 w-3.5" />
                          )}
                          <span>{isWrapped ? 'Double-click to Unwrap' : 'Wrap Present'}</span>
                        </button>
                      </span>

                      {([
                        { key: 'save' as const, label: saving ? 'Saving...' : editingGiftId ? 'Update Gift' : 'Save Gift', Icon: Save },
                        { key: 'send' as const, label: 'Send Gift', Icon: Send },
                      ]).map(({ key, label, Icon }) => (
                        <span key={key} className="relative inline-flex">
                          {wrapHint === key && (!isWrapped || (key === 'send' && sendBlocker)) && (
                            <span
                              role="status"
                              className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 z-20 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium shadow-lg"
                              style={{ backgroundColor: 'var(--bg-elevated)', color: 'var(--text-primary)', border: '1px solid var(--border-strong)' }}
                            >
                              {!isWrapped ? `Wrap your present first, then you can ${key === 'save' ? 'save' : 'send'} it.` : sendBlocker}
                            </span>
                          )}
                          <button
                            type="button"
                            aria-disabled={!isWrapped || saving || isAnimatingWrap || (key === 'send' && Boolean(sendBlocker))}
                            title={!isWrapped ? 'Wrap your present first' : undefined}
                            onClick={async () => {
                              if (!isWrapped) {
                                showWrapHint(key);
                                return;
                              }
                              if (saving || isAnimatingWrap) return;
                              if (key === 'send' && sendBlocker) {
                                showWrapHint('send');
                                return;
                              }
                              if (key === 'save') {
                                await handleSaveGift('wrapped');
                              } else {
                                const id = await handleSaveGift('wrapped', { skipDeliver: true });
                                if (id) setSendTarget({ id, title: title.trim() });
                              }
                            }}
                            className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap ${
                              key === 'send' && isWrapped && !sendBlocker ? 'btn-mauve' : ''
                            } ${isWrapped && !(key === 'send' && sendBlocker) ? 'cursor-pointer' : 'cursor-not-allowed'}`}
                            style={
                              !isWrapped || (key === 'send' && sendBlocker)
                                ? { backgroundColor: 'var(--bg-surface)', color: 'var(--text-muted, var(--text-secondary))', opacity: 0.55, border: '1px solid var(--border-hairline)' }
                                : key === 'save'
                                  ? { backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)', opacity: saving ? 0.5 : 1 }
                                  : { opacity: saving ? 0.5 : 1 }
                            }
                          >
                            <Icon className="h-3.5 w-3.5" />
                            <span>{label}</span>
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
            {/* Centered interactive vertical scroll bar whenever tab content overflows */}
            <ScrollBarControl
              targetRef={tabContentScrollRef}
              orientation="vertical"
              label="controls"
              step={140}
              onStep={() => playCozyChime('move')}
              refreshKey={`${activeTab}-${dockCollapsed}-${selectedId ?? ''}-${occasionId}-${festivalFilter}-${categoryFilter}-${filteredCatalog.length}`}
              className="py-1.5 border-t"
              style={{ borderColor: 'var(--border-hairline)' }}
            />
            </div>
            </div>
        </div>
      )}
      {sendTarget && (
        <SendGiftModal
          gift={sendTarget}
          connections={connections}
          initialConnectionId={recipientId || undefined}
          onClose={() => setSendTarget(null)}
          onSent={(msg) => {
            setSendTarget(null);
            showToast(msg);
          }}
        />
      )}
    </div>
  );
}
