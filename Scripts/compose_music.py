#!/usr/bin/env python3
"""
Compose and render Opalescent's music into web/public/audio/music/. Every note is written below and every
instrument is synthesized here, so the score is original and rebuilds from this file alone.

Each track is rendered in a circle: tails that pass the end wrap to the start. The file repeats its first
half second at the end, so web/src/music.ts can loop it from any offset without a seam. Keep every length
in step with TRACKS there; `--check` prints them.

    python3 Scripts/compose_music.py            # all tracks
    python3 Scripts/compose_music.py boss       # one track
"""
from __future__ import annotations

import subprocess
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

RATE = 44100
OVERLAP = 0.5
OUT = Path(__file__).resolve().parent.parent / "web/public/audio/music"
NOTES = {"C": 0, "Db": 1, "D": 2, "Eb": 3, "E": 4, "F": 5, "Gb": 6, "G": 7, "Ab": 8, "A": 9, "Bb": 10, "B": 11}


def hz(note: str) -> float:
    """`Bb3` to its frequency."""
    return 440 * 2 ** ((12 * (int(note[-1]) + 1) + NOTES[note[:-1]] - 69) / 12)


class Score:
    def __init__(self, bpm: float, bars: int, seed: int, room: float, wet: float):
        self.beat = 60 / bpm
        self.length = bars * 4 * self.beat
        self.n = round(self.length * RATE)
        self.dry = np.zeros((2, self.n))
        self.rng = np.random.default_rng(seed)
        self.room, self.wet = room, wet

    def put(self, wave: np.ndarray, beat: float, gain: float, pan: float = 0.0):
        """Adds a mono voice at a beat, wrapping past the end."""
        at = (round(beat * self.beat * RATE) + np.arange(len(wave))) % self.n
        angle = (pan + 1) * np.pi / 4
        for side, level in enumerate((np.cos(angle), np.sin(angle))):
            np.add.at(self.dry[side], at, wave * gain * level)

    # ---------- instruments ----------

    def _held(self, f: float, beats: float, weights, attack: float, release: float, voices=3, vibrato=0.003):
        seconds = beats * self.beat + release
        t = np.arange(int(seconds * RATE)) / RATE
        out = np.zeros_like(t)
        for v in range(voices):
            detune = 1 + (v - (voices - 1) / 2) * 0.0028
            sway = vibrato * np.sin(2 * np.pi * (4.6 + 0.35 * v) * t + self.rng.uniform(0, 6.28)) * np.minimum(1, t / 1.2)
            phase = 2 * np.pi * np.cumsum(f * detune * (1 + sway)) / RATE + self.rng.uniform(0, 6.28)
            for n, w in weights:
                if f * n < 9000:
                    out += w * np.sin(n * phase + n * v)
        env = np.minimum(1, t / attack) ** 1.4 * np.clip((seconds - t) / release, 0, 1) ** 1.6
        return out * env / voices

    def strings(self, note, beat, beats, gain=0.1, pan=0.0, bright=1500, attack=0.9, release=1.4):
        f = hz(note)
        weights = [(n, np.exp(-n * f / bright) / n ** 0.75) for n in range(1, 25)]
        self.put(self._held(f, beats, weights, attack, release), beat, gain, pan)

    def choir(self, note, beat, beats, gain=0.1, pan=0.0):
        f = hz(note)
        formants = ((620, 130, 1.0), (1050, 170, 0.55), (2550, 260, 0.16))
        weights = [(n, sum(a * np.exp(-(((n * f - c) / w) ** 2) / 2) for c, w, a in formants) + 0.35 / n ** 2) for n in range(1, 20)]
        self.put(self._held(f, beats, weights, 1.1, 1.8, voices=4, vibrato=0.006), beat, gain, pan)

    def organ(self, note, beat, beats, gain=0.1, pan=0.0):
        weights = ((0.5, 0.5), (1, 1), (2, 0.6), (3, 0.3), (4, 0.28), (6, 0.12), (8, 0.1))
        self.put(self._held(hz(note), beats, weights, 0.12, 0.7, voices=2, vibrato=0.001), beat, gain, pan)

    def spicc(self, note, beat, gain=0.1, pan=0.0, bright=1300):
        """A short bowed stroke."""
        f = hz(note)
        weights = [(n, np.exp(-n * f / bright) / n ** 0.7) for n in range(1, 22)]
        self.put(self._held(f, 0.12, weights, 0.018, 0.24, voices=2, vibrato=0), beat, gain, pan)

    def bell(self, note, beat, gain=0.1, pan=0.0, decay=4.5):
        t = np.arange(int(decay * 1.6 * RATE)) / RATE
        out = np.zeros_like(t)
        for ratio, level, life in ((0.5, 0.35, 1.3), (1, 1, 1), (1.19, 0.32, 0.7), (1.5, 0.18, 0.6), (2, 0.5, 0.55), (2.74, 0.2, 0.3), (4.07, 0.1, 0.16)):
            out += level * np.sin(2 * np.pi * hz(note) * ratio * t) * np.exp(-t * 4.6 / (decay * life))
        self.put(out * np.minimum(1, t / 0.004), beat, gain, pan)

    def pluck(self, note, beat, gain=0.1, pan=0.0, decay=1.5):
        f = hz(note)
        t = np.arange(int(decay * 1.3 * RATE)) / RATE
        out = sum(np.sin(2 * np.pi * f * n * (1 + 0.00012 * n * n) * t) * np.exp(-t * (3.2 + 1.5 * n) / decay) / n ** 1.1 for n in range(1, 13) if f * n < 8000)
        self.put(out * np.minimum(1, t / 0.003) * np.clip((t[-1] - t) / 0.05, 0, 1), beat, gain, pan)

    def drum(self, beat, gain=0.5, low=46.0, pan=0.0, skin=0.25):
        t = np.arange(int(1.5 * RATE)) / RATE
        sweep = low * (1 + 1.3 * np.exp(-t * 26))
        body = np.sin(2 * np.pi * np.cumsum(sweep) / RATE) * np.exp(-t * 4.2)
        noise = np.convolve(self.rng.normal(size=len(t)), np.ones(24) / 24, "same") * np.exp(-t * 32) * 2.2
        self.put((body + skin * noise) * np.minimum(1, t / 0.002) * np.clip((1.5 - t) / 0.1, 0, 1), beat, gain, pan)

    # ---------- finishing ----------

    def render(self) -> np.ndarray:
        """Circular reverb, then an even level with headroom."""
        t = np.arange(min(self.n, int(self.room * 1.5 * RATE))) / RATE
        out = np.zeros_like(self.dry)
        for side in range(2):
            hall = self.rng.normal(size=len(t)) * np.exp(-t * 6.9 / self.room) * np.minimum(1, t / 0.02)
            spectrum = np.fft.rfft(hall, self.n)
            band = np.fft.rfftfreq(self.n, 1 / RATE)
            spectrum *= 1 / (1 + (band / 2600) ** 2) * (band / (band + 140))
            spectrum /= np.sqrt(np.sum(hall ** 2))
            out[side] = self.dry[side] + self.wet * np.fft.irfft(np.fft.rfft(self.dry[side]) * spectrum, self.n)
        # Trim what speakers cannot play and round off peaks.
        band = np.fft.rfftfreq(self.n, 1 / RATE)
        for side in range(2):
            out[side] = np.fft.irfft(np.fft.rfft(out[side]) * band ** 2 / (band ** 2 + 28 ** 2), self.n)
        out *= 0.1 / np.sqrt(np.mean(out ** 2))
        return np.tanh(out * 1.1) / 1.1


