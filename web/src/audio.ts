import { MusicPlayer, type Track } from './music';
import { changeSettings, onSettings, settings } from './settings';
import type { Impact } from './types';

/** The master gain at full volume, which leaves headroom for overlapping effects. */
const FULL = 0.42;

const lengths = {
  select: 0.15, deny: 0.14, confirm: 0.24, modal: 0.16, modalClose: 0.14, tick: 0.06,
  tab: 0.15, toggle: 0.06, depart: 1.7, grow: 1.7,
  reveal: 1.3, weapon: 0.24,
  support: 0.72, mantle: 0.78, dread: 0.5, hit: 0.4,
  claw: 0.4, blunt: 0.4, fire: 0.5, frost: 0.5, venom: 0.5, light: 1.7, heal: 0.78, sting: 0.06, fall: 0.4, victory: 1.7, defeat: 1.7,
  heavy: 0.4, ultimate: 1.3, virtue: 1.7, affliction: 1.7
};
type Cue = keyof typeof lengths | `${RiftId}-${RiftPart}`;
/** Versions of the rift to choose from. Each has its own sounds, and they share the reveal and the weapon. */
export const RIFT_IDS = ['flurry', 'slice', 'tear', 'shatter', 'burn'] as const;
export type RiftId = (typeof RIFT_IDS)[number];
/** The player's cut, a weapon's and a hero's, the light gathering, the skin going, then who or what stood behind it. */
const RIFT_PARTS = ['cut', 'land', 'hero', 'swell', 'open'] as const;
type RiftPart = (typeof RIFT_PARTS)[number];
export type SummonCue = RiftPart | 'reveal' | 'weapon';
type AttackCue = 'support' | 'mantle' | 'dread' | 'hit' | 'heavy';

/** What the synthesizer plays for a cue it has no voice of its own for. */
const LIKE: Partial<Record<Cue, Cue>> = {
  tab: 'select', toggle: 'tick', depart: 'virtue', grow: 'virtue', reveal: 'ultimate', weapon: 'confirm',
  claw: 'hit', blunt: 'hit', fire: 'dread', frost: 'dread', venom: 'dread', light: 'virtue', heal: 'mantle', sting: 'tick', fall: 'heavy',
  victory: 'virtue', defeat: 'affliction'
};
/** Heard many times a minute, so no two are quite alike. */
const VARIED: readonly Cue[] = ['tab', 'tick', 'select', 'confirm', 'toggle', 'hit', 'claw', 'blunt', 'sting', 'fall'];
/** One press makes one sound. A second interface cue this soon after the first is dropped. */
const PRESS: readonly Cue[] = ['tab', 'tick', 'select', 'confirm', 'toggle', 'modal', 'modalClose', 'deny', 'depart', 'grow'];
const ONE_PRESS = 0.045;

// Recorded effects from the shared sound library, cut and leveled by Scripts/sound_library.py.
// Missing entries and failed file decodes fall back to a synthesized sound.
const files: Partial<Record<Cue, string>> = {
  tab: 'audio/tab.mp3',
  toggle: 'audio/toggle.mp3',
  depart: 'audio/depart.mp3',
  grow: 'audio/grow.mp3',
  reveal: 'audio/reveal.mp3',
  weapon: 'audio/weapon.mp3',
  select: 'audio/select.mp3',
  deny: 'audio/deny.mp3',
  confirm: 'audio/confirm.mp3',
  modal: 'audio/modal.mp3',
  modalClose: 'audio/modalClose.mp3',
  tick: 'audio/tick.mp3',
  support: 'audio/support.mp3',
  mantle: 'audio/mantle.mp3',
  dread: 'audio/dread.mp3',
  hit: 'audio/hit.mp3',
  claw: 'audio/claw.mp3',
  blunt: 'audio/blunt.mp3',
  fire: 'audio/fire.mp3',
  frost: 'audio/frost.mp3',
  venom: 'audio/venom.mp3',
  light: 'audio/light.mp3',
  heal: 'audio/heal.mp3',
  sting: 'audio/sting.mp3',
  fall: 'audio/fall.mp3',
  victory: 'audio/victory.mp3',
  defeat: 'audio/defeat.mp3',
  heavy: 'audio/heavy.mp3',
  ultimate: 'audio/ultimate.mp3',
  virtue: 'audio/virtue.mp3',
  affliction: 'audio/affliction.mp3'
};

