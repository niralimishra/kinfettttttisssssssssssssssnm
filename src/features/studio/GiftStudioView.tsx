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
  ChevronLeft,
  ChevronRight,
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
import { useAuth } from '../../contexts/AuthContext';
import { useFestival } from '../../contexts/FestivalContext';
import { useTheme } from '../../contexts/ThemeContext';
import { useToast } from '../../contexts/ToastContext';
import type { FestivalThemeId } from '../../shared/festivals';
import {
  FESTIVAL_CATALOG_LABELS,
  FESTIVAL_GIFT_CATALOG,
} from '../../shared/festivalCatalog';
import {
  BASE_SHAPE_OPTIONS,
  MODEL_CATALOG,
  OBJECT_SHAPE_OPTIONS,
  PADDING_VALUES,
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
import {
  DioramaCanvas,
  type DioramaCanvasHandle,
  type GizmoMode,
} from './DioramaCanvas';
import { STUDIO_PARTICLE_PRESETS, getStudioParticlePreset } from './particlePresets';
import { playCozyChime } from './audioChime';
import { ModelPreviewThumb } from './ModelPreviewThumb';
import { FestivalAmbientOverlay } from '../festivals/FestivalDecorations';

type DockTab = 'objects' | 'base' | 'edit' | 'colors' | 'wrap';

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
  const [activeTab, setActiveTab] = useState<DockTab>('objects');
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<ModelCategory | 'all'>('all');
  const [festivalFilter, setFestivalFilter] = useState<FestivalThemeId | 'all' | 'classic'>(() =>
    activeThemeId !== 'default' ? activeThemeId : 'all',
  );
  const [objectSearch, setObjectSearch] = useState('');
  const [otherFestivalsPos, setOtherFestivalsPos] = useState<{ left: number; bottom: number } | null>(null);

  // Draggable Show/Hide Controls handle state
  const studioRootRef = useRef<HTMLDivElement | null>(null);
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

  // Centered scrollbar state for the horizontal gift catalog & tab content area
  const catalogScrollRef = useRef<HTMLDivElement | null>(null);
  const tabContentScrollRef = useRef<HTMLDivElement | null>(null);
  const [catalogScrollState, setCatalogScrollState] = useState({
    ratio: 0,
    thumbPct: 100,
    canScroll: false,
  });
  const [tabCanScrollDown, setTabCanScrollDown] = useState(false);
  const [tabScrollPct, setTabScrollPct] = useState(0);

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

  const handleAddObject = (modelOrItem: ModelType | ModelCatalogItem) => {
    if (isWrapped) handleUnwrapPreview();
    const meta =
      typeof modelOrItem === 'string'
        ? MODEL_CATALOG.find((m) => m.type === modelOrItem) ??
          FESTIVAL_GIFT_CATALOG.find((m) => m.type === modelOrItem)
        : modelOrItem;
    if (!meta) return;

    const ringAngle = (objects.length * 1.15) % (Math.PI * 2);
    const radius = objects.length === 0 ? 0 : Math.min(2.6 * baseSize, 0.8 + (objects.length % 4) * 0.52);
    const x = Number((Math.cos(ringAngle) * radius).toFixed(2));
    const z = Number((Math.sin(ringAngle) * radius).toFixed(2));

    const item: DioramaObjectData = {
      instanceId: makeInstanceId(),
      modelType: meta.type,
      position: [x, 0, z],
      rotation: [0, Number((-ringAngle).toFixed(2)), 0],
      scale: [meta.defaultScale, meta.defaultScale, meta.defaultScale],
      color: meta.defaultColor,
      secondaryColor: meta.defaultSecondaryColor ?? '#f5a97f',
      shapeStyle: 'classic',
    };

    commitSnapshot(objects);
    setObjects((prev) => [...prev, item]);
    setSelectedId(item.instanceId);
    playCozyChime('place');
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
    handleObjectTransform(selectedObj.instanceId, {
      rotation: [
        selectedObj.rotation[0],
        Number((selectedObj.rotation[1] + delta).toFixed(3)),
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

  const selectGizmoMode = (mode: GizmoMode) => {
    setGizmoMode(mode);
    if (!selectedId && objects.length > 0) {
      setSelectedId(objects[0].instanceId);
    }
    if (!dockCollapsed && activeTab !== 'edit') {
      setActiveTab('edit');
    }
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

  const updateCatalogScroll = useCallback(() => {
    const el = catalogScrollRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    if (max <= 4) {
      setCatalogScrollState({ ratio: 0, thumbPct: 100, canScroll: false });
      return;
    }
    const thumbPct = Math.max(18, Math.min(90, (el.clientWidth / el.scrollWidth) * 100));
    setCatalogScrollState({
      ratio: Math.max(0, Math.min(1, el.scrollLeft / max)),
      thumbPct,
      canScroll: true,
    });
  }, []);

  const updateTabContentScroll = useCallback(() => {
    const el = tabContentScrollRef.current;
    if (!el) return;
    const max = el.scrollHeight - el.clientHeight;
    setTabCanScrollDown(max > 8 && el.scrollTop < max - 4);
    setTabScrollPct(max > 8 ? Math.max(0, Math.min(1, el.scrollTop / max)) : 0);
  }, []);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      updateCatalogScroll();
      updateTabContentScroll();
    });
    const onResize = () => {
      updateCatalogScroll();
      updateTabContentScroll();
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.cancelAnimationFrame(id);
      window.removeEventListener('resize', onResize);
    };
  }, [activeTab, dockCollapsed, filteredCatalog.length, selectedId, updateCatalogScroll, updateTabContentScroll]);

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
      <div className="relative flex-1 min-h-0 w-full overflow-hidden">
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
            if (id) {
              playCozyChime('select');
              if (activeTab === 'objects' || activeTab === 'base') {
                setActiveTab('edit');
              }
            }
          }}
          onObjectTransform={handleObjectTransform}
          onContextStatusChange={setContextLost}
        />
        {snowEnabled && <FestivalAmbientOverlay contained />}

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

      {/* Minimal Top-Left Context Label + Placement Guide */}
      <div className="absolute top-4 left-4 z-10 flex flex-col items-start gap-2 pointer-events-auto max-w-[310px]">
        <div
          className="rounded-xl border px-4 py-2.5 shadow-lg backdrop-blur-md"
          style={{
            backgroundColor: isPinkStudioTheme ? 'rgba(255, 224, 236, 0.94)' : 'var(--bg-mantle)',
            borderColor: isPinkStudioTheme ? '#f5a6c7' : 'var(--border-hairline)',
            color: isPinkStudioTheme ? '#4a1f2e' : 'var(--text-primary)',
          }}
        >
          <div className="flex items-center justify-between gap-3">
            <p className="font-display text-base font-semibold leading-tight truncate max-w-[200px]">
              {title || 'Untitled Diorama'}
            </p>
            {!isUnwrapViewer && (
              <button
                type="button"
                onClick={() => {
                  playCozyChime('select');
                  setGuideOpen((prev) => !prev);
                }}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold border cursor-pointer shrink-0 transition-opacity hover:opacity-100 opacity-90"
                style={{
                  borderColor: isPinkStudioTheme ? '#e88bb4' : 'var(--border-strong)',
                  backgroundColor: guideOpen
                    ? 'var(--accent)'
                    : isPinkStudioTheme
                      ? 'rgba(255, 245, 249, 0.95)'
                      : 'var(--bg-surface)',
                  color: guideOpen
                    ? 'var(--accent-contrast)'
                    : isPinkStudioTheme
                      ? '#4a1f2e'
                      : 'var(--text-primary)',
                }}
                aria-expanded={guideOpen}
              >
                <HelpCircle className="h-3 w-3" />
                <span>Guide</span>
              </button>
            )}
          </div>
          <p
            className="mt-0.5 text-xs capitalize"
            style={{ color: isPinkStudioTheme ? '#7a3b52' : 'var(--text-muted)' }}
          >
            {baseShape} base
            <span aria-hidden="true"> · </span>
            <span className="font-mono-tabular">{objects.length}</span>{' '}
            {objects.length === 1 ? 'object' : 'objects'}
            {selectedMeta && (
              <>
                <span aria-hidden="true"> · </span>
                {selectedMeta.name}
              </>
            )}
          </p>
          <p
            className="mt-1 text-[11px]"
            style={{ color: isPinkStudioTheme ? '#5c283b' : 'var(--text-secondary)' }}
          >
            Click a gift to move in any direction · Drag space to pan
          </p>
        </div>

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
                <strong style={{ color: 'var(--text-primary)' }}>Add gifts:</strong> Tap any item in the <strong>Gifts</strong> tray below to place it.
              </li>
              <li>
                <strong style={{ color: 'var(--text-primary)' }}>Move in any direction:</strong> Click a gift, then drag it freely in <strong>360°</strong> (including diagonals). Hold <strong>Shift + drag</strong> or use the <strong>Lift</strong> slider to raise it up &amp; down.
              </li>
              <li>
                <strong style={{ color: 'var(--text-primary)' }}>Precision pad:</strong> Use the 8-way compass arrows in <strong>Size &amp; Shape</strong> (or keyboard arrow keys) for small nudges.
              </li>
              <li>
                <strong style={{ color: 'var(--text-primary)' }}>Camera &amp; wrap:</strong> Double-click &amp; drag empty space to orbit, then open <strong>Wrap &amp; Save</strong> to tie the ribbon.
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

          <div
            className="w-px h-5 mx-0.5 shrink-0"
            style={{ backgroundColor: 'var(--border-hairline)' }}
            aria-hidden="true"
          />

          {(
            [
              ['translate', 'Move', Move],
              ['rotate', 'Rotate', RotateCw],
              ['scale', 'Resize', Scaling],
            ] as const
          ).map(([mode, label, Icon]) => {
            const active = gizmoMode === mode;
            return (
              <button
                key={mode}
                type="button"
                onClick={() => selectGizmoMode(mode)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: active ? 'var(--accent)' : 'transparent',
                  color: active ? 'var(--accent-contrast)' : 'var(--text-primary)',
                }}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Viewer Unwrap Floating CTA */}
      {isUnwrapViewer && (
        <div className="absolute top-4 right-4 z-10 flex items-center gap-2 pointer-events-auto">
          <button
            type="button"
            disabled={isAnimatingWrap}
            onClick={isWrapped ? handleUnwrapPreview : handleWrapPresent}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-xl shadow-lg cursor-pointer disabled:opacity-60"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-contrast)',
            }}
          >
            {isWrapped ? <PackageOpen className="h-4 w-4" /> : <Gift className="h-4 w-4" />}
            <span>{isWrapped ? 'Unwrap Present' : 'Re-wrap Present'}</span>
          </button>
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
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border-b"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <div className="flex items-center gap-1 overflow-x-auto">
                {(
                  [
                    { id: 'objects', label: 'Gifts', icon: Box },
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

            {/* Tab Content Area */}
            <div
              ref={tabContentScrollRef}
              onScroll={updateTabContentScroll}
              className="relative px-4 py-2.5 max-h-[248px] overflow-y-auto scroll-smooth"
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
                                className="fixed z-[61] w-[220px] max-h-[60vh] overflow-y-auto rounded-xl border p-1.5 shadow-xl"
                                style={{
                                  left: otherFestivalsPos.left,
                                  bottom: otherFestivalsPos.bottom,
                                  backgroundColor: 'var(--bg-elevated)',
                                  borderColor: 'var(--border-strong)',
                                }}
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
                            </>
                          )}
                        </>
                      );
                    })()}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1 overflow-x-auto">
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

                  <div
                    ref={catalogScrollRef}
                    onScroll={updateCatalogScroll}
                    className="flex items-stretch gap-2.5 overflow-x-auto pb-1 scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                  >
                    {filteredCatalog.slice(0, 60).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleAddObject(item)}
                        className="group shrink-0 w-[126px] text-left rounded-xl border p-2 transition-colors hover:border-[var(--accent)] cursor-pointer flex flex-col justify-between"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-hairline)',
                        }}
                      >
                        <div
                          className="w-full rounded-lg px-1.5 py-1.5 flex items-center justify-center mb-1.5"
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
                              + Add
                            </span>
                          </div>
                        </div>
                      </button>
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
                  {catalogScrollState.canScroll && (
                    <div className="flex items-center justify-center gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          catalogScrollRef.current?.scrollBy({ left: -280, behavior: 'smooth' });
                          playCozyChime('move');
                        }}
                        className="p-1 rounded-full border cursor-pointer opacity-75 hover:opacity-100 transition-opacity"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-hairline)',
                          color: 'var(--text-secondary)',
                        }}
                        aria-label="Scroll gifts left"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </button>
                      <div
                        role="slider"
                        tabIndex={0}
                        aria-label="Scroll gifts horizontally"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.round(catalogScrollState.ratio * 100)}
                        className="relative h-2.5 w-48 sm:w-64 rounded-full border cursor-pointer overflow-hidden"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-hairline)',
                        }}
                        onClick={(e) => {
                          const el = catalogScrollRef.current;
                          if (!el) return;
                          const rect = e.currentTarget.getBoundingClientRect();
                          const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                          el.scrollTo({ left: pct * (el.scrollWidth - el.clientWidth), behavior: 'smooth' });
                        }}
                        onPointerDown={(e) => {
                          const el = catalogScrollRef.current;
                          if (!el) return;
                          const track = e.currentTarget;
                          const rect = track.getBoundingClientRect();
                          track.setPointerCapture(e.pointerId);
                          const moveTo = (clientX: number) => {
                            const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
                            el.scrollLeft = pct * (el.scrollWidth - el.clientWidth);
                          };
                          moveTo(e.clientX);
                          const onMove = (ev: PointerEvent) => moveTo(ev.clientX);
                          const onUp = () => {
                            track.removeEventListener('pointermove', onMove);
                            track.removeEventListener('pointerup', onUp);
                            track.removeEventListener('pointercancel', onUp);
                          };
                          track.addEventListener('pointermove', onMove);
                          track.addEventListener('pointerup', onUp);
                          track.addEventListener('pointercancel', onUp);
                        }}
                      >
                        <div
                          className="absolute top-0 bottom-0 rounded-full transition-[left] duration-75"
                          style={{
                            width: `${catalogScrollState.thumbPct}%`,
                            left: `${catalogScrollState.ratio * (100 - catalogScrollState.thumbPct)}%`,
                            backgroundColor: 'var(--accent)',
                          }}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          catalogScrollRef.current?.scrollBy({ left: 280, behavior: 'smooth' });
                          playCozyChime('move');
                        }}
                        className="p-1 rounded-full border cursor-pointer opacity-75 hover:opacity-100 transition-opacity"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-hairline)',
                          color: 'var(--text-secondary)',
                        }}
                        aria-label="Scroll gifts right"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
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
                      <button
                        type="button"
                        disabled={isAnimatingWrap}
                        onClick={isWrapped ? handleUnwrapPreview : handleWrapPresent}
                        className="btn-mauve inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg border border-transparent cursor-pointer disabled:opacity-50 whitespace-nowrap"
                      >
                        {isWrapped ? (
                          <PackageOpen className="h-3.5 w-3.5" />
                        ) : (
                          <Gift className="h-3.5 w-3.5" />
                        )}
                        <span>{isWrapped ? 'Unwrap Preview' : 'Wrap Present'}</span>
                      </button>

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
            {/* Centered vertical scroll pill indicator when tab content has more rows below */}
            {activeTab !== 'objects' && tabCanScrollDown && (
              <div className="flex justify-center py-1 border-t" style={{ borderColor: 'var(--border-hairline)' }}>
                <button
                  type="button"
                  onClick={() => tabContentScrollRef.current?.scrollBy({ top: 140, behavior: 'smooth' })}
                  className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[10px] font-medium cursor-pointer transition-opacity opacity-80 hover:opacity-100"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <span
                    className="inline-block h-1.5 w-8 rounded-full overflow-hidden relative"
                    style={{ backgroundColor: 'var(--border-strong)' }}
                    aria-hidden="true"
                  >
                    <span
                      className="absolute top-0 bottom-0 left-0 rounded-full"
                      style={{
                        width: `${Math.max(28, tabScrollPct * 100)}%`,
                        backgroundColor: 'var(--accent)',
                      }}
                    />
                  </span>
                  <span>Scroll for more</span>
                  <ChevronDown className="h-3 w-3" />
                </button>
              </div>
            )}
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
