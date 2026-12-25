// The score: which track each screen plays, and a player that fades between them.
import type { CombatEngine } from './engine';

/** Loop lengths in seconds, as rendered by Scripts/compose_music.py. */
export const TRACKS = {
  title: 64, act1: 80, act2: 68.5714, act3: 68.5714, boss: 76.8, seraph: 65.4545
} as const;
export type Track = keyof typeof TRACKS;

/** The act's theme carries across its battles and choices. Only a boss interrupts it. */
export function trackFor({ screen, act, enemies }: Pick<CombatEngine, 'screen' | 'act' | 'enemies'>): Track {
  if (['title', 'hub', 'collections', 'modes', 'roads', 'leader', 'victory', 'defeat', 'retreat'].includes(screen)) return 'title';
  if (screen === 'battle' && enemies.some((e) => e.isBoss)) return act === 3 ? 'seraph' : 'boss';
  return act === 1 ? 'act1' : act === 2 ? 'act2' : 'act3';
}

/** Beneath the effects, which play at 1. */
const LEVEL = 0.55;
/** Time constants in seconds: a fade is nearly done after three. */
const FADE_IN = 0.9;
const FADE_OUT = 0.5;

export class MusicPlayer {
  private wanted: Track | null = null;
  private playing: { track: Track; source: AudioBufferSourceNode; gain: GainNode } | null = null;

  constructor(private readonly ctx: AudioContext, private readonly out: AudioNode) {}

  play(track: Track) {
    if (this.wanted === track) return;
    this.wanted = track;
    // Back before the other track loaded, so this one never stopped.
    if (this.playing?.track === track) return;
    void this.swap(track);
  }

  // Decoded audio is large, so only the current track is held. The browser caches the file.
  private async swap(track: Track) {
    let buffer: AudioBuffer;
    try {
      const response = await fetch(`audio/music/${track}.mp3`);
      if (!response.ok) throw new Error(`${track} ${response.status}`);
      buffer = await this.ctx.decodeAudioData(await response.arrayBuffer());
    } catch (error) {
      console.warn('Playing on without music', error);
      if (this.wanted === track) this.wanted = null;
      return;
    }
    // Another screen may have asked for its own track while this one loaded, or for this one twice.
    if (this.wanted !== track || this.playing?.track === track) return;
    const now = this.ctx.currentTime;
    const old = this.playing;
    if (old) {
      old.gain.gain.setTargetAtTime(0, now, FADE_OUT);
      old.source.stop(now + FADE_OUT * 6);
      old.source.onended = () => old.gain.disconnect();
    }
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    // The file repeats its opening after the end, so looping from just inside it hides any encoder padding.
    source.loop = true;
    source.loopStart = 0.1;
    source.loopEnd = 0.1 + TRACKS[track];
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.setTargetAtTime(LEVEL, now, FADE_IN);
    source.connect(gain).connect(this.out);
    source.start(now, 0.1);
    this.playing = { track, source, gain };
  }
}