/** What a rift's parts sound like when its files cannot be read. */
const RIFT_LIKE: Record<RiftPart, Cue> = { cut: 'hit', land: 'select', hero: 'mantle', swell: 'dread', open: 'heavy' };
const RIFT_CUES: Cue[] = RIFT_IDS.flatMap((id) => RIFT_PARTS.map((part): Cue => `${id}-${part}`));
for (const id of RIFT_IDS) for (const part of RIFT_PARTS) { files[`${id}-${part}`] = `audio/rift/${id}-${part}.mp3`; LIKE[`${id}-${part}`] = RIFT_LIKE[part]; }

async function prepareCue(ctx: AudioContext, cue: Cue) {
  const path = files[cue];
  if (path) {
    try {
      const response = await fetch(path);
      if (!response.ok) throw new Error(path);
      return await ctx.decodeAudioData(await response.arrayBuffer());
    } catch (error) {
      console.warn('Using synthesized sound for', cue, error);
    }
  }
  const offline = new OfflineAudioContext(1, Math.ceil(ctx.sampleRate * (cue in lengths ? lengths[cue as keyof typeof lengths] : 0.8)), ctx.sampleRate);
  new Synth(offline, offline.destination).play(cue);
  return offline.startRendering();
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private effectsGain: GainNode | null = null;
  private music: MusicPlayer | null = null;
  private track: Track | null = null;
  private unlocked = false;

  constructor() {
    onSettings(() => this.applyLevels());
  }

  private initialize() {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
      } catch {
        return; // Audio is optional on devices without an available context.
      }
      this.masterGain = this.ctx.createGain();
      this.masterGain.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain();
      this.effectsGain = this.ctx.createGain();
      this.musicGain.connect(this.masterGain);
      this.effectsGain.connect(this.masterGain);
      for (const [gain, level] of this.levels()) gain.gain.value = level;
      // A hidden page falls silent and picks the score up where it left off.
      document.addEventListener('visibilitychange', () => {
        if (!this.unlocked) return;
        if (document.hidden) void this.ctx?.suspend().catch(() => {});
        else void this.ctx?.resume().catch(() => {});
      });
    }
  }

  unlock() {
    this.initialize();
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    this.unlocked = true;
    if (this.musicGain) this.music ??= new MusicPlayer(this.ctx, this.musicGain);
    if (this.track) this.music?.play(this.track);
  }

  get muted() { return settings.muted; }

  toggleMute(): boolean {
    changeSettings({ muted: !settings.muted });
    return settings.muted;
  }

  /** Each channel at the player's volume. Squaring makes the slider sound even from end to end. */
  private levels(): [GainNode, number][] {
    if (!this.masterGain || !this.musicGain || !this.effectsGain) return [];
    return [
      [this.masterGain, settings.muted ? 0 : FULL * settings.master ** 2],
      [this.musicGain, settings.music ** 2],
      [this.effectsGain, settings.effects ** 2]
    ];
  }

  private applyLevels() {
    if (!this.ctx) return;
    for (const [gain, level] of this.levels()) gain.gain.setTargetAtTime(level, this.ctx.currentTime, 0.06);
  }

  /** Changes the score. It waits for the first gesture, which is when browsers allow sound. */
  setMusic(track: Track) {
    this.track = track;
    if (this.unlocked) this.music?.play(track);
  }

  private buffers = new Map<Cue, AudioBuffer>();
  private preparing?: Promise<void>;

  prepareBattle() {
    this.initialize();
    const ctx = this.ctx;
    if (!ctx) return Promise.resolve();
    this.preparing ??= Promise.all([...(Object.keys(lengths) as Cue[]), ...RIFT_CUES].map(async cue => {
      try {
        this.buffers.set(cue, await prepareCue(ctx, cue));
      } catch {
        // Live synthesis remains available if offline rendering is unsupported.
      }
    })).then(() => {});
    return this.preparing;
  }

  private pressed = -1;

  private play(cue: Cue, rate = 1) {
    this.unlock();
    if (!this.ctx || !this.effectsGain || this.muted) return;
    if (PRESS.includes(cue)) {
      const now = performance.now() / 1000;
      if (now - this.pressed < ONE_PRESS) return;
      this.pressed = now;
    }
    const buffer = this.buffers.get(cue);
    if (!buffer) {
      new Synth(this.ctx, this.effectsGain).play(cue);
      return;
    }
    // Source nodes are single-use. Overlapping voices share the decoded data.
    const voice = this.ctx.createBufferSource();
    voice.buffer = buffer;
    voice.playbackRate.value = VARIED.includes(cue) ? 0.96 + Math.random() * 0.08 : rate;
    voice.connect(this.effectsGain);
    voice.start();
  }

  /** Picking a card, before it is confirmed. */
  playCardSelect() { this.play('select'); }
  /** Moving between menus, pages and tabs. */
  playTab() { this.play('tab'); }
  /** A setting flips where it stands. */
  playToggle() { this.play('toggle'); }
  /** Play, a leader or a road: the player sets out. */
  playDepart() { this.play('depart'); }
  /** A level, tier or rank is bought. */
  playGrow() { this.play('grow'); }
  playSummon(cue: SummonCue, rift: RiftId, rate = 1) { this.play(cue === 'reveal' || cue === 'weapon' ? cue : `${rift}-${cue}`, rate); }
  playDeny() { this.play('deny'); }
  playConfirm() { this.play('confirm'); }
  playModal() { this.play('modal'); }
  playModalClose() { this.play('modalClose'); }
  playTargetTick() { this.play('tick'); }
  playUltimateCutIn() { this.play('ultimate'); }
  playResolveBell(isVirtuous: boolean) { this.play(isVirtuous ? 'virtue' : 'affliction'); }

  /** An Ultimate lands with its own weight under the blow. */
  playImpact(impact: Impact, isUltimate: boolean) {
    this.play(impact);
    if (isUltimate) this.play('heavy');
  }
  playFall() { this.play('fall'); }
  /** A run ends. Going home early says nothing. */
  playOutcome(won: boolean) { this.play(won ? 'victory' : 'defeat'); }
}

