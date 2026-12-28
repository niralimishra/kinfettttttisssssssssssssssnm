import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Cake,
  Check,
  LogOut,
  Mail,
  Phone,
  RefreshCw,
  Search,
  ShieldCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  clearGoogleContactsSession,
  connectAndFetchGoogleContacts,
  getCachedContactsEmail,
  hasActiveContactsSession,
  refreshGoogleContacts,
  type GoogleContactEntry,
} from '../../lib/googleContacts';
import { api } from '../../lib/api';
import { RELATIONSHIP_OPTIONS, type ConnectionItem } from '../../shared/models';
import { MACCHIATO_SWATCHES } from '../../shared/palette';

interface GoogleContactsModalProps {
  open: boolean;
  existingConnections: ConnectionItem[];
  onClose: () => void;
  onImported: (count: number) => Promise<void> | void;
}

function pickAvatarColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) % 10000;
  }
  return MACCHIATO_SWATCHES[hash % MACCHIATO_SWATCHES.length]?.key ?? 'peach';
}

function buildContactNotes(contact: GoogleContactEntry): string {
  const parts: string[] = [];
  if (contact.email) parts.push(`Email: ${contact.email}`);
  if (contact.phone) parts.push(`Phone: ${contact.phone}`);
  if (contact.organization) parts.push(`Org: ${contact.organization}`);
  return parts.join('\n');
}

function ContactAvatar({ contact }: { contact: GoogleContactEntry }) {
  const [imgFailed, setImgFailed] = useState(false);
  const initials = contact.name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || '?';

  if (contact.photoUrl && !imgFailed) {
    return (
      <img
        src={contact.photoUrl}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="h-10 w-10 rounded-full object-cover shrink-0 border"
        style={{ borderColor: 'var(--border-hairline)' }}
      />
    );
  }

  return (
    <div
      className="h-10 w-10 rounded-full shrink-0 flex items-center justify-center text-xs font-semibold border"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-hairline)',
        color: 'var(--text-primary)',
      }}
      aria-hidden="true"
    >
      {initials}
    </div>
  );
}

