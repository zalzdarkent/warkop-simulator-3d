export type DiscreteCueName =
  | 'pickup'
  | 'place_wood'
  | 'clink_glass'
  | 'stove_click'
  | 'cash_chime'
  | 'spill'
  | 'serve_ok'
  | 'serve_bad'
  | 'bell_arrive'
  | 'swap_lpg'
  | 'scoop';

export interface ContinuousAudioCues {
  kettleTemp01: number;
  boilingIntensity01: number;
  pouringFlow01: number;
  scrubbing01: number;
  flameLevel01: number;
  rainIntensity01: number;
}

export interface AudioEngine {
  unlock(): void;
  setMuted(muted: boolean): void;
  updateContinuous(cues: ContinuousAudioCues): void;
  playCue(name: DiscreteCueName): void;
  dispose(): void;
}

export function createAudioEngine(): AudioEngine {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let muted = false;
  let rainGain: GainNode | null = null;
  let boilGain: GainNode | null = null;
  let pourGain: GainNode | null = null;
  let pourFilter: BiquadFilterNode | null = null;
  let whistleGain: GainNode | null = null;
  let whistleOsc: OscillatorNode | null = null;
  let lastCueAt = new Map<DiscreteCueName, number>();

  function createNoiseBuffer(context: AudioContext): AudioBuffer {
    const length = context.sampleRate * 2;
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  function ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.72;
      master.connect(ctx.destination);

      const noise = createNoiseBuffer(ctx);

      // Rain low-pass bed
      const rainSrc = ctx.createBufferSource();
      rainSrc.buffer = noise;
      rainSrc.loop = true;
      const rainFilter = ctx.createBiquadFilter();
      rainFilter.type = 'lowpass';
      rainFilter.frequency.value = 900;
      rainGain = ctx.createGain();
      rainGain.gain.value = 0;
      rainSrc.connect(rainFilter).connect(rainGain).connect(master);
      rainSrc.start();

      // Boiling rumble/bubble bandpass bed
      const boilSrc = ctx.createBufferSource();
      boilSrc.buffer = noise;
      boilSrc.loop = true;
      const boilFilter = ctx.createBiquadFilter();
      boilFilter.type = 'bandpass';
      boilFilter.frequency.value = 620;
      boilFilter.Q.value = 1.4;
      boilGain = ctx.createGain();
      boilGain.gain.value = 0;
      boilSrc.connect(boilFilter).connect(boilGain).connect(master);
      boilSrc.start();

      // Pouring liquid stream
      const pourSrc = ctx.createBufferSource();
      pourSrc.buffer = noise;
      pourSrc.loop = true;
      pourFilter = ctx.createBiquadFilter();
      pourFilter.type = 'bandpass';
      pourFilter.frequency.value = 1100;
      pourFilter.Q.value = 2.2;
      pourGain = ctx.createGain();
      pourGain.gain.value = 0;
      pourSrc.connect(pourFilter).connect(pourGain).connect(master);
      pourSrc.start();

      // Kettle whistle (upper band warning)
      whistleOsc = ctx.createOscillator();
      whistleOsc.type = 'sine';
      whistleOsc.frequency.value = 1480;
      whistleGain = ctx.createGain();
      whistleGain.gain.value = 0;
      whistleOsc.connect(whistleGain).connect(master);
      whistleOsc.start();
    }
    return ctx;
  }

  return {
    unlock() {
      const c = ensureContext();
      if (c && c.state === 'suspended') {
        void c.resume().catch(() => {});
      }
    },

    setMuted(next: boolean) {
      muted = next;
      if (ctx && master) {
        master.gain.setTargetAtTime(muted ? 0 : 0.72, ctx.currentTime, 0.04);
      }
    },

    updateContinuous(cues: ContinuousAudioCues) {
      if (!ctx || muted || ctx.state !== 'running') return;
      const now = ctx.currentTime;
      rainGain?.gain.setTargetAtTime(Math.max(0, Math.min(0.08, cues.rainIntensity01 * 0.06)), now, 0.12);
      boilGain?.gain.setTargetAtTime(Math.max(0, cues.boilingIntensity01 * 0.09 + cues.flameLevel01 * 0.02), now, 0.08);
      const pourVol = Math.max(cues.pouringFlow01 * 0.14, cues.scrubbing01 * 0.11);
      pourGain?.gain.setTargetAtTime(pourVol, now, 0.04);
      if (pourFilter) {
        const freq = cues.scrubbing01 > 0.1 ? 1900 : 950 + cues.pouringFlow01 * 900;
        pourFilter.frequency.setTargetAtTime(freq, now, 0.05);
      }
      const whistle = Math.max(0, (cues.kettleTemp01 - 0.82) / 0.18);
      whistleGain?.gain.setTargetAtTime(whistle * 0.045, now, 0.1);
      whistleOsc?.frequency.setTargetAtTime(1400 + whistle * 340, now, 0.1);
    },

    playCue(name: DiscreteCueName) {
      if (muted || !ctx || !master || ctx.state !== 'running') return;
      const nowMs = performance.now();
      const prev = lastCueAt.get(name) ?? 0;
      if (nowMs - prev < 75) return; // edge-trigger throttle
      lastCueAt.set(name, nowMs);

      const t = ctx.currentTime;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.connect(g).connect(master);

      if (name === 'stove_click') {
        osc.type = 'square';
        osc.frequency.setValueAtTime(1600, t);
        osc.frequency.exponentialRampToValueAtTime(420, t + 0.045);
        g.gain.setValueAtTime(0.09, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
        osc.start(t);
        osc.stop(t + 0.055);
      } else if (name === 'clink_glass') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(2150, t);
        g.gain.setValueAtTime(0.08, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
        osc.start(t);
        osc.stop(t + 0.15);
      } else if (name === 'pickup' || name === 'scoop') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(name === 'scoop' ? 420 : 280, t);
        osc.frequency.exponentialRampToValueAtTime(name === 'scoop' ? 680 : 180, t + 0.07);
        g.gain.setValueAtTime(0.08, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
        osc.start(t);
        osc.stop(t + 0.09);
      } else if (name === 'place_wood' || name === 'swap_lpg') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(name === 'swap_lpg' ? 150 : 195, t);
        osc.frequency.exponentialRampToValueAtTime(75, t + 0.11);
        g.gain.setValueAtTime(0.14, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
        osc.start(t);
        osc.stop(t + 0.13);
      } else if (name === 'cash_chime' || name === 'serve_ok') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(name === 'cash_chime' ? 1046 : 659, t);
        osc.frequency.setValueAtTime(name === 'cash_chime' ? 1318 : 880, t + 0.07);
        g.gain.setValueAtTime(0.09, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
        osc.start(t);
        osc.stop(t + 0.26);
      } else if (name === 'serve_bad' || name === 'spill') {
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(name === 'spill' ? 220 : 260, t);
        osc.frequency.exponentialRampToValueAtTime(110, t + 0.19);
        g.gain.setValueAtTime(0.06, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.21);
        osc.start(t);
        osc.stop(t + 0.22);
      } else {
        // bell_arrive
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1174, t);
        g.gain.setValueAtTime(0.07, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
        osc.start(t);
        osc.stop(t + 0.36);
      }
    },

    dispose() {
      if (ctx) {
        void ctx.close().catch(() => {});
        ctx = null;
      }
      master = null;
      rainGain = null;
      boilGain = null;
      pourGain = null;
      pourFilter = null;
      whistleGain = null;
      whistleOsc = null;
    },
  };
}