class Synth {
  constructor(private readonly ctx: BaseAudioContext, private readonly masterGain: AudioNode) {}

  play(asked: Cue) {
    const cue = LIKE[asked] ?? asked;
    switch (cue) {
      case 'select': return this.playCardSelect();
      case 'deny': return this.playDeny();
      case 'confirm': return this.playConfirm();
      case 'modal': return this.playModal();
      case 'modalClose': return this.playModalClose();
      case 'tick': return this.playTargetTick();
      case 'ultimate': return this.playUltimateCutIn();
      case 'virtue':
      case 'affliction': return this.playResolveBell(cue === 'virtue');
      default: return this.attack(cue as AttackCue);
    }
  }

  playCardSelect() {
    const now = this.ctx.currentTime;

    // Crisp parchment/tarot card slide (filtered short noise + soft gold ping)
    this.playNoiseBurst(0.065, 1800, 0.14);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(620, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.08);
    g.gain.setValueAtTime(0.06, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  playDeny() {
    const now = this.ctx.currentTime;
    // Muted low wood/stone thud for unavailable or cooling actions
    this.playNoiseBurst(0.055, 520, 0.09);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(76, now + 0.11);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  playConfirm() {
    const now = this.ctx.currentTime;
    // Warm resonant seal/commit chime (fifth interval + soft parchment snap)
    this.playNoiseBurst(0.05, 1600, 0.1);
    for (const [f, delay, gain] of [[440, 0, 0.075], [659.25, 0.028, 0.06]] as const) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + delay);
      g.gain.setValueAtTime(0.001, now + delay);
      g.gain.linearRampToValueAtTime(gain, now + delay + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + delay + 0.19);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now + delay);
      osc.stop(now + delay + 0.21);
    }
  }

