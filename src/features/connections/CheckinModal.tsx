import { useEffect, useRef, useState } from 'react';
import { FileText, Paperclip, X } from 'lucide-react';
import { api } from '../../lib/api';
import {
  ACTIVITY_OPTIONS,
  type ActivityType,
  type ConnectionItem,
  type UserProfile,
} from '../../shared/models';
import { AvatarCircle } from '../../components/AvatarCircle';

const ACCEPTED_FILE_EXTENSIONS = [
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.gif',
  '.pdf',
  '.txt',
  '.md',
  '.csv',
  '.mp3',
  '.wav',
  '.m4a',
  '.zip',
  '.doc',
  '.docx',
  '.ppt',
  '.pptx',
];

const MAX_FILE_BYTES = 4 * 1024 * 1024;

function formatFileSize(bytes: number): string {
  const kb = bytes / 1024;
  if (kb >= 1024) return `${(kb / 1024).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(kb))} KB`;
}

function hasAllowedExtension(name: string): boolean {
  const idx = name.lastIndexOf('.');
  if (idx <= 0) return false;
  return ACCEPTED_FILE_EXTENSIONS.includes(name.slice(idx).toLowerCase());
}

interface CheckinModalProps {
  connection: ConnectionItem | null;
  initialActivity?: ActivityType;
  onClose: () => void;
  onSaved: (result: { feedback: string; profile: UserProfile }) => void;
}

