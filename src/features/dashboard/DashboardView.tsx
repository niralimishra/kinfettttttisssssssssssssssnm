import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BellOff, Gift, Heart, Plus, UserCog, X } from 'lucide-react';
import { api } from '../../lib/api';
import { useAuth } from '../../contexts/AuthContext';
import { useFestival } from '../../contexts/FestivalContext';
import { useToast } from '../../contexts/ToastContext';
import type { ConnectionItem, DashboardPayload } from '../../shared/models';
import { formatCountdownLabel } from '../../shared/festivals';
import { MACCHIATO_SWATCHES } from '../../shared/palette';
import {
  AvatarAnimalPicker,
  AvatarCircle,
  encodeAvatarValue,
  parseAvatarValue,
} from '../../components/AvatarCircle';
import { ColorSwatchPicker } from '../../components/ColorSwatchPicker';
import { PersonalTreePreview } from '../../components/PersonalTreePreview';
import { CheckinModal } from '../connections/CheckinModal';
import { FestivalHeroBanner } from '../festivals/FestivalHeroBanner';

export function DashboardView() {
  const navigate = useNavigate();
  const { setProfile } = useAuth();
  const { upcomingFestivals } = useFestival();
  const { showToast } = useToast();

  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [checkinTarget, setCheckinTarget] = useState<ConnectionItem | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [bioNote, setBioNote] = useState('');
  const [avatarHue, setAvatarHue] = useState('mauve');
  const [savingProfile, setSavingProfile] = useState(false);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await api.getDashboard();
      setData(payload);
      setProfile(payload.profile);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, [setProfile]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const openProfileEdit = () => {
    if (!data) return;
    setDisplayName(data.profile.displayName);
    setBioNote(data.profile.bioNote);
    setAvatarHue(data.profile.avatarHue);
    setProfileOpen(true);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!displayName.trim()) return;
    setSavingProfile(true);
    try {
      const res = await api.updateProfile({
        displayName: displayName.trim(),
        bioNote: bioNote.trim(),
        avatarHue,
      });
      setProfile(res.profile);
      setData((prev) => (prev ? { ...prev, profile: res.profile } : prev));
      setProfileOpen(false);
      showToast('Profile updated.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not update profile.', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSnooze = async (connectionId: number, name: string) => {
    try {
      await api.snoozeReminder(connectionId, 3);
      showToast(`We'll gently remind you about ${name} in a few days.`, 'info');
      await loadDashboard();
    } catch {
      showToast('Could not snooze reminder right now.', 'error');
    }
  };

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-24 rounded-2xl border animate-pulse" style={{ backgroundColor: 'var(--bg-mantle)', borderColor: 'var(--border-hairline)' }} />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 h-72 rounded-2xl border animate-pulse" style={{ backgroundColor: 'var(--bg-mantle)', borderColor: 'var(--border-hairline)' }} />
          <div className="lg:col-span-4 h-72 rounded-2xl border animate-pulse" style={{ backgroundColor: 'var(--bg-mantle)', borderColor: 'var(--border-hairline)' }} />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-2xl border p-8 text-center" style={{ backgroundColor: 'var(--bg-mantle)', borderColor: 'var(--border-hairline)' }}>
        <p className="font-display text-xl font-semibold">Couldn't load your space</p>
        <p className="mt-2 text-sm" style={{ color: 'var(--text-secondary)' }}>{error}</p>
        <button
          type="button"
          onClick={loadDashboard}
          className="mt-5 px-5 py-2.5 text-sm font-medium rounded-lg cursor-pointer"
          style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-contrast)' }}
        >
          Try Again
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Calm Welcome Row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl md:text-4xl font-semibold tracking-tight text-balance">
            Welcome back, {data.profile.displayName || 'Friend'}.
          </h1>
          <p className="mt-1.5 text-sm md:text-base max-w-xl" style={{ color: 'var(--text-secondary)' }}>
            {data.profile.bioNote ||
              'Small, thoughtful gestures keep the people you care about close — at your own gentle pace.'}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={openProfileEdit}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg border transition-colors hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
            style={{
              borderColor: 'var(--border-strong)',
              backgroundColor: 'var(--bg-mantle)',
            }}
          >
            <UserCog className="h-4 w-4" />
            <span>Edit Profile</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('/studio')}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold rounded-lg transition-opacity hover:opacity-90 whitespace-nowrap shrink-0 cursor-pointer"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-contrast)',
            }}
          >
            <Gift className="h-4 w-4" />
            <span>Craft 3D Gift</span>
          </button>
        </div>
      </div>

      {/* Festival-Aware Dynamic Hero Banner */}
      <FestivalHeroBanner />

      {/* Gentle Overview Strip — Single Elevation Hairline Band */}
      <div
        className="rounded-2xl border grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x"
        style={{
          backgroundColor: 'var(--bg-mantle)',
          borderColor: 'var(--border-hairline)',
        }}
      >
        <div className="p-5" style={{ borderColor: 'var(--border-hairline)' }}>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Warmth Points
          </p>
          <p className="mt-1 font-mono-tabular text-2xl font-semibold" style={{ color: 'var(--warm)' }}>
            {data.profile.warmthPoints}
          </p>
          <p className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
            Earned from genuine moments
          </p>
        </div>

        <div className="p-5" style={{ borderColor: 'var(--border-hairline)' }}>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Forgiving Streak
          </p>
          <p className="mt-1 font-mono-tabular text-2xl font-semibold" style={{ color: 'var(--accent)' }}>
            {data.profile.currentStreak}
            <span className="text-sm font-normal ml-1" style={{ color: 'var(--text-muted)' }}>
              {data.profile.currentStreak === 1 ? 'day' : 'days'}
            </span>
          </p>
          <p className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
            2 grace days included, no guilt
          </p>
        </div>

        <div className="p-5" style={{ borderColor: 'var(--border-hairline)' }}>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Your Circle
          </p>
          <p className="mt-1 font-mono-tabular text-2xl font-semibold" style={{ color: 'var(--info)' }}>
            {data.stats.connectionsCount}
          </p>
          <p className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
            {data.stats.checkinsThisWeek} check-ins this week
          </p>
        </div>

        <div className="p-5" style={{ borderColor: 'var(--border-hairline)' }}>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            3D Gifts Crafted
          </p>
          <p className="mt-1 font-mono-tabular text-2xl font-semibold" style={{ color: 'var(--success)' }}>
            {data.stats.giftsCraftedCount}
          </p>
          <p className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
            {data.stats.giftsWithRecipientsCount} paired with loved ones
          </p>
        </div>
      </div>

      {/* Main Split: Gentle Reminders + Activity (Left) / Personal Memory Tree (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
        <div className="lg:col-span-8 space-y-7">
          {/* Respectful Reminders */}
          <section className="space-y-3.5">
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-display text-2xl font-semibold">
                Gentle Reminders
              </h2>
              <button
                type="button"
                onClick={() => navigate('/connections')}
                className="text-xs font-medium underline underline-offset-4 opacity-80 hover:opacity-100 cursor-pointer"
                style={{ color: 'var(--text-secondary)' }}
              >
                Manage circle
              </button>
            </div>

            {data.reminders.length === 0 ? (
              <div
                className="rounded-2xl border p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                style={{
                  backgroundColor: 'var(--bg-mantle)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <div>
                  <p className="font-medium">
                    {data.stats.connectionsCount === 0
                      ? 'Add someone you care about to begin.'
                      : 'Everyone in your circle feels nicely caught up.'}
                  </p>
                  <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
                    {data.stats.connectionsCount === 0
                      ? 'We will offer quiet, respectful nudges when it has been a little while.'
                      : 'Or surprise someone with a handcrafted winter diorama anytime.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    navigate(data.stats.connectionsCount === 0 ? '/connections' : '/studio')
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg border whitespace-nowrap shrink-0 cursor-pointer"
                  style={{
                    borderColor: 'var(--border-strong)',
                    backgroundColor: 'var(--bg-elevated)',
                  }}
                >
                  <Plus className="h-4 w-4" />
                  <span>
                    {data.stats.connectionsCount === 0 ? 'Add Connection' : 'Create Gift'}
                  </span>
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {data.reminders.map((rem) => {
                  const matchedConn = data.connectionsPreview.find(
                    (c) => c.id === rem.connectionId,
                  );
                  return (
                    <div
                      key={rem.connectionId}
                      className="rounded-2xl border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      style={{
                        backgroundColor: 'var(--bg-mantle)',
                        borderColor: 'var(--border-hairline)',
                      }}
                    >
                      <div className="flex items-start gap-3.5 min-w-0">
                        <AvatarCircle name={rem.connectionName} colorKey={rem.avatarColor} />
                        <div className="min-w-0">
                          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                            {rem.connectionName}
                            <span aria-hidden="true"> · </span>
                            {rem.relationship}
                            {rem.specialLabel && (
                              <>
                                <span aria-hidden="true"> · </span>
                                {rem.specialLabel}
                              </>
                            )}
                          </p>
                          <p className="mt-1 text-sm leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                            {rem.message}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setCheckinTarget(
                              matchedConn ?? {
                                id: rem.connectionId,
                                name: rem.connectionName,
                                relationship: rem.relationship,
                                avatarColor: rem.avatarColor,
                                specialDate: null,
                                specialLabel: null,
                                checkinCadenceDays: 7,
                                notes: '',
                                lastCheckinAt: null,
                                reminderSnoozedUntil: null,
                                createdAt: new Date().toISOString(),
                              },
                            )
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer whitespace-nowrap"
                          style={{
                            borderColor: 'var(--border-strong)',
                            backgroundColor: 'var(--bg-elevated)',
                          }}
                        >
                          <Heart className="h-3.5 w-3.5" style={{ color: 'var(--rose)' }} />
                          <span>Check In</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => navigate(`/studio?recipient=${rem.connectionId}`)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap"
                          style={{ backgroundColor: 'var(--bg-surface)' }}
                        >
                          <Gift className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                          <span>Gift</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSnooze(rem.connectionId, rem.connectionName)}
                          className="p-1.5 rounded-lg opacity-60 hover:opacity-100 cursor-pointer"
                          title="Remind me in 3 days"
                          aria-label={`Snooze reminder for ${rem.connectionName}`}
                        >
                          <BellOff className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Recent Meaningful Activity */}
          <section className="space-y-3.5">
            <h2 className="font-display text-2xl font-semibold">
              Recent Moments
            </h2>
            {data.recentCheckins.length === 0 ? (
              <div
                className="rounded-2xl border p-6 text-sm"
                style={{
                  backgroundColor: 'var(--bg-mantle)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-secondary)',
                }}
              >
                When you check in with someone or wrap a 3D gift, those little moments will appear here.
              </div>
            ) : (
              <div
                className="rounded-2xl border divide-y"
                style={{
                  backgroundColor: 'var(--bg-mantle)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                {data.recentCheckins.map((entry) => (
                  <div
                    key={entry.id}
                    className="px-5 py-3.5 flex items-start justify-between gap-4"
                    style={{ borderColor: 'var(--border-hairline)' }}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">
                        {entry.connectionName}
                        <span className="font-normal text-xs ml-2" style={{ color: 'var(--text-muted)' }}>
                          <span aria-hidden="true">· </span>
                          {entry.activityType}
                        </span>
                      </p>
                      {entry.note && (
                        <p className="mt-0.5 text-xs truncate" style={{ color: 'var(--text-secondary)' }}>
                          {entry.note}
                        </p>
                      )}
                    </div>
                    <span className="text-xs font-mono-tabular shrink-0" style={{ color: 'var(--text-muted)' }}>
                      {entry.checkinDate}
                      {entry.pointsAwarded > 0 ? ` · +${entry.pointsAwarded}` : ''}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Personal Tree Preview + Upcoming Occasions */}
        <div className="lg:col-span-4 space-y-6">
          <PersonalTreePreview
            giftCount={data.stats.giftsCraftedCount}
            connectionsCount={data.stats.connectionsCount}
            onCraftGift={() => navigate('/studio')}
          />

          <div
            className="rounded-2xl border p-6 space-y-3"
            style={{
              backgroundColor: 'var(--bg-mantle)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <h3 className="font-display text-lg font-semibold">
              Upcoming Indian Festivals
            </h3>
            {upcomingFestivals.length > 0 ? (
              <ul className="space-y-2.5 text-sm">
                {upcomingFestivals.slice(0, 4).map((fest) => (
                  <li key={fest.id} className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-medium truncate">{fest.name}</p>
                      <p className="text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                        {fest.startDate}
                        {fest.isLunar ? ' · Lunar' : ''}
                      </p>
                    </div>
                    <span
                      className="text-[11px] font-mono-tabular shrink-0 mt-0.5"
                      style={{ color: 'var(--warm)' }}
                    >
                      {formatCountdownLabel(fest)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <ul className="space-y-2.5 text-sm">
                {data.occasions.map((occ) => (
                  <li key={occ.id} className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium">{occ.name}</p>
                      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        {occ.isActive ? 'Available now' : 'Prepared for future update'}
                      </p>
                    </div>
                    <span
                      className="h-3.5 w-3.5 rounded-full shrink-0 mt-1"
                      style={{ backgroundColor: occ.defaultWrappingColor }}
                      aria-hidden="true"
                    />
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* Edit Profile Modal */}
      {profileOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ backgroundColor: 'rgba(20, 18, 16, 0.68)' }}
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSaveProfile}
            className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl border p-6 shadow-2xl space-y-5"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl font-semibold">Edit Profile</h2>
              <button
                type="button"
                onClick={() => setProfileOpen(false)}
                className="p-1.5 rounded-lg opacity-65 hover:opacity-100 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Display Name
              </label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full rounded-xl border px-3.5 py-2 text-sm outline-none"
                style={{
                  backgroundColor: 'var(--bg-mantle)',
                  borderColor: 'var(--border-hairline)',
                }}
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                Short warmth note
              </label>
              <textarea
                rows={2}
                value={bioNote}
                onChange={(e) => setBioNote(e.target.value)}
                placeholder="Trying to call family every Sunday..."
                maxLength={240}
                className="w-full rounded-xl border px-3.5 py-2 text-sm outline-none resize-none"
                style={{
                  backgroundColor: 'var(--bg-mantle)',
                  borderColor: 'var(--border-hairline)',
                }}
              />
            </div>

            <AvatarAnimalPicker
              label="Choose Avatar"
              value={avatarHue}
              onChange={(encoded) => setAvatarHue(encoded)}
            />

            <ColorSwatchPicker
              label="Avatar Accent"
              swatches={MACCHIATO_SWATCHES}
              useKeyAsValue
              value={parseAvatarValue(avatarHue).colorKey}
              onChange={(key) =>
                setAvatarHue(encodeAvatarValue(key, parseAvatarValue(avatarHue).animalId))
              }
            />

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setProfileOpen(false)}
                className="px-4 py-2 text-sm font-medium rounded-lg border cursor-pointer"
                style={{ borderColor: 'var(--border-strong)' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingProfile}
                className="px-5 py-2 text-sm font-medium rounded-lg disabled:opacity-50 cursor-pointer"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-contrast)',
                }}
              >
                {savingProfile ? 'Saving...' : 'Save Profile'}
              </button>
            </div>
          </form>
        </div>
      )}

      <CheckinModal
        connection={checkinTarget}
        onClose={() => setCheckinTarget(null)}
        onSaved={async ({ feedback }) => {
          showToast(feedback);
          await loadDashboard();
        }}
      />
    </div>
  );
}
