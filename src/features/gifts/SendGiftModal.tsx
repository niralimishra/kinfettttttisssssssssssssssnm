import { useState } from 'react';
import { Send, X } from 'lucide-react';
import { api } from '../../lib/api';
import type { ConnectionItem, GiftItem } from '../../shared/models';

type Mode = 'connection' | 'username' | 'email';

export function SendGiftModal({
  gift,
  connections,
  initialConnectionId,
  onClose,
  onSent,
}: {
  gift: Pick<GiftItem, 'id' | 'title'>;
  connections: ConnectionItem[];
  initialConnectionId?: string;
  onClose: () => void;
  onSent: (message: string) => void;
}) {
  const [mode, setMode] = useState<Mode>(connections.length > 0 ? 'connection' : 'username');
  const [connectionId, setConnectionId] = useState<string>(
    initialConnectionId && connections.some((c) => String(c.id) === initialConnectionId)
      ? initialConnectionId
      : connections[0]
        ? String(connections[0].id)
        : '',
  );
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedConn = connections.find((c) => String(c.id) === connectionId);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSending(true);
    try {
      const target =
        mode === 'connection'
          ? { connectionId: Number(connectionId) }
          : mode === 'username'
            ? { recipientUsername: username.trim() }
            : { recipientEmail: email.trim() };
      const res = await api.sendGift(gift.id, target);
      onSent(
        res.gift.status === 'delivered'
          ? `"${gift.title}" was delivered.`
          : `"${gift.title}" is on its way. It will appear when they sign in with that email.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send this gift.');
    } finally {
      setSending(false);
    }
  };

  const inputStyle = { backgroundColor: 'var(--bg-mantle)', borderColor: 'var(--border-hairline)' };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(0,0,0,0.5)' }}
      role="dialog"
      aria-modal="true"
      aria-label={`Send ${gift.title}`}
    >
      <form
        onSubmit={submit}
        className="w-full max-w-md rounded-2xl border p-6 space-y-4"
        style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold">Send “{gift.title}”</h2>
            <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
              It lands in their “Gifts You’ve Received” as soon as they sign in.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex gap-1.5 text-xs font-semibold">
          {([
            ['connection', 'From my circle'],
            ['username', 'By username'],
            ['email', 'By email'],
          ] as Array<[Mode, string]>).map(([m, label]) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className="px-3 py-1.5 rounded-lg border cursor-pointer"
              style={{
                borderColor: 'var(--border-hairline)',
                backgroundColor: mode === m ? 'var(--accent)' : 'transparent',
                color: mode === m ? 'var(--accent-contrast)' : 'inherit',
              }}
            >
              {label}
            </button>
          ))}
        </div>

        {mode === 'connection' && (
          <div>
            <select
              value={connectionId}
              onChange={(e) => setConnectionId(e.target.value)}
              className="w-full rounded-xl border px-3.5 py-2 text-sm"
              style={inputStyle}
            >
              {connections.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            {selectedConn && !selectedConn.email && (
              <p className="text-xs mt-2" style={{ color: 'var(--text-muted)' }}>
                {selectedConn.name} has no email saved, so they can only receive this if they’ve connected with you
                in the app. Add their email under Connections, or use “By email”.
              </p>
            )}
          </div>
        )}
        {mode === 'username' && (
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="their username"
            required
            className="w-full rounded-xl border px-3.5 py-2 text-sm"
            style={inputStyle}
          />
        )}
        {mode === 'email' && (
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="their Google email"
            required
            className="w-full rounded-xl border px-3.5 py-2 text-sm"
            style={inputStyle}
          />
        )}

        {error && (
          <p className="text-sm" role="alert" style={{ color: 'var(--danger)' }}>
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={sending || (mode === 'connection' && !connectionId)}
          className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-xl disabled:opacity-60 cursor-pointer"
          style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }}
        >
          <Send className="h-4 w-4" />
          {sending ? 'Sending…' : 'Send gift'}
        </button>
      </form>
    </div>
  );
}
