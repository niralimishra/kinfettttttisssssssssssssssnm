import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, Flame, Gift, Sparkles, X } from 'lucide-react';
import { api } from '../lib/api';
import type { GiftItem } from '../shared/models';

interface GiftActivityPopoverProps {
  warmthPoints: number;
  onClose: () => void;
  onCreateGift: () => void;
  onViewGifts: () => void;
}

interface DayBucket {
  key: string;
  weekday: string;
  dayNum: number;
  label: string;
  count: number;
  isToday: boolean;
}

function toLocalDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function buildDayBuckets(gifts: GiftItem[], numDays: number): {
  days: DayBucket[];
  totalGifts: number;
  uniqueDays: number;
  streak: number;
  maxCount: number;
} {
  const counts = new Map<string, number>();
  for (const gift of gifts) {
    const dt = new Date(gift.createdAt);
    if (Number.isNaN(dt.getTime())) continue;
    const key = toLocalDateKey(dt);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayKey = toLocalDateKey(today);

  const days: DayBucket[] = [];
  let maxCount = 0;
  for (let i = numDays - 1; i >= 0; i -= 1) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const key = toLocalDateKey(d);
    const count = counts.get(key) ?? 0;
    if (count > maxCount) maxCount = count;
    const isToday = key === todayKey;
    const weekday = d.toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 1);
    const monthDay = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    days.push({
      key,
      weekday,
      dayNum: d.getDate(),
      label: isToday ? `Today (${monthDay})` : i === 1 ? `Yesterday (${monthDay})` : monthDay,
      count,
      isToday,
    });
  }

  // Consecutive day streak ending today, or yesterday if today has none yet
  let streak = 0;
  const cursor = new Date(today);
  if (!counts.has(toLocalDateKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (counts.has(toLocalDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }

  return {
    days,
    totalGifts: gifts.length,
    uniqueDays: counts.size,
    streak,
    maxCount: Math.max(1, maxCount),
  };
}

export function GiftActivityPopover({
  warmthPoints,
  onClose,
  onCreateGift,
  onViewGifts,
}: GiftActivityPopoverProps) {
  const [gifts, setGifts] = useState<GiftItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [viewMode, setViewMode] = useState<'bars' | 'dots'>('bars');
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const dragStartYRef = useRef<number | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    api
      .getGifts()
      .then((res) => {
        if (!active) return;
        setGifts(Array.isArray(res.gifts) ? res.gifts : []);
      })
      .catch(() => {
        if (!active) return;
        setError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const barsStats = useMemo(() => buildDayBuckets(gifts, 14), [gifts]);
  const monthStats = useMemo(() => buildDayBuckets(gifts, 28), [gifts]);
  const activeDays = viewMode === 'bars' ? barsStats.days : monthStats.days;
  const activeDay = useMemo(() => {
    if (selectedDayKey) {
      return activeDays.find((d) => d.key === selectedDayKey) ?? activeDays[activeDays.length - 1];
    }
    return activeDays[activeDays.length - 1];
  }, [activeDays, selectedDayKey]);

  const handleHandlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragStartYRef.current = e.clientY;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const handleHandlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null) return;
    const dy = e.clientY - dragStartYRef.current;
    // Allow subtle downward rubber-band and smooth upward tuck-away
    setDragOffsetY(dy > 0 ? dy * 0.22 : dy);
  };

  const handleHandlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartYRef.current === null) return;
    const dy = e.clientY - dragStartYRef.current;
    dragStartYRef.current = null;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (dy < -42) {
      onClose();
      return;
    }
    setDragOffsetY(0);
  };

  const moodMessage =
    barsStats.totalGifts === 0
      ? 'Craft your first gift to start lighting up your days!'
      : barsStats.streak >= 3
        ? `You’re on a ${barsStats.streak}-day gifting streak! So cozy.`
        : barsStats.streak > 0
          ? `${barsStats.streak}-day gifting streak going — keep the warmth alive!`
          : `You made gifts on ${barsStats.uniqueDays} ${barsStats.uniqueDays === 1 ? 'day' : 'days'} so far. Ready for today?`;

  return (
    <>
      <div
        className="fixed inset-0 z-30"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-label="Gift making days graph"
        className="animate-gift-drop fixed sm:absolute right-3 left-3 sm:left-auto sm:right-0 top-[4.25rem] sm:top-12 z-40 sm:w-[336px] rounded-2xl border shadow-2xl overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          borderColor: 'var(--border-strong)',
          transform: dragOffsetY !== 0 ? `translateY(${dragOffsetY}px)` : undefined,
          transition: dragStartYRef.current === null ? 'transform 180ms ease-out' : undefined,
        }}
      >
        {/* Cozy header */}
        <div
          className="px-4 pt-3.5 pb-3 border-b flex items-center justify-between gap-2"
          style={{
            backgroundColor: 'var(--bg-mantle)',
            borderColor: 'var(--border-hairline)',
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className="h-7 w-7 rounded-xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--festival-points-bg, #8aadf4)',
                color: 'var(--festival-points-text, #181926)',
              }}
            >
              <Sparkles className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0">
              <p className="font-display text-sm font-semibold leading-tight truncate">
                Your Gift Days
              </p>
              <p className="text-[11px] font-mono-tabular" style={{ color: 'var(--text-muted)' }}>
                {warmthPoints} warmth points
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close gift activity"
            className="h-7 w-7 rounded-lg flex items-center justify-center cursor-pointer transition-colors hover:opacity-80 shrink-0"
            style={{
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-secondary)',
            }}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="p-3.5 space-y-3">
          {/* Summary mini-cards */}
          <div className="grid grid-cols-3 gap-2">
            {[
              {
                label: 'Gift Days',
                value: barsStats.uniqueDays,
                icon: CalendarDays,
                tint: 'var(--accent)',
              },
              {
                label: 'Streak',
                value: `${barsStats.streak}d`,
                icon: Flame,
                tint: 'var(--warm)',
              },
              {
                label: 'Gifts Made',
                value: barsStats.totalGifts,
                icon: Gift,
                tint: 'var(--info)',
              },
            ].map(({ label, value, icon: Icon, tint }) => (
              <div
                key={label}
                className="rounded-xl border px-2 py-2 text-center"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                <div className="flex items-center justify-center gap-1 mb-0.5">
                  <Icon className="h-3 w-3 shrink-0" style={{ color: tint }} />
                  <span className="font-mono-tabular text-sm font-bold leading-none">
                    {loading ? '–' : value}
                  </span>
                </div>
                <p className="text-[10px] font-medium" style={{ color: 'var(--text-muted)' }}>
                  {label}
                </p>
              </div>
            ))}
          </div>

          {/* Graph card */}
          <div
            className="rounded-xl border p-3 space-y-2.5"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-hairline)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                {loading
                  ? 'Loading your cozy graph…'
                  : activeDay
                    ? `${activeDay.label} · ${activeDay.count} ${activeDay.count === 1 ? 'gift' : 'gifts'}`
                    : 'Gift activity'}
              </p>

              <div
                className="inline-flex rounded-lg p-0.5 border shrink-0"
                style={{
                  backgroundColor: 'var(--bg-mantle)',
                  borderColor: 'var(--border-hairline)',
                }}
              >
                {(
                  [
                    ['bars', '14d'],
                    ['dots', '28d'],
                  ] as const
                ).map(([mode, label]) => {
                  const selected = viewMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => {
                        setViewMode(mode);
                        setSelectedDayKey(null);
                      }}
                      className="px-2 py-0.5 text-[10px] font-semibold rounded-md transition-colors cursor-pointer"
                      style={{
                        backgroundColor: selected ? 'var(--accent)' : 'transparent',
                        color: selected ? 'var(--accent-contrast)' : 'var(--text-muted)',
                      }}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {error ? (
              <p className="text-xs py-6 text-center" style={{ color: 'var(--text-muted)' }}>
                Could not load your gift history right now.
              </p>
            ) : loading ? (
              <div className="h-[88px] flex items-end gap-1.5 px-0.5 pt-2">
                {Array.from({ length: 14 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="flex-1 rounded-full animate-pulse"
                    style={{
                      height: `${24 + ((idx * 17) % 44)}%`,
                      backgroundColor: 'var(--bg-elevated)',
                    }}
                  />
                ))}
              </div>
            ) : viewMode === 'bars' ? (
              <div className="space-y-1.5">
                <div className="h-[88px] flex items-end justify-between gap-1 pt-3 px-0.5">
                  {barsStats.days.map((day, idx) => {
                    const active = activeDay?.key === day.key;
                    const heightPct =
                      day.count === 0 ? 10 : Math.max(26, Math.round((day.count / barsStats.maxCount) * 100));
                    return (
                      <button
                        key={day.key}
                        type="button"
                        onMouseEnter={() => setSelectedDayKey(day.key)}
                        onFocus={() => setSelectedDayKey(day.key)}
                        onClick={() => setSelectedDayKey(day.key)}
                        aria-label={`${day.label}: ${day.count} ${day.count === 1 ? 'gift' : 'gifts'}`}
                        className="group relative flex-1 h-full flex flex-col items-center justify-end cursor-pointer focus:outline-none"
                      >
                        {day.count > 0 && (
                          <span
                            className="mb-1 h-1.5 w-1.5 rounded-full transition-transform group-hover:scale-125"
                            style={{
                              backgroundColor: active ? 'var(--warm)' : 'var(--accent)',
                            }}
                            aria-hidden="true"
                          />
                        )}
                        <span
                          className="animate-gift-bar w-full max-w-[14px] rounded-full transition-all"
                          style={{
                            height: `${heightPct}%`,
                            animationDelay: `${idx * 18}ms`,
                            backgroundColor:
                              day.count > 0
                                ? active
                                  ? 'var(--warm)'
                                  : 'var(--accent)'
                                : day.isToday
                                  ? 'var(--border-strong)'
                                  : 'var(--border-hairline)',
                            boxShadow: active && day.count > 0 ? '0 0 0 2px var(--bg-elevated), 0 0 0 3.5px var(--warm)' : 'none',
                          }}
                        />
                      </button>
                    );
                  })}
                </div>
                <div className="flex items-center justify-between gap-1 px-0.5">
                  {barsStats.days.map((day) => (
                    <span
                      key={day.key}
                      className="flex-1 text-center text-[9px] font-medium leading-none"
                      style={{
                        color: day.isToday
                          ? 'var(--accent)'
                          : day.count > 0
                            ? 'var(--text-primary)'
                            : 'var(--text-muted)',
                      }}
                    >
                      {day.isToday ? '★' : day.weekday}
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-7 gap-1.5 pt-0.5">
                {monthStats.days.map((day) => {
                  const active = activeDay?.key === day.key;
                  const intensity =
                    day.count === 0
                      ? 0
                      : day.count === 1
                        ? 0.45
                        : day.count === 2
                          ? 0.72
                          : 1;
                  return (
                    <button
                      key={day.key}
                      type="button"
                      onMouseEnter={() => setSelectedDayKey(day.key)}
                      onFocus={() => setSelectedDayKey(day.key)}
                      onClick={() => setSelectedDayKey(day.key)}
                      aria-label={`${day.label}: ${day.count} ${day.count === 1 ? 'gift' : 'gifts'}`}
                      className="aspect-square rounded-lg border flex items-center justify-center text-[10px] font-mono-tabular font-semibold transition-transform hover:scale-105 cursor-pointer"
                      style={{
                        backgroundColor:
                          intensity === 0
                            ? 'var(--bg-mantle)'
                            : `color-mix(in srgb, var(--accent) ${Math.round(intensity * 100)}%, var(--bg-mantle))`,
                        borderColor: active
                          ? 'var(--warm)'
                          : day.isToday
                            ? 'var(--accent)'
                            : 'var(--border-hairline)',
                        color: intensity >= 0.7 ? 'var(--accent-contrast)' : 'var(--text-primary)',
                      }}
                    >
                      {day.dayNum}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <p className="text-[11px] text-center leading-snug" style={{ color: 'var(--text-secondary)' }}>
            {moodMessage}
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCreateGift}
              className="btn-mauve flex-1 py-1.5 px-3 rounded-xl text-xs font-semibold cursor-pointer transition-opacity hover:opacity-90"
            >
              Craft a Gift
            </button>
            <button
              type="button"
              onClick={onViewGifts}
              className="flex-1 py-1.5 px-3 rounded-xl text-xs font-semibold border cursor-pointer transition-colors hover:border-[var(--accent)]"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-hairline)',
                color: 'var(--text-primary)',
              }}
            >
              View Gifts
            </button>
          </div>
        </div>

        {/* Subtle pull-tab handle — drag up to tuck the card back under the badge */}
        <div
          onPointerDown={handleHandlePointerDown}
          onPointerMove={handleHandlePointerMove}
          onPointerUp={handleHandlePointerUp}
          onPointerCancel={handleHandlePointerUp}
          title="Drag up to close"
          className="flex items-center justify-center py-2 cursor-grab active:cursor-grabbing touch-none"
        >
          <span
            className="h-1 w-10 rounded-full"
            style={{ backgroundColor: 'var(--border-strong)' }}
            aria-hidden="true"
          />
        </div>
      </div>
    </>
  );
}