export function CheckinModal({
  connection,
  initialActivity = 'message',
  onClose,
  onSaved,
}: CheckinModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [activityType, setActivityType] = useState<ActivityType>(initialActivity);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (connection) {
      setActivityType(initialActivity);
      setSelectedFile(null);
      setNote('');
      setError(null);
    }
  }, [connection, initialActivity]);

  if (!connection) return null;

  const isFileActivity = activityType === 'file';

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    e.target.value = '';
    if (!file) return;

    if (!hasAllowedExtension(file.name)) {
      setError('Unsupported file type. Choose an image, PDF, TXT, MD, CSV, audio, Office doc, or ZIP.');
      setSelectedFile(null);
      return;
    }
    if (file.size <= 0) {
      setError('Please choose a non-empty file.');
      setSelectedFile(null);
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError('Please choose a file that is 4 MB or smaller.');
      setSelectedFile(null);
      return;
    }
    setError(null);
    setSelectedFile(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isFileActivity && !selectedFile) {
      setError('Please attach a custom file before sending.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      let deliveryNote = '';
      if (isFileActivity && selectedFile) {
        const sent = await api.sendFile(connection.id, selectedFile, note.trim());
        deliveryNote =
          sent.delivery === 'delivered'
            ? ` Delivered to ${sent.recipientName}.`
            : sent.delivery === 'pending_email'
              ? ` It will appear for ${sent.recipientName} when they sign in with Google as ${sent.recipientEmail}.`
              : ` ${sent.recipientName} has no email saved, so it can't reach them yet. Add their email, then it is delivered.`;
      }
      const res = await api.logCheckin({
        connectionId: connection.id,
        activityType,
        note: note.trim(),
        attachment:
          isFileActivity && selectedFile
            ? {
                fileName: selectedFile.name,
                fileSize: selectedFile.size,
                mimeType: selectedFile.type || 'application/octet-stream',
              }
            : undefined,
      });
      setNote('');
      setSelectedFile(null);
      onSaved({ feedback: res.feedback + deliveryNote, profile: res.profile });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save check-in.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(20, 18, 16, 0.68)' }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkin-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-lg rounded-2xl border p-6 shadow-2xl max-h-[90vh] overflow-y-auto"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-hairline)',
          color: 'var(--text-primary)',
        }}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <AvatarCircle name={connection.name} colorKey={connection.avatarColor} />
            <div>
              <h3 id="checkin-title" className="font-display text-xl font-semibold">
                {isFileActivity
                  ? `Send a custom gift to ${connection.name}`
                  : `Check in with ${connection.name}`}
              </h3>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {connection.relationship}
                <span aria-hidden="true"> · </span>
                One rewarded check-in per person each day
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg opacity-60 hover:opacity-100 cursor-pointer"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-2">
          <label className="block text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
            How did you connect?
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {ACTIVITY_OPTIONS.filter((o) => o.value !== 'gift').map((opt) => {
              const active = activityType === opt.value;
              const isBonus = opt.value === 'file';
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setActivityType(opt.value);
                    setError(null);
                  }}
                  className={`text-left rounded-xl border px-3.5 py-2.5 transition-colors cursor-pointer ${
                    isBonus ? 'sm:col-span-2' : ''
                  }`}
                  style={{
                    backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                    borderColor: active ? 'var(--accent)' : 'var(--border-hairline)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2 text-sm font-medium">
                    <span className="inline-flex items-center gap-1.5">
                      {isBonus && <Paperclip className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />}
                      <span>{opt.label}</span>
                    </span>
                    <span
                      className="font-mono-tabular text-xs font-semibold"
                      style={{ color: active || isBonus ? 'var(--accent)' : 'var(--text-muted)' }}
                    >
                      +{opt.basePoints}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                    {opt.hint}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {isFileActivity && (
          <div className="mt-5">
            <label
              className="block text-xs font-medium mb-1.5"
              style={{ color: 'var(--text-secondary)' }}
            >
              Custom file attachment
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept={ACCEPTED_FILE_EXTENSIONS.join(',')}
              onChange={handleFileChange}
              className="sr-only"
            />
            {selectedFile ? (
              <div
                className="flex items-center justify-between gap-3 rounded-xl border px-3.5 py-3"
                style={{
                  backgroundColor: 'var(--bg-mantle)',
                  borderColor: 'var(--accent)',
                }}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileText className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{selectedFile.name}</p>
                    <p className="text-xs font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
                      {formatFileSize(selectedFile.size)}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-2.5 py-1 text-xs font-medium rounded-lg border cursor-pointer"
                    style={{ borderColor: 'var(--border-strong)' }}
                  >
                    Change
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedFile(null)}
                    className="p-1 rounded-lg opacity-65 hover:opacity-100 cursor-pointer"
                    aria-label="Remove file"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full rounded-xl border border-dashed px-4 py-5 flex flex-col items-center justify-center gap-1.5 transition-colors hover:opacity-90 cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-mantle)',
                  borderColor: 'var(--border-strong)',
                }}
              >
                <Paperclip className="h-5 w-5" style={{ color: 'var(--accent)' }} />
                <span className="text-sm font-medium">Choose a file to send</span>
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Images, PDF, TXT, MD, CSV, audio, Office docs, or ZIP · Max 10 MB
                </span>
              </button>
            )}
          </div>
        )}

        <div className="mt-5">
          <label
            htmlFor="checkin-note"
            className="block text-xs font-medium mb-1.5"
            style={{ color: 'var(--text-secondary)' }}
          >
            A small memory or note (optional)
          </label>
          <textarea
            id="checkin-note"
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder={
              isFileActivity
                ? 'Add a message to go along with your file...'
                : 'Asked about their week, shared a song, or planned coffee...'
            }
            maxLength={400}
            className="w-full rounded-xl border px-3.5 py-2.5 text-sm outline-none resize-none"
            style={{
              backgroundColor: 'var(--bg-mantle)',
              borderColor: 'var(--border-hairline)',
              color: 'var(--text-primary)',
            }}
          />
        </div>

        {error && (
          <p className="mt-3 text-xs" style={{ color: 'var(--danger)' }}>
            {error}
          </p>
        )}

        <div className="mt-6 flex items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium rounded-lg border cursor-pointer"
            style={{ borderColor: 'var(--border-strong)' }}
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving || (isFileActivity && !selectedFile)}
            className="px-5 py-2 text-sm font-medium rounded-lg transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-contrast)',
            }}
          >
            {saving
              ? isFileActivity
                ? 'Sending...'
                : 'Saving...'
              : isFileActivity
                ? 'Send Custom Gift (+35 pts)'
                : 'Log Check-In'}
          </button>
        </div>
      </form>
    </div>
  );
}
