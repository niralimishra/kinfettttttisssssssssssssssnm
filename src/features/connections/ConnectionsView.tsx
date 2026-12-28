import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Gift, Heart, Paperclip, Plus, Search, Trash2, Edit3, Users, X } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import {
  RELATIONSHIP_OPTIONS,
  type ActivityType,
  type CheckinItem,
  type ConnectionItem,
} from '../../shared/models';
import { MACCHIATO_SWATCHES } from '../../shared/palette';
import {
  AvatarAnimalPicker,
  AvatarCircle,
  encodeAvatarValue,
  parseAvatarValue,
} from '../../components/AvatarCircle';
import { ColorSwatchPicker } from '../../components/ColorSwatchPicker';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ScrollBarControl } from '../../components/ScrollBarControl';
import { CheckinModal } from './CheckinModal';
import { GoogleContactsModal } from './GoogleContactsModal';

interface FormState {
  name: string;
  username: string;
  relationship: string;
  avatarColor: string;
  specialDate: string;
  specialLabel: string;
  checkinCadenceDays: number;
  notes: string;
  email: string;
  phone: string;
}

const DEFAULT_FORM: FormState = {
  name: '',
  username: '',
  relationship: 'Friend',
  avatarColor: 'peach',
  specialDate: '',
  specialLabel: 'Birthday',
  checkinCadenceDays: 7,
  notes: '',
  email: '',
  phone: '',
};

function formatRelative(iso: string | null): string {
  if (!iso) return 'Not checked in yet';
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / (1000 * 60 * 60 * 24));
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  return `${days} days ago`;
}

