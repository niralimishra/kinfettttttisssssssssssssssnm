import { useState } from 'react';
import { api } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';

/** Shown once right after Google sign-in when the account has no username yet. Skippable. */
export function UsernamePrompt() {
  const { needsUsername, dismissUsernamePrompt, profile } = useAuth();
  const { showToast } = useToast();
  const [username, setUsername] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!needsUsername || !profile) return null;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const acct = await api.setUsername(username);
      showToast(`You're @${acct.username}.`);
      dismissUsernamePrompt(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save that username.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(0,0,0,0.55)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Choose a username"
    >
      <form
        onSubmit={save}
        className="w-full max-w-sm rounded-2xl border p-6 space-y-4"
        style={{ backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' }}
      >
        <div>
          <h2 className="font-display text-xl font-semibold">Pick a username</h2>
          <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
            Friends can add you and send you gifts with just your username. You can change it later under Account.
          </p>
        </div>
        <input
          autoFocus
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="e.g. jayesh_k"
          autoCapitalize="none"
          autoCorrect="off"
          className="w-full rounded-xl border px-3.5 py-2.5 text-sm"
          style={{ backgroundColor: 'var(--bg-mantle)', borderColor: 'var(--border-hairline)' }}
          aria-label="Username"
        />
        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
          3–30 characters: lowercase letters, numbers, dots and underscores.
        </p>
        {error && (
          <p className="text-sm" role="alert" style={{ color: 'var(--danger)' }}>
            {error}
          </p>
        )}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => dismissUsernamePrompt(true)}
            className="flex-1 px-4 py-2.5 text-sm font-semibold rounded-xl border cursor-pointer"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            Skip for now
          </button>
          <button
            type="submit"
            disabled={saving || !username.trim()}
            className="flex-1 px-4 py-2.5 text-sm font-semibold rounded-xl disabled:opacity-60 cursor-pointer"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }}
          >
            {saving ? 'Saving…' : 'Save username'}
          </button>
        </div>
      </form>
    </div>
  );
}