  playModal() {
    const now = this.ctx.currentTime;
    // Quiet rising parchment/stone settle when opening Profile or pause menu
    this.playNoiseBurst(0.065, 1050, 0.07);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(270, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.11);
    g.gain.setValueAtTime(0.045, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  playModalClose() {
    const now = this.ctx.currentTime;
    // Softer descending settle when dismissing Profile or pause menu
    this.playNoiseBurst(0.055, 780, 0.055);
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(290, now);
    osc.frequency.exponentialRampToValueAtTime(215, now + 0.1);
    g.gain.setValueAtTime(0.038, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  playTargetTick() {
    const now = this.ctx.currentTime;
    // Subtle low tick when shifting focus between targets
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(410, now + 0.04);
    g.gain.setValueAtTime(0.038, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.055);
  }

  attack(cue: AttackCue) {
    const now = this.ctx.currentTime;

    if (cue === 'support' || cue === 'mantle') {
      // Shimmering harmonic triad
      const notes = cue === 'mantle' ? [523.25, 659.25, 783.99, 1046.5] : [440, 554.37, 659.25];
      notes.forEach((f, idx) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = f;
        g.gain.setValueAtTime(0.001, now + idx * 0.045);
        g.gain.linearRampToValueAtTime(0.11, now + idx * 0.045 + 0.04);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.045 + 0.55);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(now + idx * 0.045);
        osc.stop(now + idx * 0.045 + 0.58);
      });
      return;
    }

    if (cue === 'dread') {
      // Eerie dissonant whisper swell
      this.playNoiseBurst(0.38, 650, 0.22);
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(165, now);
      osc.frequency.exponentialRampToValueAtTime(92, now + 0.42);
      const lp = this.ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 480;
      g.gain.setValueAtTime(0.16, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.46);
      return;
    }

    const isUltimate = cue === 'heavy';
    // Impactful melee/arcane slash + sub thud
    this.playNoiseBurst(isUltimate ? 0.28 : 0.14, isUltimate ? 2400 : 1900, isUltimate ? 0.34 : 0.22);

    const sub = this.ctx.createOscillator();
    const sg = this.ctx.createGain();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(isUltimate ? 150 : 120, now);
    sub.frequency.exponentialRampToValueAtTime(36, now + (isUltimate ? 0.34 : 0.18));
    sg.gain.setValueAtTime(isUltimate ? 0.42 : 0.28, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + (isUltimate ? 0.36 : 0.20));
    sub.connect(sg);
    sg.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.38);
  }

  playUltimateCutIn() {
    const now = this.ctx.currentTime;
    // Dramatic gothic organ/choir fifth swell
    const chord = [146.83, 220.0, 293.66, 440.0];
    for (const f of chord) {
      const osc = this.ctx.createOscillator();
      const lp = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = f;
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(350, now);
      lp.frequency.exponentialRampToValueAtTime(1600, now + 0.35);
      lp.frequency.exponentialRampToValueAtTime(420, now + 1.2);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.09, now + 0.12);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.25);
      osc.connect(lp);
      lp.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 1.28);
    }
  }

  playResolveBell(isVirtuous: boolean) {
    const now = this.ctx.currentTime;
    const freqs = isVirtuous ? [392.0, 587.33, 783.99] : [130.81, 185.0, 246.94];
    for (const f of freqs) {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f;
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 1.6);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 1.65);
    }
  }

  private playNoiseBurst(duration: number, filterFreq: number, volume: number) {
    const sampleCount = Math.floor(this.ctx.sampleRate * duration);
    const buffer = this.ctx.createBuffer(1, sampleCount, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = filterFreq;
    filter.Q.value = 1.2;

    const g = this.ctx.createGain();
    g.gain.setValueAtTime(volume, this.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, this.ctx.currentTime + duration);

    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start();
  }
}

export const sound = new SoundEngine();