CHORDS = {
    "Dm": ("D", "F", "A"), "Bb": ("Bb", "D", "F"), "Gm": ("G", "Bb", "D"), "A": ("A", "Db", "E"), "Asus": ("A", "D", "E"),
    "F": ("F", "A", "C"), "C": ("C", "E", "G"), "Eb": ("Eb", "G", "Bb"), "Cm": ("C", "Eb", "G"), "Bbm": ("Bb", "Db", "F"),
    "Edim": ("E", "G", "Bb"), "Am": ("A", "C", "E"),
}


def voicing(chord: str, low: int) -> list[str]:
    """Close voicing from the given octave, rising from the root."""
    notes, octave, last = [], low, -1
    for name in CHORDS[chord]:
        if NOTES[name] < last:
            octave += 1
        last = NOTES[name]
        notes.append(f"{name}{octave}")
    return notes


def pad(s: Score, play, chords: list[str], bars_each: float, low: int, gain: float, **kw):
    for i, chord in enumerate(chords):
        for j, note in enumerate(voicing(chord, low)):
            play(note, i * bars_each * 4, bars_each * 4, gain, (j - 1) * 0.45, **kw)


def bass(s: Score, play, chords: list[str], bars_each: float, octave: int, gain: float, **kw):
    for i, chord in enumerate(chords):
        play(f"{CHORDS[chord][0]}{octave}", i * bars_each * 4, bars_each * 4, gain, 0, **kw)


