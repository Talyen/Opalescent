import { MusicPlayer, type Track } from './music';
import { changeSettings, onSettings, settings } from './settings';
import type { BattleAnimationEvent, Impact } from './types';

/** The master gain at full volume, which leaves headroom for overlapping effects. */
const FULL = 0.42;

// Synth voices and their render windows if a recording fails to decode.
const lengths = {
  select: 0.15, deny: 0.14, confirm: 0.24, modal: 0.16, modalClose: 0.14, tick: 0.06,
  support: 0.72, mantle: 0.78, dread: 0.5, hit: 0.4,
  heavy: 0.4, ultimate: 1.3, virtue: 1.7, affliction: 1.7
};
type Voice = keyof typeof lengths;
type Cue = Voice | keyof typeof LIKE;
/** The player's cut, a weapon's and a hero's, the light gathering, the skin going, then who or what stood behind it. */
export type SummonCue = 'cut' | 'land' | 'hero' | 'swell' | 'open' | 'reveal' | 'weapon';
type AttackCue = 'support' | 'mantle' | 'dread' | 'hit' | 'heavy';

/** What the synthesizer plays for a cue it has no voice of its own for. */
const LIKE = {
  tab: 'select', toggle: 'tick', depart: 'virtue', grow: 'virtue', cut: 'hit', land: 'select', hero: 'mantle', swell: 'dread', open: 'heavy', reveal: 'ultimate', weapon: 'confirm',
  claw: 'hit', blunt: 'hit', fire: 'dread', frost: 'dread', venom: 'dread', light: 'virtue', heal: 'mantle', sting: 'tick', fall: 'heavy',
  victory: 'virtue', defeat: 'affliction', boss: 'heavy', parry: 'hit', block: 'deny', bleed: 'hit',
  scorch: 'tick', bubble: 'tick', skip: 'deny', strain: 'dread', mend: 'confirm', thorns: 'tick', burst: 'heavy',
  equip: 'select', claim: 'confirm', camp: 'support', burden: 'deny', bell: 'affliction',
  spark: 'tick', curio: 'confirm', reroll: 'modal', forge: 'hit'
} satisfies Record<string, Voice>;

function hasVoice(cue: Cue): cue is Voice {
  return Object.hasOwn(lengths, cue);
}

function fallback(cue: Cue): Voice {
  return hasVoice(cue) ? cue : LIKE[cue];
}

/** Heard many times a minute, so no two are quite alike. */
const VARIED: readonly Cue[] = ['tab', 'tick', 'select', 'confirm', 'toggle', 'hit', 'claw', 'blunt', 'sting', 'fall', 'bleed', 'fire', 'frost', 'venom', 'light', 'block', 'weapon', 'thorns', 'scorch', 'bubble'];
/** One press makes one sound. A second interface cue this soon after the first is dropped. */
type Press = 'tab' | 'tick' | 'select' | 'confirm' | 'toggle' | 'modal' | 'modalClose' | 'deny'
  | 'depart' | 'grow' | 'equip' | 'claim' | 'curio' | 'reroll' | 'camp' | 'burden' | 'bell' | 'mend';
const ONE_PRESS = 0.045;

// One recording per cue, with a complete fallback bank for offline playback.
export const AUDIO_FILES = Object.fromEntries(
  [...Object.keys(lengths), ...Object.keys(LIKE)].map(cue => [cue, `audio/${cue}.mp3`])
) as Record<Cue, string>;

