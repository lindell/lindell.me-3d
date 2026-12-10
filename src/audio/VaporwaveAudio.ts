export type AudioCueId =
  | 'ambient_pad'
  | 'key_click'
  | 'cmd_enter'
  | 'cmd_error'
  | 'cam_whoosh'
  | 'ui_tick'
  | 'dial_click'
  | 'ominous_drone'
  | 'ominous_blink_tick'
  | 'ominous_jaw_swell'
  | 'ominous_chomp';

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

interface ActiveTrapGraph {
  masterGain: GainNode;
  droneEnv: GainNode;
  droneFilter: BiquadFilterNode;
  dronePulseGain: GainNode;
  droneLfo: OscillatorNode;
  droneLfoGain: GainNode;
  droneOscs: OscillatorNode[];
  droneVoiceGains: GainNode[];
  transientSources: Set<OscillatorNode | AudioBufferSourceNode>;
  transientNodes: Set<AudioNode>;
}

/**
 * 100% procedural Web Audio API soundscape for lindell.me.
 * Starts muted by default; lazily unlocks AudioContext on speaker dial / audio toggle
 * and synthesizes the ambient vaporwave pad + retro-computer micro-SFX cues.
 */
export class VaporwaveAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private whiteNoiseBuffer: AudioBuffer | null = null;
  private pinkNoiseBuffer: AudioBuffer | null = null;
  private padGraph: ActivePadGraph | null = null;
  private trapGraph: ActiveTrapGraph | null = null;

  private enabled = false;
  private disposed = false;
  private lastUiTickMs = 0;
  private muteSuspendTimerId: number | null = null;

  public isEnabled(): boolean {
    return this.enabled;
  }

  public setEnabled(next: boolean, silent = false): boolean {
    if (this.disposed) return false;
    if (next === this.enabled) {
      if (!next && silent) {
        this.clearMuteSuspendTimer();
        if (this.ctx && this.masterGain) {
          try {
            const now = this.ctx.currentTime;
            this.masterGain.gain.cancelScheduledValues(now);
            this.masterGain.gain.setValueAtTime(0.0, now);
            if (this.ctx.state === 'running' && !this.trapGraph) {
              void this.ctx.suspend().catch(() => {});
            }
          } catch {
            // Ignore suspend errors
          }
        }
      }
      return this.enabled;
    }

    this.enabled = next;
    if (next) {
      this.unlockAndStart(silent);
    } else {
      this.muteAndSuspend(silent);
    }
    return this.enabled;
  }

  public toggle(): boolean {
    return this.setEnabled(!this.enabled);
  }

  private clearMuteSuspendTimer(): void {
    if (this.muteSuspendTimerId !== null) {
      window.clearTimeout(this.muteSuspendTimerId);
      this.muteSuspendTimerId = null;
    }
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
      master.gain.setValueAtTime(this.enabled ? 1.0 : 0.0, ctx.currentTime);
      master.connect(ctx.destination);

      this.ctx = ctx;
      this.masterGain = master;
      this.whiteNoiseBuffer = this.buildWhiteNoiseBuffer(ctx, 0.04);
      this.pinkNoiseBuffer = this.buildPinkNoiseBuffer(ctx, 1.6);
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

  private unlockAndStart(silent = false): void {
    this.clearMuteSuspendTimer();
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    try {
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }
      this.masterGain.gain.cancelScheduledValues(ctx.currentTime);
      this.masterGain.gain.setTargetAtTime(1.0, ctx.currentTime, 0.02);
      this.startAmbientPad();
      if (!silent) {
        this.playDialClick(true);
      }
    } catch {
      // Ignore audio backend errors in restricted environments
    }
  }

  private muteAndSuspend(silent = false): void {
    this.clearMuteSuspendTimer();
    this.stopOminousSequence();
    this.stopAmbientPad();
    if (!this.ctx || !this.masterGain) return;
    try {
      const ctx = this.ctx;
      const now = ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);

      if (silent) {
        this.masterGain.gain.setValueAtTime(0.0, now);
        if (ctx.state === 'running') {
          void ctx.suspend().catch(() => {});
        }
        return;
      }

      // Keep masterGain open long enough for the 32ms OFF detent click to sound crisply,
      // then fade and suspend after the tracked 65ms grace window.
      this.masterGain.gain.setValueAtTime(1.0, now);
      this.masterGain.gain.setTargetAtTime(0.0, now + 0.036, 0.008);
      this.playDialClick(false);

      this.muteSuspendTimerId = window.setTimeout(() => {
        this.muteSuspendTimerId = null;
        if (this.disposed || this.enabled || !this.ctx) return;
        if (this.ctx.state === 'running' && !this.trapGraph) {
          void this.ctx.suspend().catch(() => {});
        }
      }, 65);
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

  /**
   * Tactile mechanical rotary switch detent snap (`32ms`, peak `-11 dBFS`):
   * crisp 2.8kHz bandpass-filtered noise click (`12ms`) + woody/plastic detent body thump.
   */
  public playDialClick(turningOn: boolean): void {
    if (this.disposed) return;
    if (turningOn && !this.enabled) return;
    const ctx = this.ctx;
    if (!ctx || !this.masterGain || !this.whiteNoiseBuffer) return;

    try {
      const now = ctx.currentTime;
      const peak = dbToGain(-11);

      const noise = ctx.createBufferSource();
      noise.buffer = this.whiteNoiseBuffer;

      const bandpass = ctx.createBiquadFilter();
      bandpass.type = 'bandpass';
      bandpass.frequency.setValueAtTime(2800, now);
      bandpass.Q.setValueAtTime(3.2, now);

      const noiseEnv = ctx.createGain();
      noiseEnv.gain.setValueAtTime(0.0001, now);
      noiseEnv.gain.linearRampToValueAtTime(peak * 0.85, now + 0.0015);
      noiseEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.012);

      const thump = ctx.createOscillator();
      thump.type = 'triangle';
      thump.frequency.setValueAtTime(turningOn ? 420 : 260, now);
      thump.frequency.exponentialRampToValueAtTime(turningOn ? 180 : 105, now + 0.028);

      const thumpEnv = ctx.createGain();
      thumpEnv.gain.setValueAtTime(0.0001, now);
      thumpEnv.gain.linearRampToValueAtTime(peak * 0.65, now + 0.002);
      thumpEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);

      noise.connect(bandpass);
      bandpass.connect(noiseEnv);
      noiseEnv.connect(this.masterGain);

      thump.connect(thumpEnv);
      thumpEnv.connect(this.masterGain);

      noise.start(now);
      noise.stop(now + 0.016);
      thump.start(now);
      thump.stop(now + 0.034);
    } catch {
      // Ignore synthesis errors
    }
  }

  private registerTransientTrapNodes(
    graph: ActiveTrapGraph,
    sources: Array<OscillatorNode | AudioBufferSourceNode>,
    nodes: AudioNode[]
  ): void {
    for (const src of sources) {
      graph.transientSources.add(src);
    }
    for (const node of nodes) {
      graph.transientNodes.add(node);
    }
    const lastSource = sources[sources.length - 1];
    if (lastSource) {
      lastSource.onended = () => {
        for (const src of sources) {
          graph.transientSources.delete(src);
          try {
            src.disconnect();
          } catch {
            // Ignore
          }
        }
        for (const node of nodes) {
          graph.transientNodes.delete(node);
          try {
            node.disconnect();
          } catch {
            // Ignore
          }
        }
      };
    }
  }

  private teardownTrapGraph(): boolean {
    const graph = this.trapGraph;
    if (!graph) return false;
    this.trapGraph = null;

    try {
      const now = this.ctx?.currentTime ?? 0;
      graph.droneEnv.gain.cancelScheduledValues(now);
      graph.droneFilter.frequency.cancelScheduledValues(now);
      graph.masterGain.gain.cancelScheduledValues(now);
    } catch {
      // Ignore cancellation errors
    }

    for (const src of graph.transientSources) {
      try {
        src.onended = null;
        src.stop();
      } catch {
        // Ignore already-stopped nodes
      }
      try {
        src.disconnect();
      } catch {
        // Ignore
      }
    }
    graph.transientSources.clear();

    for (const node of graph.transientNodes) {
      try {
        node.disconnect();
      } catch {
        // Ignore
      }
    }
    graph.transientNodes.clear();

    try {
      graph.droneLfo.stop();
    } catch {
      // Ignore
    }
    try {
      graph.droneLfo.disconnect();
      graph.droneLfoGain.disconnect();
    } catch {
      // Ignore
    }

    for (const osc of graph.droneOscs) {
      try {
        osc.stop();
      } catch {
        // Ignore
      }
      try {
        osc.disconnect();
      } catch {
        // Ignore
      }
    }
    for (const vg of graph.droneVoiceGains) {
      try {
        vg.disconnect();
      } catch {
        // Ignore
      }
    }

    try {
      graph.droneFilter.disconnect();
      graph.dronePulseGain.disconnect();
      graph.droneEnv.disconnect();
      graph.masterGain.disconnect();
    } catch {
      // Ignore
    }
    return true;
  }

  /**
   * Starts the isolated procedural ominous trap score (`ominous_drone`),
   * lazily unlocking AudioContext without changing the user's `[AUDIO]` state
   * and smoothly ducking the ambient vaporwave pad if currently active.
   */
  public startOminousSequence(): void {
    if (this.disposed) return;
    this.clearMuteSuspendTimer();
    this.teardownTrapGraph();

    const ctx = this.ensureContext();
    if (!ctx) return;

    try {
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }

      const now = ctx.currentTime;

      if (this.enabled && this.padGraph) {
        const padGain = this.padGraph.masterGain.gain;
        padGain.cancelScheduledValues(now);
        padGain.setValueAtTime(Math.max(0.0001, padGain.value), now);
        padGain.exponentialRampToValueAtTime(0.0001, now + 0.6);
      }

      const trapMaster = ctx.createGain();
      trapMaster.gain.setValueAtTime(1.0, now);
      trapMaster.connect(ctx.destination);

      const droneFilter = ctx.createBiquadFilter();
      droneFilter.type = 'lowpass';
      droneFilter.Q.setValueAtTime(2.8, now);
      droneFilter.frequency.setValueAtTime(90, now);
      droneFilter.frequency.exponentialRampToValueAtTime(380, now + 7.2);

      const dronePulseGain = ctx.createGain();
      dronePulseGain.gain.setValueAtTime(0.82, now);

      const droneLfo = ctx.createOscillator();
      droneLfo.type = 'sine';
      droneLfo.frequency.setValueAtTime(0.65, now);

      const droneLfoGain = ctx.createGain();
      droneLfoGain.gain.setValueAtTime(0.18, now);
      droneLfo.connect(droneLfoGain);
      droneLfoGain.connect(dronePulseGain.gain);

      const droneEnv = ctx.createGain();
      const dronePeak = dbToGain(-16);
      droneEnv.gain.setValueAtTime(0.0001, now);
      droneEnv.gain.exponentialRampToValueAtTime(dronePeak, now + 0.8);
      droneEnv.gain.setValueAtTime(dronePeak, now + 7.55);
      droneEnv.gain.exponentialRampToValueAtTime(0.0001, now + 8.55);

      droneFilter.connect(dronePulseGain);
      dronePulseGain.connect(droneEnv);
      droneEnv.connect(trapMaster);

      const droneSpecs: Array<{ freq: number; type: OscillatorType; mix: number }> = [
        { freq: 41.2, type: 'sawtooth', mix: 0.28 },
        { freq: 43.65, type: 'triangle', mix: 0.38 },
        { freq: 58.27, type: 'sine', mix: 0.34 },
      ];

      const droneOscs: OscillatorNode[] = [];
      const droneVoiceGains: GainNode[] = [];
      for (const spec of droneSpecs) {
        const vg = ctx.createGain();
        vg.gain.setValueAtTime(spec.mix, now);

        const osc = ctx.createOscillator();
        osc.type = spec.type;
        osc.frequency.setValueAtTime(spec.freq, now);

        osc.connect(vg);
        vg.connect(droneFilter);
        osc.start(now);

        droneOscs.push(osc);
        droneVoiceGains.push(vg);
      }

      droneLfo.start(now);

      this.trapGraph = {
        masterGain: trapMaster,
        droneEnv,
        droneFilter,
        dronePulseGain,
        droneLfo,
        droneLfoGain,
        droneOscs,
        droneVoiceGains,
        transientSources: new Set(),
        transientNodes: new Set(),
      };
    } catch {
      this.teardownTrapGraph();
    }
  }

  /**
   * Triggers the hollow low-mid blink thud (`ominous_blink_tick`) on each eye blink.
   */
  public triggerOminousBlinkTick(): void {
    if (this.disposed || !this.ctx || !this.trapGraph) return;

    try {
      const ctx = this.ctx;
      const graph = this.trapGraph;
      const now = ctx.currentTime;
      const peak = dbToGain(-18);

      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(110, now);
      osc.frequency.exponentialRampToValueAtTime(55, now + 0.065);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(420, now);
      filter.Q.setValueAtTime(2.2, now);

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, now);
      env.gain.linearRampToValueAtTime(peak, now + 0.004);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.065);

      osc.connect(filter);
      filter.connect(env);
      env.connect(graph.masterGain);

      this.registerTransientTrapNodes(graph, [osc], [filter, env]);
      osc.start(now);
      osc.stop(now + 0.07);
    } catch {
      // Ignore synthesis errors
    }
  }

  /**
   * Triggers the rising dissonant brass cluster + pink-noise void rush (`ominous_jaw_swell`).
   */
  public triggerOminousMouthSwell(): void {
    if (this.disposed || !this.ctx || !this.trapGraph || !this.pinkNoiseBuffer) return;

    try {
      const ctx = this.ctx;
      const graph = this.trapGraph;
      const now = ctx.currentTime;
      const peak = dbToGain(-11);

      const brassFilter = ctx.createBiquadFilter();
      brassFilter.type = 'lowpass';
      brassFilter.Q.setValueAtTime(2.0, now);
      brassFilter.frequency.setValueAtTime(180, now);
      brassFilter.frequency.exponentialRampToValueAtTime(1400, now + 0.75);

      const brassEnv = ctx.createGain();
      brassEnv.gain.setValueAtTime(0.0001, now);
      brassEnv.gain.exponentialRampToValueAtTime(peak * 0.72, now + 0.73);
      brassEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.84);

      brassFilter.connect(brassEnv);
      brassEnv.connect(graph.masterGain);

      const freqs = [82.4, 87.3, 116.5];
      const brassOscs: OscillatorNode[] = [];
      const brassNodes: AudioNode[] = [brassFilter, brassEnv];
      for (const f of freqs) {
        const vg = ctx.createGain();
        vg.gain.setValueAtTime(0.33, now);
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, now);
        osc.connect(vg);
        vg.connect(brassFilter);
        brassOscs.push(osc);
        brassNodes.push(vg);
      }

      const noise = ctx.createBufferSource();
      noise.buffer = this.pinkNoiseBuffer;

      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'lowpass';
      noiseFilter.Q.setValueAtTime(1.4, now);
      noiseFilter.frequency.setValueAtTime(200, now);
      noiseFilter.frequency.exponentialRampToValueAtTime(1600, now + 0.75);

      const noiseEnv = ctx.createGain();
      noiseEnv.gain.setValueAtTime(0.0001, now);
      noiseEnv.gain.exponentialRampToValueAtTime(peak * 0.55, now + 0.73);
      noiseEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.84);

      noise.connect(noiseFilter);
      noiseFilter.connect(noiseEnv);
      noiseEnv.connect(graph.masterGain);

      this.registerTransientTrapNodes(
        graph,
        [...brassOscs, noise],
        [...brassNodes, noiseFilter, noiseEnv]
      );

      for (const osc of brassOscs) {
        osc.start(now);
        osc.stop(now + 0.86);
      }
      noise.start(now);
      noise.stop(now + 0.86);
    } catch {
      // Ignore synthesis errors
    }
  }

  /**
   * Triggers the visceral jaw-snap sub-boom + low-passed crunch noise (`ominous_chomp`)
   * and fades the underlying drone smoothly into blackout silence.
   */
  public triggerOminousChomp(): void {
    if (this.disposed || !this.ctx || !this.trapGraph || !this.pinkNoiseBuffer) return;

    try {
      const ctx = this.ctx;
      const graph = this.trapGraph;
      const now = ctx.currentTime;
      const peak = dbToGain(-8);

      // Cut/fade active drone smoothly into tense BLACKOUT silence
      const droneGain = graph.droneEnv.gain;
      droneGain.cancelScheduledValues(now);
      droneGain.setValueAtTime(Math.max(0.0001, droneGain.value), now);
      droneGain.exponentialRampToValueAtTime(0.0001, now + 0.14);

      const sub = ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(95, now);
      sub.frequency.exponentialRampToValueAtTime(28, now + 0.34);

      const subEnv = ctx.createGain();
      subEnv.gain.setValueAtTime(0.0001, now);
      subEnv.gain.linearRampToValueAtTime(peak * 0.85, now + 0.006);
      subEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

      sub.connect(subEnv);
      subEnv.connect(graph.masterGain);

      const noise = ctx.createBufferSource();
      noise.buffer = this.pinkNoiseBuffer;

      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = 'lowpass';
      noiseFilter.frequency.setValueAtTime(500, now);
      noiseFilter.Q.setValueAtTime(1.2, now);

      const noiseEnv = ctx.createGain();
      noiseEnv.gain.setValueAtTime(0.0001, now);
      noiseEnv.gain.linearRampToValueAtTime(peak * 0.65, now + 0.004);
      noiseEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

      noise.connect(noiseFilter);
      noiseFilter.connect(noiseEnv);
      noiseEnv.connect(graph.masterGain);

      this.registerTransientTrapNodes(
        graph,
        [sub, noise],
        [subEnv, noiseFilter, noiseEnv]
      );

      sub.start(now);
      sub.stop(now + 0.43);
      noise.start(now);
      noise.stop(now + 0.43);
    } catch {
      // Ignore synthesis errors
    }
  }

  /**
   * Immediately stops and disconnects all active trap audio nodes, restoring the ambient pad
   * if `[AUDIO]` is enabled or cleanly suspending `AudioContext` if muted.
   */
  public stopOminousSequence(): void {
    this.clearMuteSuspendTimer();
    const hadTrap = this.teardownTrapGraph();
    if (!hadTrap || !this.ctx || this.disposed) return;

    try {
      if (this.enabled && this.padGraph) {
        const now = this.ctx.currentTime;
        const padGain = this.padGraph.masterGain.gain;
        padGain.cancelScheduledValues(now);
        padGain.setValueAtTime(Math.max(0.0001, padGain.value), now);
        padGain.exponentialRampToValueAtTime(dbToGain(-24), now + 0.65);
      } else if (!this.enabled && this.ctx.state === 'running') {
        void this.ctx.suspend().catch(() => {});
      }
    } catch {
      // Ignore restore/suspend errors
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.enabled = false;
    this.clearMuteSuspendTimer();
    this.teardownTrapGraph();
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