export function ConnectionsView() {
  const navigate = useNavigate();
  const { setProfile } = useAuth();
  const { showToast } = useToast();

  const [connections, setConnections] = useState<ConnectionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [relationshipFilter, setRelationshipFilter] = useState<string>('All');
  const filterScrollRef = useRef<HTMLDivElement | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ConnectionItem | null>(null);
  const [form, setForm] = useState<FormState>(DEFAULT_FORM);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [selected, setSelected] = useState<ConnectionItem | null>(null);
  const [history, setHistory] = useState<CheckinItem[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const [checkinTarget, setCheckinTarget] = useState<ConnectionItem | null>(null);
  const [checkinActivity, setCheckinActivity] = useState<ActivityType>('message');
  const [deleteTarget, setDeleteTarget] = useState<ConnectionItem | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [contactsModalOpen, setContactsModalOpen] = useState(false);

  const openCheckin = (conn: ConnectionItem, activity: ActivityType = 'message') => {
    setCheckinActivity(activity);
    setCheckinTarget(conn);
  };

  const loadConnections = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getConnections();
      setConnections(res.connections);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load connections.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadConnections();
  }, [loadConnections]);

  const openHistory = async (conn: ConnectionItem) => {
    setSelected(conn);
    setHistoryLoading(true);
    try {
      const res = await api.getConnectionHistory(conn.id);
      setHistory(res.checkins);
    } catch {
      setHistory([]);
    } finally {
      setHistoryLoading(false);
    }
  };

  const openCreateModal = () => {
    setEditing(null);
    setForm(DEFAULT_FORM);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (conn: ConnectionItem) => {
    setEditing(conn);
    setForm({
      name: conn.name,
      username: conn.connectedUsername ?? '',
      relationship: conn.relationship,
      avatarColor: conn.avatarColor,
      specialDate: conn.specialDate ?? '',
      specialLabel: conn.specialLabel ?? 'Birthday',
      checkinCadenceDays: conn.checkinCadenceDays,
      notes: conn.notes,
      // People imported from Google Contacts before email fields existed have it in their notes.
      email: conn.email ?? conn.notes.match(/^Email:\s*(\S+)/m)?.[1] ?? '',
      phone: conn.phone ?? conn.notes.match(/^Phone:\s*(.+)$/m)?.[1]?.trim() ?? '',
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() && !form.username.trim()) {
      setFormError('Enter a name or a username.');
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      if (editing) {
        const res = await api.updateConnection(editing.id, {
          ...form,
          name: form.name.trim() || undefined,
          username: form.username.trim() || null,
          specialDate: form.specialDate.trim() || null,
          specialLabel: form.specialDate.trim() ? form.specialLabel.trim() || 'Special day' : null,
          email: form.email.trim() || null,
          phone: form.phone.trim() || null,
        });
        showToast(`Updated ${res.connection.name}.`);
        if (selected?.id === editing.id) {
          setSelected({ ...selected, ...res.connection });
        }
      } else {
        const res = await api.createConnection({
          ...form,
          name: form.name.trim() || undefined,
          username: form.username.trim() || null,
          specialDate: form.specialDate.trim() || null,
          specialLabel: form.specialDate.trim() ? form.specialLabel.trim() || 'Special day' : null,
          email: form.email.trim() || null,
          phone: form.phone.trim() || null,
        });
        showToast(`Added ${res.connection.name} to your circle.`);
      }
      setModalOpen(false);
      await loadConnections();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save person.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.deleteConnection(deleteTarget.id);
      showToast(`Removed ${deleteTarget.name} from your circle.`, 'info');
      if (selected?.id === deleteTarget.id) setSelected(null);
      setDeleteTarget(null);
      await loadConnections();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not remove person.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    // Favourites first; Array.sort is stable so the existing order is kept within each group.
    const ordered = [...connections].sort((a, b) => Number(Boolean(b.isFavorite)) - Number(Boolean(a.isFavorite)));
    return ordered.filter((c) => {
      const matchesRel =
        relationshipFilter === 'All' || c.relationship === relationshipFilter;
      const matchesSearch =
        !q ||
        c.name.toLowerCase().includes(q) ||
        c.relationship.toLowerCase().includes(q) ||
        c.notes.toLowerCase().includes(q);
      return matchesRel && matchesSearch;
    });
  }, [connections, search, relationshipFilter]);

  const toggleFavorite = async (conn: ConnectionItem) => {
    const next = !conn.isFavorite;
    const apply = (value: boolean) =>
      setConnections((list) => list.map((c) => (c.id === conn.id ? { ...c, isFavorite: value } : c)));
    apply(next); // optimistic
    try {
      await api.setFavorite(conn.id, next);
    } catch (err) {
      apply(!next);
      showToast(err instanceof Error ? err.message : 'Could not update favourite.', 'error');
    }
  };

  const filterOptions = ['All', ...RELATIONSHIP_OPTIONS];

  return (
    <div className="space-y-7">
      {/* Page Heading */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl md:text-4xl font-semibold tracking-tight">
            Your Circle
          </h1>
          <p className="mt-1.5 text-sm md:text-base" style={{ color: 'var(--text-secondary)' }}>
            Keep close friends, family, and loved ones near — with gentle reminders tailored to your rhythm.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setContactsModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border transition-colors hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-mantle)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            <Users className="h-4 w-4" style={{ color: 'var(--accent)' }} />
            <span>Import Google Contacts</span>
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg transition-opacity hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-contrast)',
            }}
          >
            <Plus className="h-4 w-4" />
            <span>Add Person</span>
          </button>
        </div>
      </div>

      {/* Search & Relationship Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="relative w-full md:max-w-xs">
          <Search
            className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            style={{ color: 'var(--text-muted)' }}
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or note..."
            className="w-full rounded-xl border pl-10 pr-4 py-2 text-sm outline-none"
            style={{
              backgroundColor: 'var(--bg-mantle)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-primary)',
            }}
          />
        </div>

        <div className="space-y-1 max-w-full min-w-0">
          <div
            ref={filterScrollRef}
            className="flex items-center gap-1 p-1 rounded-xl overflow-x-auto scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            style={{ backgroundColor: 'var(--bg-mantle)' }}
          >
            {filterOptions.map((rel) => {
              const active = relationshipFilter === rel;
              return (
                <button
                  key={rel}
                  type="button"
                  onClick={() => setRelationshipFilter(rel)}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--bg-elevated)' : 'transparent',
                    color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                  }}
                >
                  {rel}
                </button>
              );
            })}
          </div>
          <ScrollBarControl
            targetRef={filterScrollRef}
            orientation="horizontal"
            label="relationship filters"
            compact
            step={160}
            refreshKey={filterOptions.length}
          />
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

      {/* Connections List */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="h-44 rounded-2xl border animate-pulse"
              style={{
                backgroundColor: 'var(--bg-mantle)',
                borderColor: 'var(--border-hairline)',
              }}
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div
          className="rounded-2xl border p-12 text-center"
          style={{
            backgroundColor: 'var(--bg-mantle)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <p className="font-display text-xl font-semibold">
            {connections.length === 0
              ? 'Your circle starts with one person.'
              : 'No matches for that filter.'}
          </p>
          <p
            className="mt-2 text-sm max-w-md mx-auto"
            style={{ color: 'var(--text-secondary)' }}
          >
            {connections.length === 0
              ? 'Add a close friend, sibling, parent, or partner so you can track thoughtful check-ins and craft 3D gifts for them.'
              : 'Try clearing your search or switching back to All relationships.'}
          </p>
          {connections.length === 0 && (
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg cursor-pointer"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-contrast)',
                }}
              >
                <Plus className="h-4 w-4" />
                <span>Add First Person</span>
              </button>
              <button
                type="button"
                onClick={() => setContactsModalOpen(true)}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium rounded-lg border cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              >
                <Users className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                <span>Import Google Contacts</span>
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((conn) => (
            <div
              key={conn.id}
              className="rounded-2xl border p-5 flex flex-col justify-between transition-colors"
              style={{
                backgroundColor: 'var(--bg-mantle)',
                borderColor: 'var(--border-hairline)',
              }}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => openHistory(conn)}
                    className="flex items-center gap-3 text-left group cursor-pointer min-w-0"
                  >
                    <AvatarCircle name={conn.name} colorKey={conn.avatarColor} />
                    <div className="min-w-0">
                      <h3 className="font-display text-lg font-semibold truncate group-hover:underline">
                        {conn.name}
                      </h3>
                      <p className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                        {conn.relationship}
                        <span aria-hidden="true"> · </span>
                        Every <span className="font-mono-tabular">{conn.checkinCadenceDays}</span>d
                      </p>
                    </div>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => void toggleFavorite(conn)}
                      className="p-1.5 rounded-lg cursor-pointer transition-opacity"
                      style={{ color: conn.isFavorite ? 'var(--danger)' : undefined, opacity: conn.isFavorite ? 1 : 0.65 }}
                      aria-label={conn.isFavorite ? `Remove ${conn.name} from favourites` : `Add ${conn.name} to favourites`}
                      aria-pressed={Boolean(conn.isFavorite)}
                      title={conn.isFavorite ? 'Favourite' : 'Add to favourites'}
                    >
                      <Heart className="h-4 w-4" fill={conn.isFavorite ? 'currentColor' : 'none'} />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(conn)}
                      className="p-1.5 rounded-lg opacity-65 hover:opacity-100 cursor-pointer"
                      aria-label={`Edit ${conn.name}`}
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(conn)}
                      className="p-1.5 rounded-lg opacity-65 hover:opacity-100 cursor-pointer"
                      style={{ color: 'var(--danger)' }}
                      aria-label={`Remove ${conn.name}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {conn.notes && (
                  <p
                    className="mt-3 text-sm line-clamp-2 leading-relaxed"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {conn.notes}
                  </p>
                )}

                <p className="mt-3 text-xs" style={{ color: 'var(--text-muted)' }}>
                  Last check-in: {formatRelative(conn.lastCheckinAt)}
                  {conn.specialDate && (
                    <>
                      <span aria-hidden="true"> · </span>
                      {conn.specialLabel || 'Special day'}:{' '}
                      <span className="font-mono-tabular">{conn.specialDate}</span>
                    </>
                  )}
                </p>
              </div>

              <div
                className="mt-5 pt-4 border-t flex flex-wrap items-center justify-between gap-2"
                style={{ borderColor: 'var(--border-hairline)' }}
              >
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openCheckin(conn, 'message')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
                    style={{
                      borderColor: 'var(--border-strong)',
                      backgroundColor: 'var(--bg-elevated)',
                    }}
                  >
                    <Heart className="h-3.5 w-3.5" style={{ color: 'var(--warm)' }} />
                    <span>Check In</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => openCheckin(conn, 'file')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
                    style={{
                      borderColor: 'var(--border-strong)',
                      backgroundColor: 'var(--bg-elevated)',
                    }}
                    title="Send a custom gift for +35 warmth points"
                  >
                    <Paperclip className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                    <span>Send Custom Gift</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => navigate(`/studio?recipient=${conn.id}`)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-opacity hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <Gift className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                  <span>Craft Gift</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Connection Detail & History Drawer */}
      {selected && (
        <div
          className="fixed inset-0 z-40 flex justify-end"
          style={{ backgroundColor: 'rgba(20, 18, 16, 0.58)' }}
          role="dialog"
          aria-modal="true"
        >
          <div className="flex-1" onClick={() => setSelected(null)} aria-hidden="true" />
          <aside
            className="w-full max-w-md h-full overflow-y-auto border-l p-6 shadow-2xl flex flex-col gap-6"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <AvatarCircle name={selected.name} colorKey={selected.avatarColor} size="lg" />
                <div>
                  <h2 className="font-display text-2xl font-semibold">{selected.name}</h2>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    {selected.relationship}
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono-tabular">{selected.checkinCount ?? 0}</span> check-ins
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono-tabular">{selected.giftCount ?? 0}</span> gifts
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="p-1.5 rounded-lg opacity-65 hover:opacity-100 cursor-pointer"
                aria-label="Close details"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {selected.notes && (
              <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                {selected.notes}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => openCheckin(selected, 'message')}
                className="flex-1 py-2.5 px-3 text-sm font-medium rounded-lg cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-contrast)',
                }}
              >
                Log Check-In
              </button>
              <button
                type="button"
                onClick={() => openCheckin(selected, 'file')}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-3 text-sm font-medium rounded-lg border cursor-pointer whitespace-nowrap"
                style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
              >
                <Paperclip className="h-4 w-4" />
                <span>Send Custom Gift</span>
              </button>
              <button
                type="button"
                onClick={() => navigate(`/studio?recipient=${selected.id}`)}
                className="w-full py-2.5 px-4 text-sm font-medium rounded-lg border cursor-pointer"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                Craft 3D Gift
              </button>
            </div>

            <div className="border-t pt-5" style={{ borderColor: 'var(--border-hairline)' }}>
              <h3 className="font-display text-lg font-semibold mb-3">
                Recent Check-Ins
              </h3>
              {historyLoading ? (
                <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                  Loading moments...
                </p>
              ) : history.length === 0 ? (
                <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
                  No check-ins logged yet with {selected.name}.
                </p>
              ) : (
                <ul className="space-y-3">
                  {history.map((item) => (
                    <li
                      key={item.id}
                      className="rounded-xl border p-3.5 text-sm"
                      style={{
                        backgroundColor: 'var(--bg-mantle)',
                        borderColor: 'var(--border-hairline)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                        <span className="capitalize font-medium" style={{ color: 'var(--text-primary)' }}>
                          {item.activityType === 'file' ? 'Custom file' : item.activityType}
                        </span>
                        <span className="font-mono-tabular">
                          {item.checkinDate}
                          {item.pointsAwarded > 0 ? ` · +${item.pointsAwarded} pts` : ''}
                        </span>
                      </div>
                      {item.note && (
                        <p className="mt-1.5 text-sm" style={{ color: 'var(--text-secondary)' }}>
                          {item.note}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Add / Edit Connection Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(20, 18, 16, 0.68)' }}
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveForm}
            className="w-full max-w-lg rounded-2xl border p-6 shadow-2xl max-h-[90vh] overflow-y-auto space-y-5"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-semibold">
                {editing ? 'Edit Person' : 'Add to Your Circle'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg opacity-65 hover:opacity-100 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                  Their username (optional, if they use the app)
                </label>
                <input
                  type="text"
                  value={form.username}
                  onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
                  placeholder="@their_username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  className="w-full rounded-xl border px-3.5 py-2 text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--bg-mantle)',
                    borderColor: 'var(--border-hairline)',
                  }}
                />
                <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                  Gifts and files you send them go straight to their account. Email and phone aren't needed.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                  Name {form.username.trim() ? '(optional, taken from their profile)' : ''}
                </label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="Maya, Mom, Aarav..."
                  className="w-full rounded-xl border px-3.5 py-2 text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--bg-mantle)',
                    borderColor: 'var(--border-hairline)',
                  }}
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                  Relationship
                </label>
                <select
                  value={form.relationship}
                  onChange={(e) => setForm((f) => ({ ...f, relationship: e.target.value }))}
                  className="w-full rounded-xl border px-3.5 py-2 text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--bg-mantle)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  {RELATIONSHIP_OPTIONS.map((rel) => (
                    <option key={rel} value={rel}>
                      {rel}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <AvatarAnimalPicker
              label="Choose Avatar"
              value={form.avatarColor}
              onChange={(encoded) => setForm((f) => ({ ...f, avatarColor: encoded }))}
            />

            <ColorSwatchPicker
              label="Avatar Accent"
              swatches={MACCHIATO_SWATCHES}
              useKeyAsValue
              value={parseAvatarValue(form.avatarColor).colorKey}
              onChange={(key) =>
                setForm((f) => ({
                  ...f,
                  avatarColor: encodeAvatarValue(key, parseAvatarValue(f.avatarColor).animalId),
                }))
              }
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                  Check-in rhythm (days)
                </label>
                <input
                  type="number"
                  min={1}
                  max={90}
                  value={form.checkinCadenceDays}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      checkinCadenceDays: Math.max(1, Number(e.target.value) || 7),
                    }))
                  }
                  className="w-full rounded-xl border px-3.5 py-2 text-sm font-mono-tabular outline-none"
                  style={{
                    backgroundColor: 'var(--bg-mantle)',
                    borderColor: 'var(--border-hairline)',
                  }}
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                  Special date (MM-DD)
                </label>
                <input
                  type="text"
                  value={form.specialDate}
                  onChange={(e) => setForm((f) => ({ ...f, specialDate: e.target.value }))}
                  placeholder="12-25"
                  className="w-full rounded-xl border px-3.5 py-2 text-sm font-mono-tabular outline-none"
                  style={{
                    backgroundColor: 'var(--bg-mantle)',
                    borderColor: 'var(--border-hairline)',
                  }}
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                  Occasion label
                </label>
                <input
                  type="text"
                  value={form.specialLabel}
                  onChange={(e) => setForm((f) => ({ ...f, specialLabel: e.target.value }))}
                  placeholder="Birthday"
                  className="w-full rounded-xl border px-3.5 py-2 text-sm outline-none"
                  style={{
                    backgroundColor: 'var(--bg-mantle)',
                    borderColor: 'var(--border-hairline)',
                  }}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Email (optional, lets you send them gifts)
              </label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                placeholder="friend@example.com"
                className="w-full rounded-xl border px-3.5 py-2 text-sm outline-none"
                style={{
                  backgroundColor: 'var(--bg-mantle)',
                  borderColor: 'var(--border-hairline)',
                }}
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Phone (optional)
              </label>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                placeholder="+91 98765 43210"
                className="w-full rounded-xl border px-3.5 py-2 text-sm outline-none"
                style={{
                  backgroundColor: 'var(--bg-mantle)',
                  borderColor: 'var(--border-hairline)',
                }}
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Little things to remember (optional)
              </label>
              <textarea
                rows={3}
                value={form.notes}
                onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder="Favorite tea, hobbies, upcoming exams, or gift ideas..."
                className="w-full rounded-xl border px-3.5 py-2 text-sm outline-none resize-none"
                style={{
                  backgroundColor: 'var(--bg-mantle)',
                  borderColor: 'var(--border-hairline)',
                }}
              />
            </div>

            {formError && (
              <p className="text-xs" style={{ color: 'var(--danger)' }}>
                {formError}
              </p>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 text-sm font-medium rounded-lg border cursor-pointer"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 text-sm font-medium rounded-lg disabled:opacity-50 cursor-pointer"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-contrast)',
                }}
              >
                {saving ? 'Saving...' : editing ? 'Save Changes' : 'Add Person'}
              </button>
            </div>
          </form>
        </div>
      )}

      <CheckinModal
        connection={checkinTarget}
        initialActivity={checkinActivity}
        onClose={() => setCheckinTarget(null)}
        onSaved={async ({ feedback, profile }) => {
          setProfile(profile);
          showToast(feedback);
          await loadConnections();
          if (selected && checkinTarget?.id === selected.id) {
            await openHistory(selected);
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Remove ${deleteTarget?.name ?? 'person'}?`}
        description="This removes them and their check-in history from your circle. Any gifts you crafted will stay safely in your gallery."
        confirmLabel="Remove"
        danger
        busy={deleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <GoogleContactsModal
        open={contactsModalOpen}
        existingConnections={connections}
        onClose={() => setContactsModalOpen(false)}
        onImported={async (count) => {
          showToast(`Imported ${count} contact${count === 1 ? '' : 's'} into your circle.`);
          await loadConnections();
        }}
      />
    </div>
  );
}