async function prepareCue(ctx: AudioContext, cue: Cue) {
  const path = AUDIO_FILES[cue];
  try {
    const response = await fetch(path);
    if (!response.ok) throw new Error(path);
    return await ctx.decodeAudioData(await response.arrayBuffer());
  } catch (error) {
    console.warn('Using synthesized sound for', cue, error);
  }
  const offline = new OfflineAudioContext(1, Math.ceil(ctx.sampleRate * lengths[fallback(cue)]), ctx.sampleRate);
  new Synth(offline, offline.destination).play(cue);
  return offline.startRendering();
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private scoreLevel = 1;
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
      [this.musicGain, this.scoreLevel * settings.music ** 2],
      [this.effectsGain, settings.effects ** 2]
    ];
  }

  private applyLevels() {
    if (!this.ctx) return;
    for (const [gain, level] of this.levels()) gain.gain.setTargetAtTime(level, this.ctx.currentTime, 0.06);
  }

  /** Changes the score. It waits for the first gesture, which is when browsers allow sound. */
  setMusic(track: Track, level = 1) {
    if (level !== this.scoreLevel) {
      this.scoreLevel = level;
      this.applyLevels();
    }
    this.track = track;
    if (this.unlocked) this.music?.play(track);
  }

  private buffers = new Map<Cue, AudioBuffer>();
  private preparing?: Promise<void>;

  prepareBattle() {
    this.initialize();
    const ctx = this.ctx;
    if (!ctx) return Promise.resolve();
    this.preparing ??= Promise.all((Object.keys(AUDIO_FILES) as Cue[]).map(async cue => {
      try {
        this.buffers.set(cue, await prepareCue(ctx, cue));
      } catch {
        // Live synthesis remains available if offline rendering is unsupported.
      }
    })).then(() => {});
    return this.preparing;
  }

  private pressed = -1;
  private lastFall = -1;
  private rift: GainNode | null = null;

  private play(cue: Cue, rate = 1, group: 'press' | 'rift' | 'effect' = 'effect') {
    this.unlock();
    if (!this.ctx || !this.effectsGain || this.muted) return;
    // A party wiped out by one blow falls together.
    if (cue === 'fall') {
      if (this.ctx.currentTime - this.lastFall < 0.06) return;
      this.lastFall = this.ctx.currentTime;
    }
    if (group === 'press') {
      const now = performance.now() / 1000;
      if (now - this.pressed < ONE_PRESS) return;
      this.pressed = now;
    }
    if (group === 'rift' && !this.rift) {
      this.rift = this.ctx.createGain();
      this.rift.connect(this.effectsGain);
    }
    const output = group === 'rift' && this.rift ? this.rift : this.effectsGain;
    const buffer = this.buffers.get(cue);
    if (!buffer) {
      new Synth(this.ctx, output).play(cue);
      return;
    }
    // Source nodes are single-use. Overlapping voices share the decoded data.
    const voice = this.ctx.createBufferSource();
    voice.buffer = buffer;
    voice.playbackRate.value = VARIED.includes(cue) ? rate * (0.96 + Math.random() * 0.08) : rate;
    voice.connect(output);
    voice.start();
  }

  /** Picking a card, before it is confirmed. */
  playCardSelect() { this.playChoice('select'); }
  /** Moving between menus, pages and tabs. */
  playTab() { this.playChoice('tab'); }
  /** A setting flips where it stands. */
  playToggle() { this.playChoice('toggle'); }
  /** Play, a leader or a road: the player sets out. */
  playDepart() { this.playChoice('depart'); }
  /** A choice with its own material, in place of the ordinary confirmation. */
  playChoice(cue: Press) { this.play(cue, 1, 'press'); }
  playBoss() { this.play('boss'); }
  playSummon(cue: SummonCue, rate = 1) { this.play(cue, rate, 'rift'); }

  /** Skip and fast advances can arrive while the wind or the previous hero is still ringing. */
  endSummon() {
    if (!this.rift || !this.ctx) return;
    this.rift.gain.setTargetAtTime(0, this.ctx.currentTime, 0.012);
    this.rift = null;
  }

  playShard() { this.play('spark', 0.78); }
  playDeny() { this.playChoice('deny'); }
  playConfirm() { this.playChoice('confirm'); }
  playModal() { this.playChoice('modal'); }
  playModalClose() { this.playChoice('modalClose'); }
  playTargetTick() { this.playChoice('tick'); }
  playUltimateCutIn() { this.play('ultimate'); }
  playResolveBell(isVirtuous: boolean) { this.play(isVirtuous ? 'virtue' : 'affliction'); }

  /** An Ultimate lands with its own weight under the blow. */
  playImpact(impact: Impact, isUltimate: boolean, accent?: BattleAnimationEvent['accent']) {
    this.play(impact);
    if (accent) this.play(accent);
    if (isUltimate && accent !== 'burst') this.play('heavy');
  }
  playFall() { this.play('fall'); }
  /** A run ends. Going home early says nothing. */
  playOutcome(won: boolean) { this.play(won ? 'victory' : 'defeat'); }
}

class Synth {
  constructor(private readonly ctx: BaseAudioContext, private readonly masterGain: AudioNode) {}

  play(asked: Cue) {
    const cue = fallback(asked);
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
      default: return this.attack(cue);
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
