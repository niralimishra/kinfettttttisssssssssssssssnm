import { Calendar, Sparkles } from 'lucide-react';
import { useFestival } from '../../contexts/FestivalContext';
import {
  formatCountdownLabel,
  formatIstDate,
  getPhaseLabel,
} from '../../shared/festivals';
import { FestivalArtwork } from './FestivalDecorations';

export function FestivalHeroBanner() {
  const {
    preference,
    activeTheme,
    activeThemeId,
    activePhase,
    detectedFestival,
    upcomingFestivals,
    setPreference,
    themesEnabled,
  } = useFestival();

  // If user is previewing a festival manually, show that festival's showcase card
  const isManualPreview = preference !== 'auto' && preference !== 'default';
  const featuredFestival = detectedFestival ?? upcomingFestivals[0] ?? null;

  if (!themesEnabled || (!isManualPreview && !featuredFestival)) {
    return null;
  }

  const displayThemeId = isManualPreview ? activeThemeId : featuredFestival!.themeId;
  const displayName = isManualPreview ? activeTheme.name : featuredFestival!.name;
  const displayGreeting = isManualPreview
    ? `${activeTheme.name} Theme Preview`
    : featuredFestival!.greeting;
  const displayDescription = isManualPreview
    ? activeTheme.tagline
    : featuredFestival!.description;
  const displayCountdown = isManualPreview
    ? 'Manual preview'
    : formatCountdownLabel(featuredFestival!);
  const displayDate = isManualPreview
    ? 'Return to Automatic anytime from the navbar'
    : featuredFestival!.isMultiDay
      ? `${formatIstDate(featuredFestival!.startDate)} – ${formatIstDate(featuredFestival!.endDate)}`
      : formatIstDate(featuredFestival!.startDate);
  const displayLunar = isManualPreview ? undefined : featuredFestival!.lunarInfo;
  const displayPhase = isManualPreview
    ? 'Full Festival Theme'
    : getPhaseLabel(featuredFestival!.phase);

  return (
    <section
      className="relative overflow-hidden rounded-3xl border p-6 md:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6 transition-all duration-500"
      style={{
        background: 'var(--festival-hero-gradient)',
        backgroundColor: 'var(--bg-mantle)',
        borderColor: 'var(--border-strong)',
      }}
      aria-label="Festival celebration highlight"
    >
      <div className="space-y-2.5 max-w-2xl relative z-10">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium" style={{ color: 'var(--warm)' }}>
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{displayPhase}</span>
          </span>
          <span aria-hidden="true" className="opacity-50">·</span>
          <span className="font-mono-tabular">{displayCountdown}</span>
        </div>

        <h2 className="font-display text-2xl md:text-3xl font-semibold tracking-tight text-balance">
          {displayGreeting}
        </h2>

        <p className="text-sm md:text-[15px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          {displayDescription}
        </p>

        <div className="pt-1 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
          <span className="inline-flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{displayDate}</span>
          </span>
          {displayLunar && (
            <span>
              <span aria-hidden="true" className="mr-1.5">•</span>
              {displayLunar}
            </span>
          )}
        </div>

        <div className="pt-2 flex flex-wrap items-center gap-2.5">
          {isManualPreview ? (
            <button
              type="button"
              onClick={() => setPreference('auto')}
              className="px-4 py-2 text-xs font-semibold rounded-lg transition-opacity hover:opacity-90 cursor-pointer"
              style={{
                backgroundColor: 'var(--accent)',
                color: 'var(--accent-contrast)',
              }}
            >
              Back to Automatic Theme
            </button>
          ) : (
            preference === 'default' && (
              <button
                type="button"
                onClick={() => setPreference('auto')}
                className="px-4 py-2 text-xs font-semibold rounded-lg transition-opacity hover:opacity-90 cursor-pointer"
                style={{
                  backgroundColor: 'var(--accent)',
                  color: 'var(--accent-contrast)',
                }}
              >
                Enable {displayName} Theme
              </button>
            )
          )}
        </div>
      </div>

      <div className="relative z-10 self-center md:self-auto">
        <FestivalArtwork themeId={displayThemeId} phase={activePhase} />
      </div>
    </section>
  );
}
