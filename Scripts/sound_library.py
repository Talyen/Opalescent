"""Cuts the interface, summon and newer battle sounds from the shared library into `web/public/audio/<cue>.mp3`.

Run `python3 Scripts/sound_library.py` from the repository root. It needs ffmpeg, numpy and the
synced Google Drive. To change a sound, name another file in its row and run it again.
"""
import glob
import os
import re
import subprocess
import sys

import numpy as np

RATE = 44100
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AUDIO = os.path.join(ROOT, "web/public/audio")
LIBRARY = os.path.expanduser("~/Library/CloudStorage/GoogleDrive-*/My Drive/Shared Assets/Audio/Source Library")

# Each cue: its file, how loud it is, how long it may last and what plays it. Pick a file made for that
# control: a click for a tab, a switch for a setting. Loudness is the loudest 50 ms, weighted for the ear,
# in dB. A sword hit is about -16.
# Blows start on the blow itself, because they play the moment it lands.
BLOWS = ("claw", "blunt", "fire", "frost", "venom", "light", "sting", "fall", "cut", "land", "hero")
CUES = {
    "tab": ("minimalist7", -27, 0.15),  # Menus, pages and tabs
    "tick": ("ui_mechanical_move_40", -31, 0.15),  # Focus or target moves
    "select": ("minimalist8", -26, 0.15),  # A card or ability is picked
    "confirm": ("button_assorted_89", -24, 0.3),  # A button commits
    "toggle": ("light_switch_off", -28, 0.2),  # A setting flips
    "modal": ("thelibrarybymtc_ui_droplet_06", -27, 0.3),  # A sheet opens
    "modalClose": ("cancel", -28, 0.2),  # A sheet closes
    "deny": ("denied", -26, 0.3),  # Not possible
    "depart": ("startselect_ui_set1_strings_ethnic_tonal_plucked_aura_hold_release", -21, 1.2),  # Play, a leader or a road
    "grow": ("success_2a", -21, 1.6),  # A level, tier or rank is bought
    "cut": ("knife_sword_shing_fienup_001", -17, 1.5),  # The player cuts a summon open
    "land": ("sharp_slice", -25, 0.25),  # A weapon's cut
    "hero": ("sword_unsheath_01", -17, 0.6),  # A hero's cut
    "swell": ("bluezone_bc0236_metal_whoosh_021", -21, 2.2),  # Light gathers behind the cuts
    "open": ("power_whoosh_large_05", -17, 1.4),  # The pieces slide apart
    "reveal": ("ice_cast_spell_soft_02", -16, 1.6),  # A summon stands revealed
    "claw": ("stab_04", -18, 0.3),  # An enemy's claws or teeth
    "blunt": ("gut_punch_03", -17, 0.4),  # Stun
    "fire": ("fireball_02", -18, 0.9),  # Burn
    "frost": ("ice_cast_impact", -18, 0.8),  # Freeze
    "venom": ("spell_impact_02", -18, 0.4),  # Poison and Nature
    "light": ("magspel_cast_casting_buff_hy_pc_005", -18, 0.6),  # Holy
    "heal": ("heal_01", -21, 1.1),  # Health restored
    "sting": ("stab_02", -28, 0.2),  # Burn, Bleed, Poison or Thorns between turns
    "fall": ("body_fall_06", -22, 0.5),  # Someone falls
    "victory": ("victory_01", -19, 1.9),  # A run is won
    "defeat": ("defeat_01", -20, 3.0),  # A run is lost
    "weapon": ("heavy_weapon_unsheathe", -23, 0.9),  # A weapon is shown
}


def decode(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-t", "14", "-i", path, "-ac", "1", "-ar", str(RATE), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)


def loudness(x):
    """The loudest 50 ms, with the ear's own weighting (A), so a deep thud and a thin beep compare fairly."""
    f2 = np.fft.rfftfreq(len(x), 1 / RATE) ** 2
    weight = 1.2589 * (12194**2 * f2**2) / ((f2 + 20.6**2) * np.sqrt((f2 + 107.7**2) * (f2 + 737.9**2)) * (f2 + 12194**2) + 1e-9)
    y = np.fft.irfft(np.fft.rfft(x) * weight, len(x))
    window = min(len(x), RATE // 20)
    return 10 * np.log10(np.convolve(y**2, np.ones(window) / (RATE // 20)).max() + 1e-12)


def cut(path, level, longest, blow=False):
    x = decode(path)
    loud = np.where(np.abs(x) > np.abs(x).max() * (0.3 if blow else 0.02))[0]
    x = x[max(0, loud[0] - 44):loud[-1] + 1]
    n = int(longest * RATE)
    if len(x) > n:
        # A swell keeps its peak; everything else keeps its start.
        peak = int(np.argmax(np.convolve(x**2, np.ones(2205) / 2205, "same")))
        start = max(0, min(peak - int(n * 0.7), len(x) - n)) if peak > n * 0.85 else 0
        x = x[start:start + n]
    x = x.copy()
    rise, fall = min(len(x), 132), min(len(x), int(min(0.35, longest * 0.4) * RATE))
    x[:rise] *= np.linspace(0, 1, rise)
    x[-fall:] *= np.linspace(1, 0, fall) ** 1.5
    x *= 10 ** ((level - loudness(x)) / 20)
    return x * min(1, 0.89 / np.abs(x).max())


def encode(x):
    return subprocess.run(["ffmpeg", "-v", "error", "-f", "f32le", "-ar", str(RATE), "-ac", "1", "-i", "-", "-c:a", "libmp3lame", "-b:a", "96k", "-f", "mp3", "-"],
                          input=x.astype(np.float32).tobytes(), capture_output=True, check=True).stdout


def find(files, stem):
    found = sorted(f for f in files if re.match(re.escape(stem) + r"(__|\.)", os.path.basename(f)))
    if not found:
        sys.exit(f"Not in the library: {stem}")
    return found[0]


def main():
    library = glob.glob(LIBRARY)
    if not library:
        sys.exit("The shared sound library is not on this computer. Sync Shared Assets/Audio in Google Drive.")
    files = glob.glob(glob.escape(library[0]) + "/*/*")
    for cue, (stem, level, longest) in CUES.items():
        x = cut(find(files, stem), level, longest, cue in BLOWS)
        if cue == "land":
            # Under about 50 ms an mp3 can hold no frame to play.
            x = np.pad(x, (0, max(0, RATE // 5 - len(x))))
        with open(os.path.join(AUDIO, f"{cue}.mp3"), "wb") as out:
            out.write(encode(x))
        print(f"{cue:11} {level} dB  {stem}")


if __name__ == "__main__":
    main()
