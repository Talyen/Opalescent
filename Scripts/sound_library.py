"""Mixes original Sound recordings and effects from the shared library into `web/public/audio/<cue>.mp3`.

Run `python3 Scripts/sound_library.py` from the repository root. It needs ffmpeg, numpy and the
synced Google Drive. To change a sound, name another file in its row and run it again.
"""
from functools import cache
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

def decode(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-t", "14", "-i", path, "-ac", "1", "-ar", str(RATE), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)


def loudness(x):
    """The loudest 50 ms, with the ear's own weighting (A), so a deep thud and a thin beep compare fairly."""
    f2 = np.fft.rfftfreq(len(x), 1 / RATE) ** 2
    weight = 1.2589 * (12194**2 * f2**2) / ((f2 + 20.6**2) * np.sqrt((f2 + 107.7**2) * (f2 + 737.9**2)) * (f2 + 12194**2) + 1e-9)
    y = np.fft.irfft(np.fft.rfft(x) * weight, len(x))
    window = min(len(x), RATE // 20)
    energy = np.cumsum(np.r_[0, y**2])
    return 10 * np.log10((energy[window:] - energy[:-window]).max() / window + 1e-12)


def find(files, stem):
    found = sorted(f for f in files if re.match(re.escape(stem) + r"(__|\.)", os.path.basename(f)))
    if not found:
        sys.exit(f"Not in the library: {stem}")
    return found[0]


@cache
def source(stem):
    original = os.path.join(ROOT, "RawAssets", "sound", stem + ".wav")
    return decode(original if os.path.isfile(original) else find(library_files(), stem))


@cache
def library_files():
    library = glob.glob(LIBRARY)
    if not library:
        sys.exit("Sync Shared Assets/Audio in Google Drive.")
    return glob.glob(glob.escape(library[0]) + "/*/*")


def layer(stem, speed=1, db=0, delay=0, offset=0, soft=False):
    """Trim to contact before pitching. Leave air before a swelling sound."""
    x = source(stem)[int(offset * RATE):]
    threshold = np.abs(x).max() * (0.02 if soft else 0.18)
    x = x[max(0, np.argmax(np.abs(x) >= threshold) - 60):]
    x = np.interp(np.arange(0, len(x), speed), np.arange(len(x)), x)
    return np.pad(x * 10 ** ((db - loudness(x)) / 20), (int(delay * RATE), 0))


# Peak A-weighted 50 ms level, duration limit in seconds, then layers relative to the first.
# Sound originals are in RawAssets/sound. Other names are stems in the Drive library.
def mixes():
    cloth = "cloth_29"
    guard = "weapon_impact_parry_01"
    purse = "coins_pouch_leather_drop_into_takes_3"
    step = "stone_chain_walk_01"
    switch = "light_switch_off"
    return {
        "tab": (-28, .12, layer("minimalist7")),
        "toggle": (-27, .16, layer(switch, .9)),
        "tick": (-32, .09, layer("ui_mechanical_move_40")),
        "select": (-26, .15, layer("minimalist8", .88), layer("minimalist7", 1.2, -7, .018)),
        "confirm": (-24, .21, layer("button_assorted_89", .9), layer(step, .85, -4)),
        "deny": (-26, .23, layer("stone_land", .7), layer(step, .65, -2, .08)),
        "modal": (-27, .26, layer(cloth, 1.3, -9), layer("minimalist7", .76)),
        "modalClose": (-28, .18, layer(cloth, .85, -9), layer("minimalist8", .68, 0, .025)),
        "depart": (-22, .85, layer("stride"), layer("stride", .88, -2, .35), layer("chain_03", .74, -8, .06)),
        "equip": (-25, .29, layer(switch, .7), layer("sword_sheath_01", 1.4, -4)),
        "claim": (-23, .6, layer(purse), layer("stone_land", .9, -2)),
        "grow": (-21, .93, layer("anvil_hit_04", .77), layer("bloom", 1.18, -2, .04)),
        "curio": (-23, .7, layer("opal", 1.14, offset=1), layer("minimalist8", .8, -2)),
        "reroll": (-25, .42, layer(purse, .7), layer(cloth, 1.1, -3)),
        "camp": (-23, .88, layer("embers", .78, -7), layer("fireball_02", .8)),
        "burden": (-22, .72, layer("chain_06", .65), layer("gate", .8, -3, .08)),
        "bell": (-22, 1.35, layer("toll", 1.2)),
        "cut": (-19, .57, layer("knife_sword_shing_fienup_001"), layer("blade", 1.3, -4)),
        "land": (-26, .14, layer("sharp_slice")),
        "hero": (-20, .48, layer("sword_unsheath_01"), layer("opal", 1.4, -6)),
        "swell": (-23, .82, layer("gust", .94, soft=True)),
        "open": (-21, .75, layer("power_whoosh_large_05", 1.17), layer("gate", 1.25, -4)),
        "reveal": (-19, 1.36, layer("opal", .85), layer("bloom", .9, -1)),
        "weapon": (-23, .43, layer("heavy_weapon_unsheathe"), layer("anvil_hit_04", .88, -6)),
        "hit": (-17, .42, layer("blade"), layer("sword_slice", .86, -5)),
        "bleed": (-18, .35, layer("blade", .84), layer("venom", 1.62, -6)),
        "claw": (-18, .34, layer("stab_04", .82), layer("blade", .72, -4)),
        "blunt": (-17, .39, layer("gut_punch_03"), layer("gate", 1.48, -5)),
        "fire": (-18, .68, layer("fireball_02"), layer("embers", 1, -10, .05)),
        "frost": (-19, .6, layer("ice_cast_impact"), layer("opal", 1.2, -6)),
        "venom": (-18, .59, layer("venom"), layer("spell_impact_02", .8, -4)),
        "light": (-18, .65, layer("magspel_cast_casting_buff_hy_pc_005"), layer("bloom", 1.3, -5)),
        "dread": (-20, .73, layer("gust", .7, -6), layer("toll", .55)),
        "heal": (-21, .8, layer("spring", .83), layer("bloom", 1.12, -5, .05)),
        "support": (-21, .46, layer("sword_sheath_01", .72), layer("stone_land", .8, -2)),
        "mantle": (-20, .7, layer("sword_clash_02", .62), layer("bloom", .78, -3)),
        "forge": (-20, .47, layer("anvil_hit_04"), layer("embers", .72, -5)),
        "parry": (-17, .47, layer(guard), layer("sword_clash_02", 1.12, -2)),
        "block": (-21, .31, layer("shield_block_01", .65), layer(guard, .6, -4)),
        "sting": (-26, .18, layer("stab_02", .8)),
        "scorch": (-26, .24, layer("embers"), layer("fireball_02", 1.5, -4)),
        "bubble": (-26, .26, layer("venom", 1.52)),
        "spark": (-26, .27, layer("opal", 1.6, offset=1.1)),
        "skip": (-25, .28, layer("chain_03", .7)),
        "strain": (-25, .53, layer("heart_beat_02", 1.1), layer("gust", 1.2, -6)),
        "mend": (-26, .42, layer("spring", 1.18)),
        "thorns": (-24, .23, layer("bow_impact_01"), layer("stab_02", 1.2, -3)),
        "burst": (-22, .4, layer("opal", .62), layer("fireball_02", 1.23, -2)),
        "fall": (-22, .6, layer("body_fall_06"), layer("opal", .72, -5, .04)),
        "heavy": (-24, .59, layer("gate", .68)),
        "ultimate": (-19, 1.12, layer("gust", .85, -5, soft=True), layer("sword_unsheath_01", .68, -3), layer("opal", .75, -4, .54)),
        "boss": (-21, 1.32, layer("gate", .67), layer("gust", .54, -4, .09)),
        "virtue": (-20, 1.4, layer("toll", 1.6), layer("bloom", 1, -1)),
        "affliction": (-20, 1.45, layer("toll", .78), layer("heart_beat_02", .83, -12)),
        "victory": (-19, 1.9, layer("dawn", .96, soft=True), layer("bloom", .82, -4, .26)),
        "defeat": (-20, 2, layer("gate", .8), layer("toll", .5, -3, .22)),
    }


def render(level, duration, *layers):
    x = np.zeros(int(duration * RATE))
    for part in layers:
        x[:len(part)] += part[:len(x)]
    x[:44] *= np.linspace(0, 1, 44)
    fade = int(min(.32, duration * .35) * RATE)
    x[-fade:] *= np.linspace(1, 0, fade) ** 1.5
    x *= 10 ** ((level - loudness(x)) / 20)
    return x * min(1, .78 / np.abs(x).max())


if __name__ == "__main__":
    for cue, recipe in mixes().items():
        x = render(*recipe)
        # A seekable output writes the gapless header so decoding skips encoder delay.
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "f32le", "-ar", str(RATE), "-ac", "1",
                        "-i", "-", "-c:a", "libmp3lame", "-b:a", "128k", os.path.join(AUDIO, cue + ".mp3")],
                       input=x.astype(np.float32).tobytes(), check=True)
