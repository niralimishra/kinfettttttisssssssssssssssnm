import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Calendar,
  ChevronDown,
  Edit3,
  Download,
  FileText,
  Gift,
  Inbox,
  PackageOpen,
  Plus,
  Send,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../../lib/api';
import { useToast } from '../../contexts/ToastContext';
import {
  GIFT_SEASON_OPTIONS,
  getGiftSeasonAndYear,
  inferSeasonFromMonth,
  isReceivedGift,
  type ConnectionItem,
  type GiftItem,
  type GiftSeason,
  type ReceivedFile,
  type SentFile,
} from '../../shared/models';
import { PREPARED_GIFTS, type PreparedGiftTemplate } from '../../shared/preparedGifts';
import { playCozyChime } from '../studio/audioChime';
import { MACCHIATO_SWATCHES } from '../../shared/palette';
import { ColorSwatchPicker } from '../../components/ColorSwatchPicker';
import { SendGiftModal } from './SendGiftModal';
import { ConfirmDialog } from '../../components/ConfirmDialog';

type SectionTab = 'all' | 'prepared' | 'crafted' | 'received';

interface ReceivedFormState {
  title: string;
  connectionId: string;
  customSender: string;
  season: GiftSeason;
  year: number;
  message: string;
  wrappingColor: string;
  ribbonColor: string;
}

function getDefaultSeason(): GiftSeason {
  return inferSeasonFromMonth(new Date().getMonth());
}

function getDefaultYear(): number {
  return new Date().getFullYear();
}

function makeDefaultReceivedForm(): ReceivedFormState {
  return {
    title: '',
    connectionId: '',
    customSender: '',
    season: getDefaultSeason(),
    year: getDefaultYear(),
    message: '',
    wrappingColor: '#c6a0f6',
    ribbonColor: '#f5a97f',
  };
}

function GiftBoxIllustration({
  wrappingColor,
  ribbonColor,
}: {
  wrappingColor: string;
  ribbonColor: string;
}) {
  return (
    <svg viewBox="0 0 180 120" className="w-full h-36" aria-hidden="true">
      <ellipse cx="90" cy="102" rx="52" ry="8" fill="rgba(0,0,0,0.22)" />
      {/* Box base */}
      <rect x="46" y="48" width="88" height="52" rx="5" fill={wrappingColor} />
      <rect x="46" y="48" width="88" height="52" rx="5" fill="rgba(0,0,0,0.12)" />
      {/* Vertical ribbon */}
      <rect x="83" y="48" width="14" height="52" fill={ribbonColor} />
      {/* Lid */}
      <rect x="40" y="34" width="100" height="18" rx="4" fill={wrappingColor} />
      <rect x="83" y="34" width="14" height="18" fill={ribbonColor} />
      {/* Bow loops */}
      <ellipse
        cx="76"
        cy="26"
        rx="16"
        ry="9"
        transform="rotate(-22 76 26)"
        fill="none"
        stroke={ribbonColor}
        strokeWidth="6"
      />
      <ellipse
        cx="104"
        cy="26"
        rx="16"
        ry="9"
        transform="rotate(22 104 26)"
        fill="none"
        stroke={ribbonColor}
        strokeWidth="6"
      />
      <circle cx="90" cy="31" r="6" fill={ribbonColor} />
    </svg>
  );
}

