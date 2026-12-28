import { useCallback, useEffect, useState } from 'react';
import { api } from '../../lib/api';
import { GOOGLE_SIGNIN_SCOPE, requestGoogleAccessToken } from '../../lib/googleAuth';
import { useToast } from '../../contexts/ToastContext';
import { useAuth } from '../../contexts/AuthContext';
import {
  AvatarAnimalPicker,
  AvatarCircle,
  encodeAvatarValue,
  parseAvatarValue,
} from '../../components/AvatarCircle';
import { ColorSwatchPicker } from '../../components/ColorSwatchPicker';
import { MACCHIATO_SWATCHES } from '../../shared/palette';
import type { AccountInfo } from '../../shared/models';

const card = { backgroundColor: 'var(--bg-mantle)', borderColor: 'var(--border-hairline)' };
const input = { backgroundColor: 'var(--bg-elevated)', borderColor: 'var(--border-hairline)' };
const primaryBtn = { backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' };

export function AccountView() {
  const { showToast } = useToast();
  const { profile, setProfile } = useAuth();
  const [account, setAccount] = useState<AccountInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [username, setUsername] = useState('');
  const [avatarHue, setAvatarHue] = useState(profile?.avatarHue || 'mauve');
  const [savingAvatar, setSavingAvatar] = useState(false);
  const [idType, setIdType] = useState<'email' | 'phone'>('email');
  const [idValue, setIdValue] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (profile?.avatarHue) {
      setAvatarHue(profile.avatarHue);
    }
  }, [profile?.avatarHue]);

  const handleSaveAvatar = async () => {
    setSavingAvatar(true);
    setError(null);
    try {
      const res = await api.updateProfile({ avatarHue });
      setProfile(res.profile);
      showToast('Avatar updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save avatar.');
    } finally {
      setSavingAvatar(false);
    }
  };

  const load = useCallback(async () => {
    try {
      const a = await api.getAccount();
      setAccount(a);
      setUsername(a.username ?? '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your account.');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const run = async (fn: () => Promise<AccountInfo>, okMsg: string) => {
    setBusy(true);
    setError(null);
    try {
      const a = await fn();
      setAccount(a);
      setUsername(a.username ?? '');
      showToast(okMsg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  const hasGoogle = account?.identities.some((i) => i.type === 'google') ?? false;

  return (
    <div className="max-w-2xl mx-auto px-5 py-8 space-y-6">
      <div>
        <h1 className="font-display text-3xl font-semibold">Your account</h1>
        <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
          Pick a username and link your emails, phone and Google account so gifts sent to any of them reach you.
        </p>
      </div>

      {error && (
        <p className="text-sm rounded-xl border px-4 py-3" role="alert" style={{ ...card, color: 'var(--danger)' }}>
          {error}
        </p>
      )}

      <section className="rounded-2xl border p-5 space-y-4" style={card}>
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <AvatarCircle name={profile?.displayName || 'Friend'} colorKey={avatarHue} size="lg" />
            <div>
              <h2 className="font-display text-lg font-semibold leading-tight">Your avatar</h2>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                Pick a cute animal friend and background color.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={savingAvatar}
            onClick={() => void handleSaveAvatar()}
            className="px-4 py-2 text-sm font-semibold rounded-xl disabled:opacity-60 cursor-pointer shrink-0"
            style={primaryBtn}
          >
            {savingAvatar ? 'Saving...' : 'Save Avatar'}
          </button>
        </div>

        <AvatarAnimalPicker
          label="Animal Friend"
          value={avatarHue}
          onChange={(encoded) => setAvatarHue(encoded)}
        />

        <ColorSwatchPicker
          label="Background Color"
          swatches={MACCHIATO_SWATCHES}
          useKeyAsValue
          value={parseAvatarValue(avatarHue).colorKey}
          onChange={(key) =>
            setAvatarHue(encodeAvatarValue(key, parseAvatarValue(avatarHue).animalId))
          }
        />
      </section>

      <section className="rounded-2xl border p-5 space-y-3" style={card}>
        <h2 className="font-display text-lg font-semibold">Username</h2>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void run(() => api.setUsername(username), 'Username saved.');
          }}
        >
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="e.g. jayesh_k"
            className="flex-1 rounded-xl border px-3.5 py-2 text-sm"
            style={input}
            aria-label="Username"
          />
          <button type="submit" disabled={busy || !username.trim()} className="px-4 py-2 text-sm font-semibold rounded-xl disabled:opacity-60 cursor-pointer" style={primaryBtn}>
            Save
          </button>
        </form>
        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
          3–30 characters: lowercase letters, numbers, dots and underscores. Friends can send you gifts by username.
        </p>
      </section>

      <section className="rounded-2xl border p-5 space-y-3" style={card}>
        <h2 className="font-display text-lg font-semibold">Linked emails, phone & Google</h2>
        <ul className="space-y-2">
          {account?.identities.map((i) => (
            <li key={i.id} className="flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2 text-sm" style={input}>
              <span className="truncate">
                <span className="font-semibold capitalize">{i.type}</span>
                {i.type === 'google' ? ' account linked' : `: ${i.value}`}
              </span>
              <span className="flex items-center gap-3 shrink-0">
                <span className="text-xs" style={{ color: i.verified ? 'var(--accent)' : 'var(--text-muted)' }}>
                  {i.verified ? 'Verified' : 'Not verified'}
                </span>
                {i.type !== 'google' && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void run(() => api.removeIdentity(i.id), 'Removed.')}
                    className="text-xs underline cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </span>
            </li>
          ))}
          {account && account.identities.length === 0 && (
            <li className="text-sm" style={{ color: 'var(--text-muted)' }}>Nothing linked yet.</li>
          )}
        </ul>

        {!hasGoogle && (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void run(async () => api.linkGoogle(await requestGoogleAccessToken(GOOGLE_SIGNIN_SCOPE)), 'Google account linked.')
            }
            className="w-full px-4 py-2.5 text-sm font-semibold rounded-xl border cursor-pointer"
            style={{ borderColor: 'var(--border-hairline)' }}
          >
            Link my Google account (verifies your email)
          </button>
        )}

        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void run(async () => {
              const a = await api.addIdentity(idType, idValue);
              setIdValue('');
              return a;
            }, 'Added.');
          }}
        >
          <select value={idType} onChange={(e) => setIdType(e.target.value as 'email' | 'phone')} className="rounded-xl border px-3 py-2 text-sm" style={input} aria-label="Type">
            <option value="email">Email</option>
            <option value="phone">Phone</option>
          </select>
          <input
            value={idValue}
            onChange={(e) => setIdValue(e.target.value)}
            placeholder={idType === 'email' ? 'another@email.com' : '+91 98765 43210'}
            className="flex-1 rounded-xl border px-3.5 py-2 text-sm"
            style={input}
            aria-label="Email or phone"
          />
          <button type="submit" disabled={busy || !idValue.trim()} className="px-4 py-2 text-sm font-semibold rounded-xl disabled:opacity-60 cursor-pointer" style={primaryBtn}>
            Add
          </button>
        </form>
        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
          Emails and phones you type in are saved as unverified. Gifts addressed by email are delivered only to a
          <em> verified</em> email, which you get by linking the Google account that owns it.
        </p>
      </section>
    </div>
  );
}
