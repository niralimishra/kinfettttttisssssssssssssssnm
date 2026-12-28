/**
 * Synthesizes soft, cute music-box & marimba chimes for gift interactions.
 * 100% procedural Web Audio API — zero external sound files.
 */

export type CozyChimeKind = 'wrap' | 'unwrap' | 'place' | 'select' | 'move' | 'prepared';

let sharedCtx: AudioContext | null = null;
let lastMoveTick = 0;

function getAudioContext(): AudioContext | null {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedCtx || sharedCtx.state === 'closed') {
      sharedCtx = new AudioCtx();
    }
    if (sharedCtx.state === 'suspended') {
      void sharedCtx.resume().catch(() => undefined);
    }
    return sharedCtx;
  } catch {
    return null;
  }
}

export function playCozyChime(kind: CozyChimeKind = 'wrap'): void {
  try {
    const nowMs = performance.now();
    if (kind === 'move' && nowMs - lastMoveTick < 75) return;
    if (kind === 'move') lastMoveTick = nowMs;

    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (kind === 'select') {
      // Cute bubbly two-note celesta pop ("boop-ding!")
      const pairs: Array<{ from: number; to: number; offset: number; dur: number; vol: number }> = [
        { from: 560, to: 740, offset: 0, dur: 0.12, vol: 0.055 },
        { from: 988, to: 1175, offset: 0.065, dur: 0.22, vol: 0.042 },
      ];
      pairs.forEach(({ from, to, offset, dur, vol }) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(from, now + offset);
        osc.frequency.exponentialRampToValueAtTime(to, now + offset + dur * 0.55);

        gain.gain.setValueAtTime(0.0001, now + offset);
        gain.gain.exponentialRampToValueAtTime(vol, now + offset + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + dur);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + dur + 0.04);
      });
      return;
    }

    if (kind === 'move') {
      // Gentle soft wooden tap
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(420, now);
      osc.frequency.exponentialRampToValueAtTime(520, now + 0.04);

      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.025, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.075);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.09);
      return;
    }

    const notes =
      kind === 'wrap'
        ? [523.25, 659.25, 783.99, 1046.5]
        : kind === 'unwrap'
          ? [392.0, 523.25, 659.25, 987.77]
          : kind === 'prepared'
            ? [659.25, 783.99, 1046.5, 1318.5]
            : [587.33, 880.0];

    const step = kind === 'place' ? 0.055 : kind === 'prepared' ? 0.065 : 0.085;
    const peak = kind === 'place' ? 0.048 : kind === 'prepared' ? 0.052 : 0.07;
    const decay = kind === 'place' ? 0.28 : kind === 'prepared' ? 0.55 : 0.75;

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = kind === 'prepared' ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * step);

      gain.gain.setValueAtTime(0.0001, now + idx * step);
      gain.gain.exponentialRampToValueAtTime(peak, now + idx * step + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * step + decay);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * step);
      osc.stop(now + idx * step + decay + 0.06);
    });
  } catch {
    // audio optional
  }
}