function GiftCard({
  gift,
  onOpen,
  onEdit,
  onSend,
  onDelete,
}: {
  gift: GiftItem;
  onOpen: () => void;
  onEdit?: () => void;
  onSend?: () => void;
  onDelete: () => void;
}) {
  const received = isReceivedGift(gift);
  const period = getGiftSeasonAndYear(gift);
  const senderLabel = gift.connectionName || gift.boundsJson?.senderName || 'Someone special';

  return (
    <div
      className="rounded-2xl border overflow-hidden flex flex-col justify-between"
      style={{
        backgroundColor: 'var(--bg-mantle)',
        borderColor: 'var(--border-hairline)',
      }}
    >
      <div>
        <div
          className="relative p-4 flex items-center justify-center border-b"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <span
            className="absolute top-3 left-3 text-[11px] font-semibold px-2.5 py-1 rounded-md border"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-secondary)',
            }}
          >
            {period.label}
          </span>
          {received && (
            <span
              className="absolute top-3 right-3 text-[11px] font-semibold px-2.5 py-1 rounded-md"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-contrast)',
              }}
            >
              Received
            </span>
          )}
          <GiftBoxIllustration
            wrappingColor={gift.wrappingColor}
            ribbonColor={gift.ribbonColor}
          />
        </div>
        <div className="p-5">
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            {received
              ? `From ${senderLabel}`
              : gift.connectionName
                ? `For ${gift.connectionName}`
                : 'Personal keepsake'}
            {(gift.occasionName || gift.boundsJson?.customReason) && (
              <>
                <span aria-hidden="true"> · </span>
                {gift.occasionName || gift.boundsJson?.customReason}
              </>
            )}
            <span aria-hidden="true"> · </span>
            <span className="font-mono-tabular">{gift.sceneJson.length}</span> objects
          </p>
          <h3 className="mt-1 font-display text-xl font-semibold truncate">
            {gift.title}
          </h3>
          {gift.message && (
            <p
              className="mt-1.5 text-sm line-clamp-2 leading-relaxed"
              style={{ color: 'var(--text-secondary)' }}
            >
              “{gift.message}”
            </p>
          )}
          {!received && gift.boundsJson && (
            <p className="mt-2.5 text-xs font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
              Box {gift.boundsJson.width.toFixed(1)} × {gift.boundsJson.depth.toFixed(1)} ×{' '}
              {gift.boundsJson.height.toFixed(1)}
              <span aria-hidden="true"> · </span>
              {gift.status === 'wrapped' ? 'Wrapped' : 'Draft'}
            </p>
          )}
        </div>
      </div>

      <div
        className="px-5 py-3.5 border-t flex items-center justify-between gap-2"
        style={{ borderColor: 'var(--border-hairline)' }}
      >
        <button
          type="button"
          onClick={onOpen}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
          style={{
            backgroundColor: 'var(--accent)',
            color: 'var(--accent-contrast)',
          }}
        >
          <PackageOpen className="h-3.5 w-3.5" />
          <span>Open & Unwrap</span>
        </button>
        <div className="flex items-center gap-1">
          {onSend && (
            <button
              type="button"
              onClick={onSend}
              className="p-2 rounded-lg opacity-70 hover:opacity-100 cursor-pointer"
              title="Send to someone"
              aria-label={`Send ${gift.title}`}
            >
              <Send className="h-4 w-4" />
            </button>
          )}
          {onEdit && (
            <button
              type="button"
              onClick={onEdit}
              className="p-2 rounded-lg opacity-70 hover:opacity-100 cursor-pointer"
              title="Edit in Studio"
              aria-label={`Edit ${gift.title}`}
            >
              <Edit3 className="h-4 w-4" />
            </button>
          )}
          {gift.senderUserId === undefined && (
            <button
              type="button"
              onClick={onDelete}
              className="p-2 rounded-lg opacity-70 hover:opacity-100 cursor-pointer"
              style={{ color: 'var(--danger)' }}
              title="Delete gift"
              aria-label={`Delete ${gift.title}`}
            >
              <Trash2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function GiftsGalleryView() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [gifts, setGifts] = useState<GiftItem[]>([]);
  const [connections, setConnections] = useState<ConnectionItem[]>([]);
  const [activeTab, setActiveTab] = useState<SectionTab>('all');
  const [recipientFilter, setRecipientFilter] = useState<string>('all');
  const [seasonFilter, setSeasonFilter] = useState<string>('all');
  const [yearFilter, setYearFilter] = useState<string>('all');
  const [periodMenuOpen, setPeriodMenuOpen] = useState(false);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [receivedFiles, setReceivedFiles] = useState<ReceivedFile[]>([]);
  const [sentFiles, setSentFiles] = useState<SentFile[]>([]);
  const [sendTarget, setSendTarget] = useState<GiftItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<GiftItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [receivedModalOpen, setReceivedModalOpen] = useState(false);
  const [receivedForm, setReceivedForm] = useState<ReceivedFormState>(makeDefaultReceivedForm);
  const [savingReceived, setSavingReceived] = useState(false);
  const [receivedError, setReceivedError] = useState<string | null>(null);
  const [preparingId, setPreparingId] = useState<string | null>(null);
  const [preparedCreatedIds, setPreparedCreatedIds] = useState<Record<string, GiftItem>>({});

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [gRes, cRes, rRes, fRes, sRes] = await Promise.all([
        api.getGifts(),
        api.getConnections(),
        api.getReceivedGifts().catch(() => ({ gifts: [] as GiftItem[] })),
        api.getReceivedFiles().catch(() => ({ files: [] as ReceivedFile[] })),
        api.getSentFiles().catch(() => ({ files: [] as SentFile[] })),
      ]);
      setReceivedFiles(fRes.files);
      setSentFiles(sRes.files);
      // Gifts other people sent to this account are merged in as "received" (read-only).
      setGifts([...gRes.gifts, ...rRes.gifts]);
      setConnections(cRes.connections);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load saved gifts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Build available years & quick "Season Year" presets (e.g. "Holidays 2026")
  const { availableYears, periodPresets } = useMemo(() => {
    const currentYear = getDefaultYear();
    const yearSet = new Set<number>([currentYear, currentYear - 1]);
    const presetCounts = new Map<string, { season: GiftSeason; year: number; label: string; count: number }>();

    // Seed friendly recent presets so the menu feels rich even before many gifts exist
    const seedPresets: Array<{ season: GiftSeason; year: number }> = [
      { season: 'Holidays', year: currentYear },
      { season: 'Autumn', year: currentYear },
      { season: 'Summer', year: currentYear },
      { season: 'Spring', year: currentYear },
      { season: 'Winter', year: currentYear },
      { season: 'Holidays', year: currentYear - 1 },
    ];
    for (const sp of seedPresets) {
      const key = `${sp.season}|${sp.year}`;
      presetCounts.set(key, {
        season: sp.season,
        year: sp.year,
        label: `${sp.season} ${sp.year}`,
        count: 0,
      });
    }

    for (const g of gifts) {
      const p = getGiftSeasonAndYear(g);
      yearSet.add(p.year);
      const key = `${p.season}|${p.year}`;
      const existing = presetCounts.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        presetCounts.set(key, {
          season: p.season,
          year: p.year,
          label: p.label,
          count: 1,
        });
      }
    }

    const seasonOrder: Record<GiftSeason, number> = {
      Holidays: 5,
      Autumn: 4,
      Summer: 3,
      Spring: 2,
      Winter: 1,
      'Year-Round': 0,
    };

    const years = Array.from(yearSet).sort((a, b) => b - a);
    const presets = Array.from(presetCounts.values()).sort((a, b) => {
      if (b.year !== a.year) return b.year - a.year;
      return seasonOrder[b.season] - seasonOrder[a.season];
    });

    return { availableYears: years, periodPresets: presets };
  }, [gifts]);

  const matchesFilters = useCallback(
    (g: GiftItem) => {
      if (recipientFilter === 'unassigned' && g.connectionId !== null) return false;
      if (
        recipientFilter !== 'all' &&
        recipientFilter !== 'unassigned' &&
        String(g.connectionId) !== recipientFilter
      ) {
        return false;
      }

      if (seasonFilter !== 'all' || yearFilter !== 'all') {
        const period = getGiftSeasonAndYear(g);
        if (seasonFilter !== 'all' && period.season !== seasonFilter) return false;
        if (yearFilter !== 'all' && String(period.year) !== yearFilter) return false;
      }

      return true;
    },
    [recipientFilter, seasonFilter, yearFilter],
  );

  const craftedGifts = useMemo(
    () => gifts.filter((g) => !isReceivedGift(g) && matchesFilters(g)),
    [gifts, matchesFilters],
  );

  const receivedGifts = useMemo(
    () => gifts.filter((g) => isReceivedGift(g) && matchesFilters(g)),
    [gifts, matchesFilters],
  );

  const totalCrafted = useMemo(() => gifts.filter((g) => !isReceivedGift(g)).length, [gifts]);
  const totalReceived = useMemo(() => gifts.filter((g) => isReceivedGift(g)).length, [gifts]);

  const activePeriodLabel = useMemo(() => {
    if (seasonFilter !== 'all' && yearFilter !== 'all') {
      return `${seasonFilter} ${yearFilter}`;
    }
    if (seasonFilter !== 'all') return seasonFilter;
    if (yearFilter !== 'all') return `Year ${yearFilter}`;
    return 'All Seasons & Years';
  }, [seasonFilter, yearFilter]);

  const hasActiveFilter =
    seasonFilter !== 'all' || yearFilter !== 'all' || recipientFilter !== 'all';

  const clearFilters = () => {
    setSeasonFilter('all');
    setYearFilter('all');
    setRecipientFilter('all');
    setPeriodMenuOpen(false);
  };

  const openReceivedModal = () => {
    setReceivedForm(makeDefaultReceivedForm());
    setReceivedError(null);
    setReceivedModalOpen(true);
  };

  const handleSaveReceivedGift = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = receivedForm.title.trim();
    if (!title) {
      setReceivedError('Please enter a gift title.');
      return;
    }

    const selectedConn = connections.find((c) => String(c.id) === receivedForm.connectionId);
    const senderName = selectedConn ? selectedConn.name : receivedForm.customSender.trim();

    setSavingReceived(true);
    setReceivedError(null);
    try {
      await api.createGift({
        connectionId: selectedConn ? selectedConn.id : null,
        occasionId: null,
        title,
        message: receivedForm.message.trim(),
        wrappingColor: receivedForm.wrappingColor,
        ribbonColor: receivedForm.ribbonColor,
        paddingLevel: 'cozy',
        sceneJson: [
          {
            instanceId: `received-${Date.now().toString(36)}`,
            modelType: 'gift_box',
            position: [0, 0, 0],
            rotation: [0, 0.25, 0],
            scale: [1.15, 1.15, 1.15],
            color: receivedForm.wrappingColor,
            secondaryColor: receivedForm.ribbonColor,
            shapeStyle: 'classic',
          },
        ],
        boundsJson: {
          width: 2.2,
          height: 2.0,
          depth: 2.2,
          centerX: 0,
          centerY: 0,
          centerZ: 0,
          padding: 0.55,
          baseShape: 'round',
          baseSize: 1.0,
          direction: 'received',
          senderName: senderName || undefined,
          season: receivedForm.season,
          year: receivedForm.year,
        },
        status: 'wrapped',
      });
      setReceivedModalOpen(false);
      showToast(`Saved "${title}" to Gifts You've Received.`);
      await loadData();
    } catch (err) {
      setReceivedError(err instanceof Error ? err.message : 'Unable to save received gift.');
    } finally {
      setSavingReceived(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteGift(deleteTarget.id);
      showToast(`Deleted "${deleteTarget.title}".`, 'info');
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not delete gift.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const materializePreparedGift = async (
    tpl: PreparedGiftTemplate,
  ): Promise<GiftItem | null> => {
    const existing = preparedCreatedIds[tpl.id];
    if (existing && gifts.some((g) => g.id === existing.id)) {
      return existing;
    }
    setPreparingId(tpl.id);
    try {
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
          season: getDefaultSeason(),
          year: getDefaultYear(),
        },
        status: 'wrapped',
      });
      setPreparedCreatedIds((prev) => ({ ...prev, [tpl.id]: res.gift }));
      setGifts((prev) => (prev.some((g) => g.id === res.gift.id) ? prev : [res.gift, ...prev]));
      return res.gift;
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to prepare this gift right now.',
        'error',
      );
      return null;
    } finally {
      setPreparingId(null);
    }
  };

  const handleSendPrepared = async (tpl: PreparedGiftTemplate) => {
    playCozyChime('prepared');
    const created = await materializePreparedGift(tpl);
    if (created) {
      setSendTarget(created);
    }
  };

  const handleCustomizePrepared = async (tpl: PreparedGiftTemplate) => {
    playCozyChime('select');
    const created = await materializePreparedGift(tpl);
    if (created) {
      navigate(`/studio?giftId=${created.id}`);
    }
  };

  const showPreparedSection = activeTab === 'all' || activeTab === 'prepared';
  const showCraftedSection = activeTab === 'all' || activeTab === 'crafted';
  const showReceivedSection = activeTab === 'all' || activeTab === 'received';

  return (
    <div className="space-y-7">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl md:text-4xl font-semibold tracking-tight">
            Wrapped Gifts
          </h1>
          <p className="mt-1.5 text-sm md:text-base" style={{ color: 'var(--text-secondary)' }}>
            Revisit every miniature diorama you crafted and keep a cozy shelf of gifts you have received.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={openReceivedModal}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg border whitespace-nowrap shrink-0 cursor-pointer transition-opacity hover:opacity-90"
            style={{
              borderColor: 'var(--border-strong)',
              backgroundColor: 'var(--bg-elevated)',
              color: 'var(--text-primary)',
            }}
          >
            <Inbox className="h-4 w-4" style={{ color: 'var(--accent)' }} />
            <span>Log Received Gift</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/studio')}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-opacity hover:opacity-90"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-contrast)',
            }}
          >
            <Plus className="h-4 w-4" />
            <span>New 3D Gift</span>
          </button>
        </div>
      </div>

      {/* View Tabs + Season & Year Filter Menu */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div
          className="inline-flex items-center gap-1 p-1 rounded-xl self-start"
          style={{ backgroundColor: 'var(--bg-mantle)' }}
        >
          {(
            [
              { id: 'all', label: `All (${gifts.length})` },
              { id: 'prepared', label: `Prepared (${PREPARED_GIFTS.length})` },
              { id: 'crafted', label: `Crafted (${totalCrafted})` },
              { id: 'received', label: `Received (${totalReceived})` },
            ] as Array<{ id: SectionTab; label: string }>
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className="px-3.5 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap cursor-pointer transition-colors"
                style={{
                  backgroundColor: active ? 'var(--bg-elevated)' : 'transparent',
                  color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Season & Year Menu */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setPeriodMenuOpen((prev) => !prev)}
              aria-expanded={periodMenuOpen}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-xl border whitespace-nowrap cursor-pointer transition-opacity hover:opacity-90"
              style={{
                backgroundColor:
                  seasonFilter !== 'all' || yearFilter !== 'all'
                    ? 'var(--bg-surface)'
                    : 'var(--bg-mantle)',
                borderColor:
                  seasonFilter !== 'all' || yearFilter !== 'all'
                    ? 'var(--accent)'
                    : 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            >
              <Calendar className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
              <span>{activePeriodLabel}</span>
              <ChevronDown className="h-3.5 w-3.5 opacity-70" />
            </button>

            {periodMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-20"
                  onClick={() => setPeriodMenuOpen(false)}
                  aria-hidden="true"
                />
                <div
                  className="absolute left-0 md:left-auto md:right-0 top-11 z-30 w-72 rounded-2xl border p-4 shadow-xl space-y-4"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-strong)',
                  }}
                >
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
                      Filter by Season & Year
                    </p>
                    {(seasonFilter !== 'all' || yearFilter !== 'all') && (
                      <button
                        type="button"
                        onClick={() => {
                          setSeasonFilter('all');
                          setYearFilter('all');
                        }}
                        className="text-xs font-medium cursor-pointer hover:underline"
                        style={{ color: 'var(--accent)' }}
                      >
                        Reset
                      </button>
                    )}
                  </div>

                  {/* Individual Season & Year selectors */}
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label
                        htmlFor="filter-season"
                        className="block text-[11px] font-medium mb-1"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        Season
                      </label>
                      <select
                        id="filter-season"
                        value={seasonFilter}
                        onChange={(e) => setSeasonFilter(e.target.value)}
                        className="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none"
                        style={{
                          backgroundColor: 'var(--bg-mantle)',
                          borderColor: 'var(--border-hairline)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        <option value="all">All Seasons</option>
                        {GIFT_SEASON_OPTIONS.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="filter-year"
                        className="block text-[11px] font-medium mb-1"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        Year
                      </label>
                      <select
                        id="filter-year"
                        value={yearFilter}
                        onChange={(e) => setYearFilter(e.target.value)}
                        className="w-full rounded-lg border px-2.5 py-1.5 text-xs font-mono-tabular outline-none"
                        style={{
                          backgroundColor: 'var(--bg-mantle)',
                          borderColor: 'var(--border-hairline)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        <option value="all">All Years</option>
                        {availableYears.map((y) => (
                          <option key={y} value={String(y)}>
                            {y}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Quick "Season Year" picks */}
                  <div className="border-t pt-3" style={{ borderColor: 'var(--border-hairline)' }}>
                    <p className="text-[11px] font-medium mb-2" style={{ color: 'var(--text-secondary)' }}>
                      Quick periods
                    </p>
                    <div className="max-h-48 overflow-y-auto space-y-1">
                      <button
                        type="button"
                        onClick={() => {
                          setSeasonFilter('all');
                          setYearFilter('all');
                          setPeriodMenuOpen(false);
                        }}
                        className="w-full flex items-center justify-between px-2.5 py-1.5 text-xs rounded-lg cursor-pointer transition-colors"
                        style={{
                          backgroundColor:
                            seasonFilter === 'all' && yearFilter === 'all'
                              ? 'var(--bg-surface)'
                              : 'transparent',
                          fontWeight: seasonFilter === 'all' && yearFilter === 'all' ? 600 : 400,
                        }}
                      >
                        <span>All Seasons & Years</span>
                        <span className="font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
                          {gifts.length}
                        </span>
                      </button>
                      {periodPresets.map((preset) => {
                        const active =
                          seasonFilter === preset.season && yearFilter === String(preset.year);
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => {
                              setSeasonFilter(preset.season);
                              setYearFilter(String(preset.year));
                              setPeriodMenuOpen(false);
                            }}
                            className="w-full flex items-center justify-between px-2.5 py-1.5 text-xs rounded-lg cursor-pointer transition-colors"
                            style={{
                              backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                              color: active ? 'var(--accent)' : 'var(--text-primary)',
                              fontWeight: active ? 600 : 400,
                            }}
                          >
                            <span>{preset.label}</span>
                            <span className="font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
                              {preset.count}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Person filter */}
          <select
            aria-label="Filter by person"
            value={recipientFilter}
            onChange={(e) => setRecipientFilter(e.target.value)}
            className="rounded-xl border px-3 py-2 text-xs font-medium outline-none cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-mantle)',
              borderColor:
                recipientFilter !== 'all' ? 'var(--accent)' : 'var(--border-hairline)',
              color: 'var(--text-primary)',
            }}
          >
            <option value="all">All People</option>
            <option value="unassigned">Personal Keepsakes</option>
            {connections.map((c) => (
              <option key={c.id} value={String(c.id)}>
                {c.name}
              </option>
            ))}
          </select>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={clearFilters}
              className="px-2.5 py-2 text-xs font-medium rounded-xl cursor-pointer hover:underline"
              style={{ color: 'var(--accent)' }}
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {error && (
        <div
          className="rounded-xl border p-4 text-sm"
          style={{ borderColor: 'var(--danger)', backgroundColor: 'var(--bg-mantle)' }}
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-72 rounded-2xl border animate-pulse"
              style={{
                backgroundColor: 'var(--bg-mantle)',
                borderColor: 'var(--border-hairline)',
              }}
            />
          ))}
        </div>
      ) : (
        <div className="space-y-10">
          {/* Prepared Gifts — Ready to Send Section */}
          {showPreparedSection && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2.5">
                    <Sparkles className="h-5 w-5" style={{ color: 'var(--accent)' }} />
                    <h2 className="font-display text-2xl font-semibold">
                      Prepared Gifts
                    </h2>
                    <span
                      className="font-mono-tabular text-xs font-semibold px-2 py-0.5 rounded-md"
                      style={{
                        backgroundColor: 'var(--bg-mantle)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      {PREPARED_GIFTS.length}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs md:text-sm" style={{ color: 'var(--text-muted)' }}>
                    Ready-made 3D gifts — click any card to hear a chime, send it directly, or customize it in the studio.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {PREPARED_GIFTS.map((tpl) => {
                  const busy = preparingId === tpl.id;
                  return (
                    <div
                      key={tpl.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => playCozyChime('select')}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          playCozyChime('select');
                        }
                      }}
                      className="group rounded-2xl border overflow-hidden flex flex-col justify-between transition-all hover:border-[var(--accent)] hover:-translate-y-0.5 cursor-pointer"
                      style={{
                        backgroundColor: 'var(--bg-mantle)',
                        borderColor: 'var(--border-hairline)',
                      }}
                    >
                      <div>
                        <div
                          className="relative p-4 flex items-center justify-center border-b"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-hairline)',
                          }}
                        >
                          <span
                            className="absolute top-3 left-3 text-[11px] font-semibold px-2.5 py-1 rounded-md border"
                            style={{
                              backgroundColor: 'var(--bg-elevated)',
                              borderColor: 'var(--border-hairline)',
                              color: 'var(--text-secondary)',
                            }}
                          >
                            {tpl.occasionLabel}
                          </span>
                          <span
                            className="absolute top-3 right-3 text-[11px] font-semibold px-2 py-0.5 rounded-md font-mono-tabular"
                            style={{
                              backgroundColor: 'var(--bg-elevated)',
                              color: 'var(--text-muted)',
                            }}
                          >
                            {tpl.sceneJson.length} items
                          </span>
                          <GiftBoxIllustration
                            wrappingColor={tpl.wrappingColor}
                            ribbonColor={tpl.ribbonColor}
                          />
                        </div>
                        <div className="p-5">
                          <h3 className="font-display text-xl font-semibold truncate">
                            {tpl.title}
                          </h3>
                          <p
                            className="mt-1 text-xs leading-relaxed"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            {tpl.tagline}
                          </p>
                          <p
                            className="mt-2 text-sm line-clamp-2 leading-relaxed"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            “{tpl.message}”
                          </p>
                        </div>
                      </div>

                      <div
                        className="px-5 py-3.5 border-t flex items-center justify-between gap-2"
                        style={{ borderColor: 'var(--border-hairline)' }}
                      >
                        <button
                          type="button"
                          disabled={busy}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleSendPrepared(tpl);
                          }}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap disabled:opacity-60 transition-opacity hover:opacity-90"
                          style={{
                            backgroundColor: 'var(--accent)',
                            color: 'var(--accent-contrast)',
                          }}
                        >
                          <Send className="h-3.5 w-3.5" />
                          <span>{busy ? 'Preparing...' : 'Send Directly'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleCustomizePrepared(tpl);
                          }}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer whitespace-nowrap disabled:opacity-60 transition-colors hover:opacity-90"
                          style={{
                            borderColor: 'var(--border-strong)',
                            backgroundColor: 'var(--bg-elevated)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>Customize</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Gifts I've Received Section */}
          {showReceivedSection && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Inbox className="h-5 w-5" style={{ color: 'var(--accent)' }} />
                  <h2 className="font-display text-2xl font-semibold">
                    Gifts I&apos;ve Received
                  </h2>
                  <span
                    className="font-mono-tabular text-xs font-semibold px-2 py-0.5 rounded-md"
                    style={{
                      backgroundColor: 'var(--bg-mantle)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    {receivedGifts.length}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={openReceivedModal}
                  className="text-xs font-semibold cursor-pointer hover:underline"
                  style={{ color: 'var(--accent)' }}
                >
                  + Add received gift
                </button>
              </div>

              {receivedGifts.length === 0 ? (
                <div
                  className="rounded-2xl border p-8 text-center"
                  style={{
                    backgroundColor: 'var(--bg-mantle)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <p className="font-display text-lg font-semibold">
                    {hasActiveFilter
                      ? `No received gifts match ${activePeriodLabel}.`
                      : 'No received gifts recorded yet.'}
                  </p>
                  <p
                    className="mt-1.5 text-sm max-w-md mx-auto"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {hasActiveFilter
                      ? 'Try switching the season or year filter, or log a gift you received during this period.'
                      : 'Keep track of thoughtful presents friends and family have given you, organized by season and year.'}
                  </p>
                  <button
                    type="button"
                    onClick={openReceivedModal}
                    className="mt-4 inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg border cursor-pointer"
                    style={{
                      borderColor: 'var(--border-strong)',
                      backgroundColor: 'var(--bg-elevated)',
                    }}
                  >
                    <Inbox className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                    <span>Log a Received Gift</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {receivedGifts.map((gift) => (
                    <GiftCard
                      key={gift.id}
                      gift={gift}
                      onOpen={() => navigate(`/studio?giftId=${gift.id}&mode=unwrap`)}
                      onDelete={() => setDeleteTarget(gift)}
                    />
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Custom gifts (files): sent by me and sent to me */}
          <section className="space-y-4">
            <div className="flex items-center gap-2.5">
              <FileText className="h-5 w-5" style={{ color: 'var(--accent)' }} />
              <h2 className="font-display text-2xl font-semibold">Custom Gifts</h2>
              <span
                className="font-mono-tabular text-xs font-semibold px-2 py-0.5 rounded-md"
                style={{ backgroundColor: 'var(--bg-mantle)', color: 'var(--text-secondary)' }}
              >
                {receivedFiles.length + sentFiles.length}
              </span>
            </div>

            {receivedFiles.length + sentFiles.length === 0 ? (
              <div
                className="rounded-2xl border p-8 text-center"
                style={{ backgroundColor: 'var(--bg-mantle)', borderColor: 'var(--border-hairline)' }}
              >
                <p className="font-display text-lg font-semibold">No custom gifts yet.</p>
                <p className="mt-1.5 text-sm" style={{ color: 'var(--text-secondary)' }}>
                  Photos, PDFs and keepsake files you send from Connections (or receive) will appear here.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {receivedFiles.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
                      Sent to you
                    </h3>
                    <ul className="space-y-2">
                      {receivedFiles.map((f) => (
                        <li
                          key={`r-${f.id}`}
                          className="rounded-2xl border px-5 py-3.5 flex items-center justify-between gap-3"
                          style={{ backgroundColor: 'var(--bg-mantle)', borderColor: 'var(--border-hairline)' }}
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold truncate">{f.fileName}</p>
                            <p className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                              From {f.senderName} · {(f.fileSize / 1024).toFixed(f.fileSize > 1048576 ? 0 : 1)} KB
                              {f.note ? ` · “${f.note}”` : ''}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              void api
                                .downloadFile(f.id, f.fileName)
                                .catch((err) => showToast(err instanceof Error ? err.message : 'Download failed.', 'error'))
                            }
                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }}
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span>Download</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {sentFiles.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
                      Sent by you
                    </h3>
                    <ul className="space-y-2">
                      {sentFiles.map((f) => (
                        <li
                          key={`s-${f.id}`}
                          className="rounded-2xl border px-5 py-3.5 flex items-center justify-between gap-3"
                          style={{ backgroundColor: 'var(--bg-mantle)', borderColor: 'var(--border-hairline)' }}
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-semibold truncate">{f.fileName}</p>
                            <p className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                              To {f.recipientName ?? 'a friend'} · {(f.fileSize / 1024).toFixed(f.fileSize > 1048576 ? 0 : 1)} KB ·{' '}
                              {f.downloadedAt
                                ? 'Downloaded'
                                : f.delivered
                                  ? 'Delivered'
                                  : f.recipientEmail
                                    ? `Waiting for ${f.recipientEmail} to sign in`
                                    : 'No email saved, add one to deliver'}
                              {f.note ? ` · “${f.note}”` : ''}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              void api
                                .downloadFile(f.id, f.fileName)
                                .catch((err) => showToast(err instanceof Error ? err.message : 'Download failed.', 'error'))
                            }
                            className="p-2 rounded-lg opacity-70 hover:opacity-100 cursor-pointer"
                            title="Download your copy"
                            aria-label={`Download ${f.fileName}`}
                          >
                            <Download className="h-4 w-4" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Gifts Crafted by Me Section */}
          {showCraftedSection && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Gift className="h-5 w-5" style={{ color: 'var(--accent)' }} />
                  <h2 className="font-display text-2xl font-semibold">
                    Gifts You Crafted
                  </h2>
                  <span
                    className="font-mono-tabular text-xs font-semibold px-2 py-0.5 rounded-md"
                    style={{
                      backgroundColor: 'var(--bg-mantle)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    {craftedGifts.length}
                  </span>
                </div>
              </div>

              {craftedGifts.length === 0 ? (
                <div
                  className="rounded-2xl border p-10 text-center"
                  style={{
                    backgroundColor: 'var(--bg-mantle)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <p className="font-display text-xl font-semibold">
                    {hasActiveFilter
                      ? `No crafted gifts match ${activePeriodLabel}.`
                      : 'No wrapped presents yet.'}
                  </p>
                  <p
                    className="mt-2 text-sm max-w-md mx-auto"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {hasActiveFilter
                      ? 'Clear your filters to see all gifts, or craft a new keepsake for this season.'
                      : 'Arrange trees, cozy chairs, a campfire, and books on the 3D diorama surface, then wrap it in a custom gift box.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate('/studio')}
                    className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg cursor-pointer"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-contrast)',
                    }}
                  >
                    <Plus className="h-4 w-4" />
                    <span>Open Gift Studio</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                  {craftedGifts.map((gift) => (
                    <GiftCard
                      key={gift.id}
                      gift={gift}
                      onOpen={() => {
                        playCozyChime('select');
                        navigate(`/studio?giftId=${gift.id}&mode=unwrap`);
                      }}
                      onEdit={() => {
                        playCozyChime('select');
                        navigate(`/studio?giftId=${gift.id}`);
                      }}
                      onSend={() => {
                        playCozyChime('prepared');
                        setSendTarget(gift);
                      }}
                      onDelete={() => setDeleteTarget(gift)}
                    />
                  ))}
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {sendTarget && (
        <SendGiftModal
          gift={sendTarget}
          connections={connections}
          onClose={() => setSendTarget(null)}
          onSent={(msg) => {
            setSendTarget(null);
            showToast(msg);
          }}
        />
      )}

      {/* Log Received Gift Modal */}
      {receivedModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(20, 18, 16, 0.68)' }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="received-gift-title"
        >
          <form
            onSubmit={handleSaveReceivedGift}
            className="w-full max-w-lg rounded-2xl border p-6 shadow-2xl max-h-[90vh] overflow-y-auto space-y-5"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-primary)',
            }}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="received-gift-title" className="font-display text-2xl font-semibold">
                  Log a Received Gift
                </h2>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  Save a keepsake you received from a friend, family member, or loved one.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReceivedModalOpen(false)}
                className="p-1.5 rounded-lg opacity-65 hover:opacity-100 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Gift title
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={receivedForm.title}
                onChange={(e) => setReceivedForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="Cozy Knit Scarf, Holiday Tea Tin..."
                className="w-full rounded-xl border px-3.5 py-2 text-sm outline-none"
                style={{
                  backgroundColor: 'var(--bg-mantle)',
                  borderColor: 'var(--border-hairline)',
                }}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                  From (in your circle)
                </label>
                <select
                  value={receivedForm.connectionId}
                  onChange={(e) =>
                    setReceivedForm((f) => ({
                      ...f,
                      connectionId: e.target.value,
                      customSender: e.target.value ? '' : f.customSender,
                    }))
                  }
                  className="w-full rounded-xl border px-3.5 py-2 text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--bg-mantle)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <option value="">Someone else...</option>
                  {connections.map((c) => (
                    <option key={c.id} value={String(c.id)}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                  Or sender name
                </label>
                <input
                  type="text"
                  maxLength={60}
                  disabled={Boolean(receivedForm.connectionId)}
                  value={receivedForm.customSender}
                  onChange={(e) => setReceivedForm((f) => ({ ...f, customSender: e.target.value }))}
                  placeholder="Grandma, Secret Santa..."
                  className="w-full rounded-xl border px-3.5 py-2 text-sm outline-none disabled:opacity-50"
                  style={{
                    backgroundColor: 'var(--bg-mantle)',
                    borderColor: 'var(--border-hairline)',
                  }}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                  Season
                </label>
                <select
                  value={receivedForm.season}
                  onChange={(e) =>
                    setReceivedForm((f) => ({ ...f, season: e.target.value as GiftSeason }))
                  }
                  className="w-full rounded-xl border px-3.5 py-2 text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--bg-mantle)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  {GIFT_SEASON_OPTIONS.map((season) => (
                    <option key={season} value={season}>
                      {season}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                  Year
                </label>
                <input
                  type="number"
                  min={2000}
                  max={2100}
                  value={receivedForm.year}
                  onChange={(e) =>
                    setReceivedForm((f) => ({
                      ...f,
                      year: Math.min(2100, Math.max(2000, Number(e.target.value) || getDefaultYear())),
                    }))
                  }
                  className="w-full rounded-xl border px-3.5 py-2 text-sm font-mono-tabular outline-none"
                  style={{
                    backgroundColor: 'var(--bg-mantle)',
                    borderColor: 'var(--border-hairline)',
                  }}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <ColorSwatchPicker
                label="Wrapping color"
                swatches={MACCHIATO_SWATCHES}
                value={receivedForm.wrappingColor}
                onChange={(hex) => setReceivedForm((f) => ({ ...f, wrappingColor: hex }))}
              />
              <ColorSwatchPicker
                label="Ribbon color"
                swatches={MACCHIATO_SWATCHES}
                value={receivedForm.ribbonColor}
                onChange={(hex) => setReceivedForm((f) => ({ ...f, ribbonColor: hex }))}
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Note or memory (optional)
              </label>
              <textarea
                rows={2}
                maxLength={500}
                value={receivedForm.message}
                onChange={(e) => setReceivedForm((f) => ({ ...f, message: e.target.value }))}
                placeholder="What made this gift special..."
                className="w-full rounded-xl border px-3.5 py-2 text-sm outline-none resize-none"
                style={{
                  backgroundColor: 'var(--bg-mantle)',
                  borderColor: 'var(--border-hairline)',
                }}
              />
            </div>

            {receivedError && (
              <p className="text-xs" style={{ color: 'var(--danger)' }}>
                {receivedError}
              </p>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setReceivedModalOpen(false)}
                className="px-4 py-2 text-sm font-medium rounded-lg border cursor-pointer"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingReceived}
                className="px-5 py-2 text-sm font-medium rounded-lg disabled:opacity-50 cursor-pointer"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-contrast)',
                }}
              >
                {savingReceived ? 'Saving...' : 'Save Received Gift'}
              </button>
            </div>
          </form>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete "${deleteTarget?.title ?? 'gift'}"?`}
        description="This permanently removes the wrapped gift from your gallery."
        confirmLabel="Delete"
        danger
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
