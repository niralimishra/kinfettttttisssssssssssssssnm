import { useRef, useState } from 'react';
import { Calendar, Check, ChevronDown, RefreshCw, Sparkles } from 'lucide-react';
import { useFestival } from '../../contexts/FestivalContext';
import {
  REGION_OPTIONS,
  formatCountdownLabel,
  type FestivalUserPreference,
} from '../../shared/festivals';
import { FESTIVAL_THEMES, FESTIVAL_THEME_ORDER } from './themes';
import { ScrollBarControl } from '../../components/ScrollBarControl';

export function FestivalThemeSelector() {
  const {
    preference,
    setPreference,
    region,
    setRegion,
    activeTheme,
    activeThemeId,
    activePhase,
    detectedFestival,
    apiState,
    refreshing,
    refreshFestivals,
  } = useFestival();
  const [open, setOpen] = useState(false);
  const listScrollRef = useRef<HTMLDivElement | null>(null);

  const indicatorLabel = (() => {
    if (preference === 'default') return 'Default theme';
    if (preference !== 'auto') return `${activeTheme.shortLabel} Theme`;
    if (detectedFestival && activePhase !== 'none') {
      if (detectedFestival.isOngoing) return `${detectedFestival.badgeLabel}`;
      if (detectedFestival.daysRemaining > 0) {
        return `${detectedFestival.name} · ${detectedFestival.daysRemaining}d`;
      }
      return `${detectedFestival.name}`;
    }
    return 'Auto Theme';
  })();

  const sourceLabel = (() => {
    const status = apiState?.sourceStatus;
    if (!status) return 'Syncing calendar…';
    if (status.googleCalendarApi === 'connected') return 'Google Calendar API (IST)';
    if (status.googleCalendarIcs === 'connected') return 'Google Calendar live feed (IST)';
    if (status.panchangApi === 'connected') return 'Holiday API + Lunar DB (IST)';
    return 'Curated Lunar/Panchang DB (IST)';
  })();

  const handleSelect = (next: FestivalUserPreference) => {
    setPreference(next);
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="h-9 px-2.5 sm:px-3 rounded-lg border flex items-center gap-1.5 text-xs font-medium transition-colors hover:opacity-90 cursor-pointer whitespace-nowrap shrink-0"
        style={{
          borderColor: 'var(--border-strong)',
          backgroundColor: 'var(--bg-elevated)',
          color: 'var(--text-primary)',
        }}
        aria-label="Festival theme selector"
        aria-expanded={open}
        title="Festival theme & calendar settings"
      >
        {activeTheme.badgeIcon && activeThemeId !== 'default' ? (
          <span aria-hidden="true" className="text-sm leading-none">
            {activeTheme.badgeIcon}
          </span>
        ) : (
          <Sparkles className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
        )}
        <span className="hidden lg:inline max-w-[140px] truncate">{indicatorLabel}</span>
        <ChevronDown className="h-3 w-3 opacity-60 shrink-0" />
      </button>

      {open && (
        <>
          <div
            className="fixed inset-0 z-30"
            onClick={() => setOpen(false)}
            aria-hidden="true"
          />
          <div
            className="absolute right-0 top-12 z-40 w-[300px] sm:w-[320px] rounded-2xl border shadow-2xl overflow-hidden"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            {/* Header with live calendar status */}
            <div
              className="px-4 py-3 border-b flex items-start justify-between gap-2"
              style={{ borderColor: 'var(--border-hairline)' }}
            >
              <div className="min-w-0">
                <p className="text-sm font-semibold flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                  <span>Festival Themes</span>
                </p>
                <p className="text-[11px] mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
                  {sourceLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={refreshFestivals}
                disabled={refreshing}
                className="p-1.5 rounded-lg border cursor-pointer disabled:opacity-50"
                style={{
                  borderColor: 'var(--border-hairline)',
                  backgroundColor: 'var(--bg-mantle)',
                  color: 'var(--text-secondary)',
                }}
                title="Refresh festival calendar"
                aria-label="Refresh festival calendar"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {/* Automatic & Default options */}
            <div className="p-2 border-b space-y-1" style={{ borderColor: 'var(--border-hairline)' }}>
              <button
                type="button"
                onClick={() => handleSelect('auto')}
                className="w-full px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-left text-xs transition-colors cursor-pointer"
                style={{
                  backgroundColor: preference === 'auto' ? 'var(--bg-surface)' : 'transparent',
                }}
              >
                <div className="min-w-0">
                  <p className="font-semibold">Automatic (Recommended)</p>
                  <p className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                    {detectedFestival
                      ? `${detectedFestival.name} · ${formatCountdownLabel(detectedFestival)}`
                      : 'Switches automatically for Indian festivals'}
                  </p>
                </div>
                {preference === 'auto' && (
                  <Check className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
                )}
              </button>

              <button
                type="button"
                onClick={() => handleSelect('default')}
                className="w-full px-3 py-2 rounded-xl flex items-center justify-between gap-2 text-left text-xs transition-colors cursor-pointer"
                style={{
                  backgroundColor: preference === 'default' ? 'var(--bg-surface)' : 'transparent',
                }}
              >
                <div className="flex items-center gap-2.5">
                  <span className="flex -space-x-1" aria-hidden="true">
                    {FESTIVAL_THEMES.default.swatchColors.map((hex) => (
                      <span
                        key={hex}
                        className="h-3.5 w-3.5 rounded-full border border-black/15"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </span>
                  <span className="font-medium">Default Theme</span>
                </div>
                {preference === 'default' && (
                  <Check className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
                )}
              </button>
            </div>

            {/* Regional Preference */}
            <div className="px-3 py-2.5 border-b" style={{ borderColor: 'var(--border-hairline)' }}>
              <label
                htmlFor="festival-region-select"
                className="block text-[11px] font-medium mb-1"
                style={{ color: 'var(--text-muted)' }}
              >
                Regional priority (overlapping festivals)
              </label>
              <select
                id="festival-region-select"
                value={region}
                onChange={(e) => setRegion(e.target.value as typeof region)}
                className="w-full rounded-lg border px-2.5 py-1.5 text-xs outline-none cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-mantle)',
                  borderColor: 'var(--border-hairline)',
                  color: 'var(--text-primary)',
                }}
              >
                {REGION_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Available Festival Themes */}
            <div
              ref={listScrollRef}
              className="p-2 max-h-60 overflow-y-auto space-y-0.5 scroll-smooth [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              <p
                className="px-2.5 py-1 text-[10px] uppercase tracking-wider font-semibold"
                style={{ color: 'var(--text-muted)' }}
              >
                Preview festival themes
              </p>
              {FESTIVAL_THEME_ORDER.map((id) => {
                const cfg = FESTIVAL_THEMES[id];
                const isSelected = preference === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleSelect(id)}
                    className="w-full px-2.5 py-2 rounded-xl flex items-center justify-between gap-2 text-left text-xs transition-colors cursor-pointer"
                    style={{
                      backgroundColor: isSelected ? 'var(--bg-surface)' : 'transparent',
                    }}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="flex -space-x-1 shrink-0" aria-hidden="true">
                        {cfg.swatchColors.map((hex) => (
                          <span
                            key={hex}
                            className="h-3.5 w-3.5 rounded-full border border-black/15"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </span>
                      <span className="truncate font-medium">
                        <span className="mr-1" aria-hidden="true">{cfg.badgeIcon}</span>
                        {cfg.name}
                      </span>
                    </div>
                    {isSelected && (
                      <Check className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                    )}
                  </button>
                );
              })}
            </div>
            <ScrollBarControl
              targetRef={listScrollRef}
              orientation="vertical"
              label="festival themes"
              compact
              step={120}
              refreshKey={open}
              className="py-1.5 border-t"
              style={{ borderColor: 'var(--border-hairline)' }}
            />
          </div>
        </>
      )}
    </div>
  );
}