def line(play, notes: str, start: float, gain: float, pan: float = 0.0, held=True, **kw):
    """`D5:2 A5:1 -:1` plays each note for its beats. A dash rests."""
    at = start
    for item in notes.split():
        note, beats = item.split(":")
        if note != "-":
            play(note, at, *((float(beats),) if held else ()), gain, pan, **kw)
        at += float(beats)


# The opal motif: a fifth rises from D, leans on the flat sixth and falls. Every track carries it.
MOTIF = "D5:2 A5:2 Bb5:3 A5:1 F5:4 -:4"


def title() -> Score:
    """Sparse bells over slow strings. An empty cathedral."""
    s = Score(60, 16, 1, 5.0, 0.9)
    chords = ["Dm", "Bb", "Gm", "Asus", "Dm", "F", "Gm", "A"]
    pad(s, s.strings, chords, 2, 3, 0.05, bright=1100, attack=2.2, release=2.6)
    bass(s, s.strings, chords, 2, 2, 0.08, bright=500, attack=2.0, release=2.4)
    line(s.bell, MOTIF, 0, 0.12, -0.3, held=False)
    line(s.bell, "G5:3 F5:1 D5:4 E5:4 -:4", 16, 0.1, 0.3, held=False)
    line(s.bell, MOTIF, 32, 0.12, -0.3, held=False)
    line(s.bell, "Bb5:2 A5:2 G5:2 D5:2 E5:4 Db5:4", 48, 0.1, 0.3, held=False)
    line(s.choir, "A4:8 F4:8 G4:8 E4:8", 32, 0.05)
    return s


def act1() -> Score:
    """The vigil. A plucked watchman's figure, patient strings and a far drum."""
    s = Score(72, 24, 2, 3.2, 0.55)
    chords = ["Dm", "Dm", "Bb", "Gm", "Dm", "F", "Gm", "A"] * 3
    pad(s, s.strings, chords, 1, 3, 0.04, bright=1000, attack=0.9, release=1.5)
    bass(s, s.strings, chords, 1, 2, 0.08, bright=500, attack=0.5, release=1.0)
    for bar, chord in enumerate(chords):
        low, mid, high = voicing(chord, 3)
        up = low[:-1] + str(int(low[-1]) + 1)
        for step, note in enumerate((low, high, up, high, mid, high, up, mid)):
            s.pluck(note, bar * 4 + step / 2, 0.075 if step % 4 else 0.11, 0.35 if step % 2 else -0.35)
        s.drum(bar * 4, 0.34)
        if bar % 2:
            s.drum(bar * 4 + 2.5, 0.16, 52)
            s.drum(bar * 4 + 3, 0.22)
    line(s.strings, "D5:2 A4:2 Bb4:3 A4:1 F4:4 -:4 D4:2 F4:2 A4:4 G4:3 F4:1 E4:4", 32, 0.07, 0.2, bright=1700, attack=0.35, release=0.8)
    line(s.strings, MOTIF + " F5:2 E5:1 D5:1 C5:4 Bb4:3 A4:1 Db5:4", 64, 0.055, 0.2, bright=2000, attack=0.35, release=0.8)
    line(s.choir, "A4:4 A4:4 F4:4 G4:4 A4:4 C5:4 Bb4:4 A4:4", 64, 0.045, -0.2)
    return s


