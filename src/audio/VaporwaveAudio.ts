export type AudioCueId =
  | 'ambient_pad'
  | 'key_click'
  | 'cmd_enter'
  | 'cmd_error'
  | 'cam_whoosh'
  | 'ui_tick';

const CHORD_FMAJ7 = [174.61, 220.0, 261.63, 329.63];
const CHORD_EM7 = [164.81, 196.0, 246.94, 293.66];

function dbToGain(db: number): number {
  return Math.pow(10, db / 20);
}

interface PadVoice {
  oscTri: OscillatorNode;
  oscSine: OscillatorNode;
  gain: GainNode;
}

interface ActivePadGraph {
  voices: PadVoice[];
  filter: BiquadFilterNode;
  lfo: OscillatorNode;
  lfoGain: GainNode;
  masterGain: GainNode;
  chordTimerId: number;
}

/**
 * 100% procedural Web Audio API soundscape for lindell.me.
 * Starts muted by default; lazily unlocks AudioContext on `[AUDIO]` user gesture
 * and synthesizes the ambient vaporwave pad + 5 retro-computer micro-SFX cues.
 */
export class VaporwaveAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private whiteNoiseBuffer: AudioBuffer | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;
  private padGraph: ActivePadGraph | null = null;

  private enabled = false;
  private disposed = false;
  private lastUiTickMs = 0;

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(next: boolean): boolean {
    if (this.disposed) return false;
    if (next === this.enabled) return this.enabled;

    this.enabled = next;
    if (next) {
      this.unlockAndStart();
    } else {
      this.muteAndSuspend();
    }
    return this.enabled;
  }

  public toggle(): boolean {
    return this.setEnabled(!this.enabled);
  }

  private ensureContext(): AudioContext | null {
    if (this.disposed) return null;
    if (this.ctx) return this.ctx;

    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;

    try {
      const ctx = new Ctor();
      const master = ctx.createGain();
      master.gain.setValueAtTime(1.0, ctx.currentTime);
      master.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = master;
      this.whiteNoiseBuffer = this.buildWhiteNoiseBuffer(ctx, 0.04);
      this.pinkNoiseBuffer = this.buildPinkNoiseBuffer(ctx, 0.5);
      return ctx;
    } catch {
      return null;
    }
  }

  private buildWhiteNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private buildPinkNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const length = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    // Paul Kellet's refined pink-noise filter
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
      data[i] = Math.max(-1, Math.min(1, pink));
    }
    return buffer;
  }

  private unlockAndStart(): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    try {
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      this.masterGain.gain.cancelScheduledValues(ctx.currentTime);
      this.masterGain.gain.setTargetAtTime(1.0, ctx.currentTime, 0.02);
      this.startAmbientPad();
      this.playUiTick(true);
    } catch {
      // Ignore audio backend errors in restricted environments
    }
  }

  private muteAndSuspend(): void {
    this.stopAmbientPad();
    if (!this.ctx || !this.masterGain) return;
    try {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0.0, now, 0.015);
      if (this.ctx.state === 'running') {
        void this.ctx.suspend().catch(() => {});
      }
    } catch {
      // Ignore suspend errors
    }
  }

  private startAmbientPad(): void {
    if (!this.ctx || !this.masterGain || this.padGraph) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;

    const padMaster = ctx.createGain();
    const targetPadGain = dbToGain(-24); // -24 dBFS ambient floor
    padMaster.gain.setValueAtTime(0.0001, now);
    padMaster.gain.exponentialRampToValueAtTime(targetPadGain, now + 0.65);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(450, now);
    filter.Q.setValueAtTime(1.2, now);

    // Slow LFO sweeping low-pass cutoff cleanly between 220Hz and 680Hz (450 +- 230)
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(0.11, now);
    const lfoGain = ctx.createGain();
    lfoGain.gain.setValueAtTime(230, now);
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    lfo.start(now);

    filter.connect(padMaster);
    padMaster.connect(this.masterGain);

    const voices: PadVoice[] = CHORD_FMAJ7.map((freq, idx) => {
      const voiceGain = ctx.createGain();
      voiceGain.gain.setValueAtTime(0.22, now);

      const oscTri = ctx.createOscillator();
      oscTri.type = 'triangle';
      oscTri.frequency.setValueAtTime(freq, now);
      oscTri.detune.setValueAtTime(-5 - idx * 0.8, now);

      const oscSine = ctx.createOscillator();
      oscSine.type = 'sine';
      oscSine.frequency.setValueAtTime(freq, now);
      oscSine.detune.setValueAtTime(5 + idx * 0.8, now);

      oscTri.connect(voiceGain);
      oscSine.connect(voiceGain);
      voiceGain.connect(filter);

      oscTri.start(now);
      oscSine.start(now);

      return { oscTri, oscSine, gain: voiceGain };
    });

    let useEm7 = false;
    const chordTimerId = window.setInterval(() => {
      if (this.disposed || !this.enabled || !this.ctx || !this.padGraph) return;
      useEm7 = !useEm7;
      const chord = useEm7 ? CHORD_EM7 : CHORD_FMAJ7;
      const t = this.ctx.currentTime;
      for (let i = 0; i < voices.length; i++) {
        voices[i].oscTri.frequency.setTargetAtTime(chord[i], t, 0.35);
        voices[i].oscSine.frequency.setTargetAtTime(chord[i], t, 0.35);
      }
    }, 4200);

    this.padGraph = {
      voices,
      filter,
      lfo,
      lfoGain,
      masterGain: padMaster,
      chordTimerId,
    };
  }

  private stopAmbientPad(): void {
    const graph = this.padGraph;
    if (!graph) return;
    this.padGraph = null;
    window.clearInterval(graph.chordTimerId);

    try {
      graph.lfo.stop();
      graph.lfo.disconnect();
      graph.lfoGain.disconnect();
      for (const v of graph.voices) {
        v.oscTri.stop();
        v.oscSine.stop();
        v.oscTri.disconnect();
        v.oscSine.disconnect();
        v.gain.disconnect();
      }
      graph.filter.disconnect();
      graph.masterGain.disconnect();
    } catch {
      // Ignore already-stopped nodes
    }
  }

  public playKeyClick(): void {
    if (!this.enabled || this.disposed) return;
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || !this.whiteNoiseBuffer) return;

    try {
      const now = ctx.currentTime;
      const jitter = 0.94 + Math.random() * 0.12; // +/- 6% pitch jitter
      const peak = dbToGain(-14);

      const noise = ctx.createBufferSource();
      noise.buffer = this.whiteNoiseBuffer;

      const bandpass = ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.setValueAtTime(2100 * jitter, now);
      bandpass.Q.setValueAtTime(3.0, now);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(peak, now + 0.002);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.028);

      // Subtle woody body thock
      const thock = ctx.createOscillator();
      thock.type = 'triangle';
      thock.frequency.setValueAtTime(320 * jitter, now);
      thock.frequency.exponentialRampToValueAtTime(140 * jitter, now + 0.024);

      const thockGain = ctx.createGain();
      thockGain.gain.setValueAtTime(peak * 0.45, now);
      thockGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.025);

      noise.connect(bandpass);
      bandpass.connect(env);
      env.connect(this.masterGain);

      thock.connect(thockGain);
      thockGain.connect(this.masterGain);

      noise.start(now);
      noise.stop(now + 0.032);
      thock.start(now);
      thock.stop(now + 0.028);
    } catch {
      // Ignore synthesis errors
    }
  }

  public playCmdEnter(): void {
    if (!this.enabled || this.disposed) return;
    const ctx = this.ctx;
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;
      const peak = dbToGain(-12);

      const sine = ctx.createOscillator();
      sine.type = 'sine';
      sine.frequency.setValueAtTime(520, now);
      sine.frequency.setValueAtTime(780, now + 0.032);

      const square = ctx.createOscillator();
      square.type = 'square';
      square.frequency.setValueAtTime(520, now);
      square.frequency.setValueAtTime(780, now + 0.032);

      const sqGain = ctx.createGain();
      sqGain.gain.setValueAtTime(0.18, now);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(peak, now + 0.004);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);

      sine.connect(env);
      square.connect(sqGain);
      sqGain.connect(env);
      env.connect(this.masterGain);

      sine.start(now);
      square.start(now);
      sine.stop(now + 0.075);
      square.stop(now + 0.075);
    } catch {
      // Ignore synthesis errors
    }
  }

  public playCmdError(): void {
    if (!this.enabled || this.disposed) return;
    const ctx = this.ctx;
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;
      const peak = dbToGain(-14);

      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(190, now);
      osc.frequency.linearRampToValueAtTime(145, now + 0.1);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(620, now);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(peak, now + 0.006);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

      osc.connect(filter);
      filter.connect(env);
      env.connect(this.masterGain);

      osc.start(now);
      osc.stop(now + 0.115);
    } catch {
      // Ignore synthesis errors
    }
  }

  public playCamWhoosh(): void {
    if (!this.enabled || this.disposed) return;
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || !this.pinkNoiseBuffer) return;

    try {
      const now = ctx.currentTime;
      const peak = dbToGain(-16);

      const noise = ctx.createBufferSource();
      noise.buffer = this.pinkNoiseBuffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.setValueAtTime(1.8, now);
      filter.frequency.setValueAtTime(240, now);
      filter.frequency.exponentialRampToValueAtTime(1500, now + 0.18);
      filter.frequency.exponentialRampToValueAtTime(280, now + 0.45);

      const noiseEnv = ctx.createGain();
      noiseEnv.gain.setValueAtTime(0.0001, now);
      noiseEnv.gain.linearRampToValueAtTime(peak, now + 0.12);
      noiseEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);

      const sub = ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(92, now);
      sub.frequency.exponentialRampToValueAtTime(145, now + 0.16);
      sub.frequency.exponentialRampToValueAtTime(72, now + 0.45);

      const subEnv = ctx.createGain();
      subEnv.gain.setValueAtTime(0.0001, now);
      subEnv.gain.linearRampToValueAtTime(peak * 0.55, now + 0.09);
      subEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);

      noise.connect(filter);
      filter.connect(noiseEnv);
      noiseEnv.connect(this.masterGain);

      sub.connect(subEnv);
      subEnv.connect(this.masterGain);

      noise.start(now);
      noise.stop(now + 0.46);
      sub.start(now);
      sub.stop(now + 0.46);
    } catch {
      // Ignore synthesis errors
    }
  }

  public playUiTick(force = false): void {
    if (!this.enabled || this.disposed) return;
    const nowMs = performance.now();
    if (!force && nowMs - this.lastUiTickMs < 45) return;
    this.lastUiTickMs = nowMs;

    const ctx = this.ctx;
    if (!ctx || !this.masterGain) return;

    try {
      const now = ctx.currentTime;
      const peak = dbToGain(-16);

      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1200, now);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(peak, now + 0.002);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.02);

      osc.connect(env);
      env.connect(this.masterGain);

      osc.start(now);
      osc.stop(now + 0.024);
    } catch {
      // Ignore synthesis errors
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.enabled = false;
    this.stopAmbientPad();

    if (this.masterGain) {
      try {
        this.masterGain.disconnect();
      } catch {
        // Ignore
      }
      this.masterGain = null;
    }

    if (this.ctx) {
      const closing = this.ctx;
      this.ctx = null;
      void closing.close().catch(() => {});
    }

    this.whiteNoiseBuffer = null;
    this.pinkNoiseBuffer = null;
  }
}