function GoogleLogoSvg() {
  return (
    <svg className="h-4.5 w-4.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

export function GoogleContactsModal({
  open,
  existingConnections,
  onClose,
  onImported,
}: GoogleContactsModalProps) {
  const [emailInput, setEmailInput] = useState('');
  const [connectedEmail, setConnectedEmail] = useState<string | null>(null);
  const [contacts, setContacts] = useState<GoogleContactEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [defaultRelationship, setDefaultRelationship] = useState<string>('Friend');
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<{ done: number; total: number } | null>(null);

  const existingNames = useMemo(
    () => new Set(existingConnections.map((c) => c.name.trim().toLowerCase())),
    [existingConnections],
  );

  const autoRefreshedRef = useRef(false);

  // If a valid in-memory session already exists when reopening the modal, load contacts once.
  useEffect(() => {
    if (!open) {
      autoRefreshedRef.current = false;
      return;
    }
    setError(null);
    if (autoRefreshedRef.current || !hasActiveContactsSession() || contacts.length > 0) {
      return;
    }
    autoRefreshedRef.current = true;
    setConnectedEmail(getCachedContactsEmail());
    setLoading(true);
    refreshGoogleContacts()
      .then((res) => {
        setConnectedEmail(res.email);
        setContacts(res.contacts);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to refresh Google Contacts.');
        setConnectedEmail(null);
        setContacts([]);
      })
      .finally(() => setLoading(false));
  }, [open, contacts.length]);

  const isConnected = Boolean(connectedEmail) || contacts.length > 0;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.email?.toLowerCase().includes(q) ?? false) ||
        (c.phone?.toLowerCase().includes(q) ?? false) ||
        (c.organization?.toLowerCase().includes(q) ?? false),
    );
  }, [contacts, search]);

  if (!open) return null;

  const selectableFiltered = filtered.filter(
    (c) => !existingNames.has(c.name.trim().toLowerCase()),
  );

  const handleConnect = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await connectAndFetchGoogleContacts(emailInput);
      setConnectedEmail(res.email);
      setContacts(res.contacts);
      setSelectedIds(new Set());
      setSearch('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not connect to Google Contacts.');
    } finally {
      setLoading(false);
    }
  };

  const handleRefresh = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await refreshGoogleContacts();
      setConnectedEmail(res.email);
      setContacts(res.contacts);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not refresh contacts.');
      if (!hasActiveContactsSession()) {
        setConnectedEmail(null);
        setContacts([]);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleDisconnect = async () => {
    await clearGoogleContactsSession();
    setConnectedEmail(null);
    setContacts([]);
    setSelectedIds(new Set());
    setSearch('');
    setError(null);
  };

  const toggleContact = (resourceName: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(resourceName)) {
        next.delete(resourceName);
      } else {
        next.add(resourceName);
      }
      return next;
    });
  };

  const selectAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const c of selectableFiltered) {
        next.add(c.resourceName);
      }
      return next;
    });
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
  };

  const handleImport = async () => {
    const toImport = contacts.filter((c) => selectedIds.has(c.resourceName));
    if (toImport.length === 0) return;

    setImporting(true);
    setError(null);
    setImportProgress({ done: 0, total: toImport.length });

    let successCount = 0;
    let failedCount = 0;

    for (let i = 0; i < toImport.length; i += 1) {
      const contact = toImport[i];
      try {
        await api.createConnection({
          name: contact.name,
          relationship: defaultRelationship,
          avatarColor: pickAvatarColor(contact.name),
          specialDate: contact.birthday,
          specialLabel: contact.birthday ? 'Birthday' : null,
          checkinCadenceDays: 14,
          notes: buildContactNotes(contact),
          email: contact.email,
          phone: contact.phone,
        });
        successCount += 1;
      } catch {
        failedCount += 1;
      }
      setImportProgress({ done: i + 1, total: toImport.length });
    }

    setImporting(false);
    setImportProgress(null);

    if (successCount > 0) {
      setSelectedIds(new Set());
      await onImported(successCount);
      if (failedCount === 0) {
        onClose();
        return;
      }
    }

    if (failedCount > 0) {
      setError(
        successCount > 0
          ? `Added ${successCount} contact${successCount === 1 ? '' : 's'}, but ${failedCount} could not be saved.`
          : 'Could not import the selected contacts. Please try again.',
      );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(15, 17, 23, 0.56)', backdropFilter: 'blur(8px)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="google-contacts-title"
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] rounded-3xl border shadow-2xl flex flex-col overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        {/* Header */}
        <div
          className="px-6 py-5 border-b flex items-start justify-between gap-4 shrink-0"
          style={{ borderColor: 'var(--border-hairline)' }}
        >
          <div className="flex items-start gap-3">
            <div
              className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--accent)' }}
            >
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h2 id="google-contacts-title" className="font-display text-2xl font-semibold leading-tight">
                Google Contacts
              </h2>
              <p className="mt-0.5 text-xs md:text-sm" style={{ color: 'var(--text-secondary)' }}>
                {isConnected
                  ? `Showing saved contacts for ${connectedEmail ?? 'your Google account'}.`
                  : 'Enter your Google email, grant read-only permission, and pick who to add to your circle.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl opacity-70 hover:opacity-100 transition-opacity cursor-pointer"
            aria-label="Close Google Contacts"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {error && (
            <div
              className="rounded-xl border px-4 py-3 text-sm flex items-start justify-between gap-3"
              style={{
                borderColor: 'var(--danger)',
                backgroundColor: 'color-mix(in srgb, var(--danger) 10%, var(--bg-mantle))',
                color: 'var(--text-primary)',
              }}
              role="alert"
            >
              <span>{error}</span>
              <button
                type="button"
                onClick={() => setError(null)}
                className="opacity-70 hover:opacity-100 shrink-0 cursor-pointer"
                aria-label="Dismiss error"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {!isConnected && !loading ? (
            <form onSubmit={handleConnect} className="space-y-5 py-2">
              <div>
                <label
                  htmlFor="google-contacts-email"
                  className="block text-xs font-medium mb-1.5"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Google email address
                </label>
                <div className="relative">
                  <Mail
                    className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    style={{ color: 'var(--text-muted)' }}
                  />
                  <input
                    id="google-contacts-email"
                    type="email"
                    value={emailInput}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="you@gmail.com"
                    autoComplete="email"
                    className="w-full rounded-xl border pl-10 pr-4 py-3 text-sm outline-none transition-colors"
                    style={{
                      backgroundColor: 'var(--bg-mantle)',
                      borderColor: 'var(--border-hairline)',
                      color: 'var(--text-primary)',
                    }}
                  />
                </div>
                <p className="mt-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                  We pass this email to Google so the right account is pre-selected when Google asks for your permission.
                </p>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-3 px-5 py-3 rounded-xl text-sm font-semibold border transition-all hover:shadow-md active:scale-[0.99] cursor-pointer disabled:opacity-60"
                style={{
                  backgroundColor: '#FFFFFF',
                  borderColor: '#DADCE0',
                  color: '#1F1F1F',
                }}
              >
                <GoogleLogoSvg />
                <span>Continue with Google</span>
              </button>

              <div
                className="rounded-xl border p-4 flex items-start gap-3 text-xs leading-relaxed"
                style={{
                  backgroundColor: 'var(--bg-mantle)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-secondary)',
                }}
              >
                <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
                <div>
                  <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Read-only &amp; private.
                  </span>{' '}
                  Google asks for your permission directly in its own window. We only view your saved contacts for this session and never save your Google access key to browser storage or modify your contacts.
                </div>
              </div>
            </form>
          ) : loading ? (
            <div className="space-y-3 py-2" aria-label="Loading contacts">
              <p className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>
                Fetching saved contacts from Google...
              </p>
              {[1, 2, 3, 4, 5].map((row) => (
                <div
                  key={row}
                  className="h-16 rounded-2xl border animate-pulse"
                  style={{
                    backgroundColor: 'var(--bg-mantle)',
                    borderColor: 'var(--border-hairline)',
                  }}
                />
              ))}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Account Bar */}
              <div
                className="rounded-2xl border px-4 py-3 flex flex-wrap items-center justify-between gap-3"
                style={{
                  backgroundColor: 'var(--bg-mantle)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                    {connectedEmail || 'Connected Google Account'}
                  </p>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    <span className="font-mono-tabular">{contacts.length}</span> saved contact{contacts.length === 1 ? '' : 's'}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={handleRefresh}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium hover:opacity-85 cursor-pointer"
                    style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Refresh</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDisconnect}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium hover:opacity-85 cursor-pointer"
                    style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }}
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Switch email</span>
                  </button>
                </div>
              </div>

              {contacts.length === 0 ? (
                <div
                  className="rounded-2xl border p-10 text-center"
                  style={{
                    backgroundColor: 'var(--bg-mantle)',
                    borderColor: 'var(--border-hairline)',
                  }}
                >
                  <p className="font-display text-lg font-semibold">No saved contacts found</p>
                  <p className="mt-1.5 text-sm" style={{ color: 'var(--text-secondary)' }}>
                    This Google account doesn&apos;t have any saved contacts yet. Try switching to another Google email.
                  </p>
                </div>
              ) : (
                <>
                  {/* Search & Selection Controls */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="relative flex-1">
                      <Search
                        className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        style={{ color: 'var(--text-muted)' }}
                      />
                      <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search contacts by name, email, or phone..."
                        className="w-full rounded-xl border pl-10 pr-4 py-2 text-sm outline-none"
                        style={{
                          backgroundColor: 'var(--bg-mantle)',
                          borderColor: 'var(--border-hairline)',
                          color: 'var(--text-primary)',
                        }}
                      />
                    </div>

                    <div className="flex items-center gap-2 shrink-0 text-xs">
                      <button
                        type="button"
                        onClick={selectAllVisible}
                        disabled={selectableFiltered.length === 0}
                        className="px-2.5 py-1.5 rounded-lg border font-medium disabled:opacity-40 cursor-pointer"
                        style={{ borderColor: 'var(--border-strong)' }}
                      >
                        Select all
                      </button>
                      <button
                        type="button"
                        onClick={clearSelection}
                        disabled={selectedIds.size === 0}
                        className="px-2.5 py-1.5 rounded-lg border font-medium disabled:opacity-40 cursor-pointer"
                        style={{ borderColor: 'var(--border-strong)', color: 'var(--text-secondary)' }}
                      >
                        Clear
                      </button>
                    </div>
                  </div>

                  {/* Contact Rows */}
                  {filtered.length === 0 ? (
                    <div
                      className="rounded-2xl border p-8 text-center text-sm"
                      style={{
                        backgroundColor: 'var(--bg-mantle)',
                        borderColor: 'var(--border-hairline)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      No contacts match &ldquo;{search}&rdquo;.
                    </div>
                  ) : (
                    <ul className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                      {filtered.map((contact) => {
                        const alreadyInCircle = existingNames.has(contact.name.trim().toLowerCase());
                        const isSelected = selectedIds.has(contact.resourceName);
                        return (
                          <li key={contact.resourceName}>
                            <button
                              type="button"
                              onClick={() => toggleContact(contact.resourceName)}
                              className="w-full text-left rounded-2xl border px-3.5 py-3 flex items-center gap-3 transition-colors cursor-pointer"
                              style={{
                                backgroundColor: isSelected
                                  ? 'color-mix(in srgb, var(--accent) 12%, var(--bg-mantle))'
                                  : 'var(--bg-mantle)',
                                borderColor: isSelected ? 'var(--accent)' : 'var(--border-hairline)',
                              }}
                            >
                              <div
                                className="h-5 w-5 rounded-md border flex items-center justify-center shrink-0 transition-colors"
                                style={{
                                  backgroundColor: isSelected ? 'var(--accent)' : 'transparent',
                                  borderColor: isSelected ? 'var(--accent)' : 'var(--border-strong)',
                                  color: 'var(--accent-contrast)',
                                }}
                                aria-hidden="true"
                              >
                                {isSelected && <Check className="h-3.5 w-3.5" />}
                              </div>

                              <ContactAvatar contact={contact} />

                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2 min-w-0">
                                  <span className="font-medium text-sm truncate" style={{ color: 'var(--text-primary)' }}>
                                    {contact.name}
                                  </span>
                                  {alreadyInCircle && (
                                    <span
                                      className="text-[11px] font-medium px-2 py-0.5 rounded-full shrink-0"
                                      style={{
                                        backgroundColor: 'var(--bg-surface)',
                                        color: 'var(--text-muted)',
                                      }}
                                    >
                                      In circle
                                    </span>
                                  )}
                                </div>

                                <div
                                  className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs"
                                  style={{ color: 'var(--text-secondary)' }}
                                >
                                  {contact.email && (
                                    <span className="inline-flex items-center gap-1 truncate max-w-[240px]">
                                      <Mail className="h-3 w-3 shrink-0" />
                                      <span className="truncate">{contact.email}</span>
                                    </span>
                                  )}
                                  {contact.phone && (
                                    <span className="inline-flex items-center gap-1 font-mono-tabular">
                                      <Phone className="h-3 w-3 shrink-0" />
                                      <span>{contact.phone}</span>
                                    </span>
                                  )}
                                  {contact.birthdayDisplay && (
                                    <span className="inline-flex items-center gap-1">
                                      <Cake className="h-3 w-3 shrink-0" />
                                      <span>{contact.birthdayDisplay}</span>
                                    </span>
                                  )}
                                </div>
                              </div>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        {isConnected && contacts.length > 0 && !loading && (
          <div
            className="px-6 py-4 border-t flex flex-wrap items-center justify-between gap-3 shrink-0"
            style={{
              borderColor: 'var(--border-hairline)',
              backgroundColor: 'var(--bg-mantle)',
            }}
          >
            <div className="flex items-center gap-2 text-xs">
              <label htmlFor="import-relationship" style={{ color: 'var(--text-secondary)' }}>
                Add as:
              </label>
              <select
                id="import-relationship"
                value={defaultRelationship}
                onChange={(e) => setDefaultRelationship(e.target.value)}
                className="rounded-lg border px-2.5 py-1.5 text-xs outline-none"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              >
                {RELATIONSHIP_OPTIONS.map((rel) => (
                  <option key={rel} value={rel}>
                    {rel}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                disabled={importing}
                className="px-4 py-2 text-xs font-medium rounded-lg border cursor-pointer disabled:opacity-50"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleImport}
                disabled={selectedIds.size === 0 || importing}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg transition-opacity hover:opacity-90 disabled:opacity-45 cursor-pointer"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-contrast)',
                }}
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>
                  {importing && importProgress
                    ? `Importing ${importProgress.done}/${importProgress.total}...`
                    : `Import Selected Contacts${selectedIds.size > 0 ? ` (${selectedIds.size})` : ''}`}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