def act2() -> Score:
    """The hunt. A running low figure in D Phrygian, with something keeping pace."""
    s = Score(84, 24, 3, 2.6, 0.5)
    chords = ["Dm", "Eb", "Dm", "Cm", "Dm", "Eb", "Gm", "Eb"] * 3
    pad(s, s.strings, chords, 1, 3, 0.035, bright=900, attack=0.8, release=1.2)
    for bar, chord in enumerate(chords):
        root, third, fifth = CHORDS[chord]
        run = [f"{root}2", f"{root}2", f"{fifth}2", f"{root}2", f"{third}3", f"{root}2", f"{fifth}2", f"{third}3"]
        for step, note in enumerate(run):
            s.spicc(note, bar * 4 + step / 2, 0.15 if step in (0, 3, 6) else 0.09, -0.2)
        for beat, gain in ((0, 0.36), (1.5, 0.2), (3, 0.28)):
            s.drum(bar * 4 + beat, gain, 50)
        if bar % 4 == 3:
            for i in range(4):
                s.drum(bar * 4 + 3 + i / 4, 0.1 + 0.05 * i, 70, 0.4, 0.5)
    line(s.strings, "D5:3 Eb5:1 D5:4 C5:3 Bb4:1 A4:4 D5:3 Eb5:1 G5:4 F5:2 Eb5:2 D5:4", 32, 0.06, 0.3, bright=1900, attack=0.3, release=0.6)
    line(s.choir, "D4:4 Eb4:4 D4:4 C4:4 D4:4 Eb4:4 G4:4 Eb4:4", 64, 0.07, -0.1)
    line(s.bell, MOTIF + " Eb5:3 D5:1 C5:4 D5:4 -:4", 64, 0.06, 0.4, held=False)
    return s


def act3() -> Score:
    """The procession. A funeral march with choir, one toll to the bar."""
    s = Score(56, 16, 4, 4.6, 0.8)
    chords = ["Dm", "Bbm", "Gm", "A", "Dm", "F", "Bbm", "A"] * 2
    pad(s, s.choir, chords, 1, 3, 0.055)
    bass(s, s.strings, chords, 1, 2, 0.1, bright=480, attack=0.5, release=1.4)
    for bar in range(16):
        s.drum(bar * 4, 0.4, 42)
        s.drum(bar * 4 + 2, 0.24, 42)
        for beat in (2.75, 3, 3.5):
            s.drum(bar * 4 + beat, 0.12, 64, 0.35, 0.6)
        if bar % 2 == 0:
            s.bell("D3", bar * 4, 0.13, -0.4, decay=7)
    line(s.strings, "D4:2 A4:2 Bb4:3 A4:1 G4:3 F4:1 E4:4 F4:2 A4:2 C5:3 A4:1 Bb4:2 Db5:2 A4:4", 0, 0.07, 0.25, bright=1500, attack=0.5, release=1.0)
    line(s.strings, "D5:2 A5:2 Bb5:3 A5:1 G5:3 F5:1 E5:4 F5:2 A5:2 C6:3 A5:1 Bb5:2 F5:2 E5:4", 32, 0.05, 0.25, bright=2200, attack=0.5, release=1.0)
    return s


