import { useCallback, useEffect, useState, type RefObject } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react';

interface ScrollBarControlProps {
  targetRef: RefObject<HTMLElement | null>;
  orientation?: 'horizontal' | 'vertical';
  label?: string;
  step?: number;
  compact?: boolean;
  refreshKey?: string | number | boolean | null;
  onStep?: () => void;
  className?: string;
  style?: React.CSSProperties;
}

export function ScrollBarControl({
  targetRef,
  orientation = 'horizontal',
  label = 'items',
  step,
  compact = false,
  refreshKey,
  onStep,
  className = '',
  style,
}: ScrollBarControlProps) {
  const isHorizontal = orientation === 'horizontal';
  const scrollStep = step ?? (isHorizontal ? 280 : 140);

  const [scrollState, setScrollState] = useState({
    ratio: 0,
    thumbPct: 100,
    canScroll: false,
  });

  const measure = useCallback(() => {
    const el = targetRef.current;
    if (!el) {
      setScrollState((prev) =>
        prev.canScroll ? { ratio: 0, thumbPct: 100, canScroll: false } : prev,
      );
      return;
    }

    const total = isHorizontal ? el.scrollWidth : el.scrollHeight;
    const visible = isHorizontal ? el.clientWidth : el.clientHeight;
    const offset = isHorizontal ? el.scrollLeft : el.scrollTop;
    const max = total - visible;

    if (max <= 4 || visible <= 0) {
      setScrollState((prev) =>
        prev.canScroll ? { ratio: 0, thumbPct: 100, canScroll: false } : prev,
      );
      return;
    }

    const thumbPct = Math.max(18, Math.min(90, (visible / total) * 100));
    const ratio = Math.max(0, Math.min(1, offset / max));
    setScrollState({ ratio, thumbPct, canScroll: true });
  }, [isHorizontal, targetRef]);

  useEffect(() => {
    const el = targetRef.current;
    const rafId = window.requestAnimationFrame(measure);
    if (!el) {
      return () => window.cancelAnimationFrame(rafId);
    }

    el.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', measure);

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => measure());
      resizeObserver.observe(el);
      if (el.firstElementChild) {
        resizeObserver.observe(el.firstElementChild);
      }
    }

    let mutationObserver: MutationObserver | null = null;
    if (typeof MutationObserver !== 'undefined') {
      mutationObserver = new MutationObserver(() => {
        if (resizeObserver && el.firstElementChild) {
          resizeObserver.observe(el.firstElementChild);
        }
        measure();
      });
      mutationObserver.observe(el, { childList: true, subtree: false });
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      el.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
    };
  }, [measure, refreshKey, targetRef]);

  if (!scrollState.canScroll) return null;

  const scrollByDelta = (dir: -1 | 1) => {
    const el = targetRef.current;
    if (!el) return;
    if (isHorizontal) {
      el.scrollBy({ left: dir * scrollStep, behavior: 'smooth' });
    } else {
      el.scrollBy({ top: dir * scrollStep, behavior: 'smooth' });
    }
    onStep?.();
  };

  const scrollToPct = (pct: number, smooth: boolean) => {
    const el = targetRef.current;
    if (!el) return;
    const clamped = Math.max(0, Math.min(1, pct));
    const max = isHorizontal
      ? el.scrollWidth - el.clientWidth
      : el.scrollHeight - el.clientHeight;
    if (max <= 0) return;
    if (isHorizontal) {
      if (smooth) {
        el.scrollTo({ left: clamped * max, behavior: 'smooth' });
      } else {
        el.scrollLeft = clamped * max;
      }
    } else {
      if (smooth) {
        el.scrollTo({ top: clamped * max, behavior: 'smooth' });
      } else {
        el.scrollTop = clamped * max;
      }
    }
  };

  const PrevIcon = isHorizontal ? ChevronLeft : ChevronUp;
  const NextIcon = isHorizontal ? ChevronRight : ChevronDown;
  const trackWidthClass = compact ? 'w-32 sm:w-44' : 'w-48 sm:w-64';

  return (
    <div
      className={`flex items-center justify-center gap-2 pt-0.5 ${className}`}
      style={style}
    >
      <button
        type="button"
        onClick={() => scrollByDelta(-1)}
        className="p-1 rounded-full border cursor-pointer opacity-75 hover:opacity-100 transition-opacity shrink-0"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
          color: 'var(--text-secondary)',
        }}
        aria-label={`Scroll ${label} ${isHorizontal ? 'left' : 'up'}`}
      >
        <PrevIcon className="h-3.5 w-3.5" />
      </button>

      <div
        role="slider"
        tabIndex={0}
        aria-label={`Scroll ${label} ${isHorizontal ? 'horizontally' : 'vertically'}`}
        aria-orientation={isHorizontal ? 'horizontal' : 'vertical'}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(scrollState.ratio * 100)}
        className={`relative h-2.5 ${trackWidthClass} rounded-full border cursor-pointer overflow-hidden`}
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
        }}
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const pct = (e.clientX - rect.left) / rect.width;
          scrollToPct(pct, true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
            e.preventDefault();
            scrollByDelta(-1);
          } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
            e.preventDefault();
            scrollByDelta(1);
          }
        }}
        onPointerDown={(e) => {
          const track = e.currentTarget;
          const rect = track.getBoundingClientRect();
          track.setPointerCapture(e.pointerId);
          const moveTo = (clientX: number) => {
            const pct = (clientX - rect.left) / rect.width;
            scrollToPct(pct, false);
          };
          moveTo(e.clientX);
          const onMove = (ev: PointerEvent) => moveTo(ev.clientX);
          const onUp = () => {
            track.removeEventListener('pointermove', onMove);
            track.removeEventListener('pointerup', onUp);
            track.removeEventListener('pointercancel', onUp);
          };
          track.addEventListener('pointermove', onMove);
          track.addEventListener('pointerup', onUp);
          track.addEventListener('pointercancel', onUp);
        }}
      >
        <div
          className="absolute top-0 bottom-0 rounded-full transition-[left] duration-75"
          style={{
            width: `${scrollState.thumbPct}%`,
            left: `${scrollState.ratio * (100 - scrollState.thumbPct)}%`,
            backgroundColor: 'var(--accent)',
          }}
        />
      </div>

      <button
        type="button"
        onClick={() => scrollByDelta(1)}
        className="p-1 rounded-full border cursor-pointer opacity-75 hover:opacity-100 transition-opacity shrink-0"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-hairline)',
          color: 'var(--text-secondary)',
        }}
        aria-label={`Scroll ${label} ${isHorizontal ? 'right' : 'down'}`}
      >
        <NextIcon className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