def boss() -> Score:
    """An act boss. Driving strings and drums under the motif."""
    s = Score(100, 32, 5, 2.4, 0.42)
    chords = ["Dm", "Dm", "Bb", "C", "Dm", "Eb", "Gm", "A"] * 4
    pad(s, s.strings, chords, 1, 3, 0.04, bright=1300, attack=0.3, release=0.7)
    for bar, chord in enumerate(chords):
        root, third, fifth = CHORDS[chord]
        for step in range(16):
            note = f"{root}2" if step % 4 in (0, 1) else f"{fifth}2" if step % 4 == 2 else f"{third}3"
            s.spicc(note, bar * 4 + step / 4, 0.13 if step % 4 == 0 else 0.07, -0.25 if step % 2 else 0.1, bright=1700)
        for beat, gain in ((0, 0.42), (0.75, 0.2), (1.5, 0.3), (2.5, 0.34), (3.5, 0.2)):
            s.drum(bar * 4 + beat, gain, 48)
        for beat in (1, 3):
            s.drum(bar * 4 + beat, 0.16, 84, 0.3, 0.9)
    motif = "D5:2 A5:2 Bb5:3 A5:1 F5:2 G5:1 F5:1 E5:4 D5:2 F5:2 G5:3 Bb5:1 A5:2 G5:2 E5:4"
    line(s.strings, motif, 32, 0.065, 0.3, bright=2300, attack=0.12, release=0.4)
    line(s.strings, motif, 96, 0.06, 0.3, bright=2600, attack=0.12, release=0.4)
    line(s.choir, "A4:4 A4:4 Bb4:4 G4:4 A4:4 Bb4:4 Bb4:4 Db5:4 D5:4 D5:4 D5:4 E5:4 F5:4 Eb5:4 D5:4 Db5:4", 64, 0.09, -0.15)
    return s


def seraph() -> Score:
    """The Weeping Seraph. Organ and choir at full height, and the title's bells returning."""
    s = Score(88, 24, 6, 4.0, 0.6)
    chords = ["Dm", "Bb", "Gm", "A", "Dm", "Bbm", "Edim", "A"] * 3
    pad(s, s.organ, chords, 1, 3, 0.035)
    bass(s, s.organ, chords, 1, 2, 0.07)
    for bar, chord in enumerate(chords):
        low, mid, high = voicing(chord, 4)
        for step in range(12):
            s.spicc((low, mid, high, mid)[step % 4], bar * 4 + step / 3, 0.07 if step % 3 else 0.11, 0.35 if step % 2 else -0.35, bright=2000)
        for beat, gain in ((0, 0.42), (2, 0.3), (3 + 1 / 3, 0.18), (3 + 2 / 3, 0.24)):
            s.drum(bar * 4 + beat, gain, 44)
    top = "A4:4 F4:4 G4:4 A4:4 A4:4 Bb4:4 Bb4:4 A4:4"
    line(s.choir, top, 32, 0.1, -0.2)
    line(s.choir, "D5:2 A5:2 Bb5:3 A5:1 G5:3 F5:1 E5:4 F5:2 A5:2 Bb5:2 F5:2 G5:3 F5:1 E5:4", 64, 0.09, 0.1)
    line(s.choir, top, 64, 0.07, -0.3)
    line(s.bell, MOTIF + " F5:4 Db5:4 E5:4 A5:4", 32, 0.08, 0.35, held=False)
    line(s.bell, MOTIF + " F5:4 Db5:4 E5:4 A5:4", 64, 0.08, 0.35, held=False)
    return s


TRACKS = {f.__name__: f for f in (title, act1, act2, act3, boss, seraph)}


def write(name: str) -> str:
    score = TRACKS[name]()
    audio = score.render()
    whole = np.concatenate([audio, audio[:, : int(OVERLAP * RATE)]], axis=1)
    OUT.mkdir(parents=True, exist_ok=True)
    pcm = (np.clip(whole.T, -1, 1) * 32767).astype("<i2").tobytes()
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-f", "s16le", "-ar", str(RATE), "-ac", "2", "-i", "-",
         "-map_metadata", "-1", "-b:a", "96k", str(OUT / f"{name}.mp3")],
        input=pcm, check=True)
    return f"{name}: {score.length:.4f}s peak {np.abs(audio).max():.2f}"


if __name__ == "__main__":
    if sys.argv[1:] == ["--check"]:
        for name, track in TRACKS.items():
            print(f"{name}: {track().length:.4f}")
    else:
        with ProcessPoolExecutor(4) as pool:
            for result in pool.map(write, sys.argv[1:] or TRACKS):
                print(result)
