"""Cuts the interface sounds from the shared library and builds a page for comparing them.

Run `python3 Scripts/sound_library.py` from the repository root. It needs ffmpeg, numpy and the
synced Google Drive. It writes two things:

- `web/public/audio/<cue>.mp3` for each cue's pick, trimmed and set to the level listed here.
- `SoundLibrary/index.html`, a local page that plays every cue beside its alternatives and says
  where the game uses it. It stays out of git, because it holds samples the game does not use.

To change a sound, put another file first in its list and run it again. `--page` leaves the game's files alone.
"""
import base64
import glob
import html
import json
import os
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np

RATE = 44100
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AUDIO = os.path.join(ROOT, "web/public/audio")
PAGE = os.path.join(ROOT, "SoundLibrary")
LIBRARY = os.path.expanduser("~/Library/CloudStorage/GoogleDrive-*/My Drive/Shared Assets/Audio/Source Library")

# Each cue: what it says, every place it plays, how loud it is, how long it may last, and its files.
# The first file is the one in the game. Loudness is the loudest 50 ms, weighted for the ear, in dB.
# A sword hit is about -16.
CUES = [
    ("Moving around", [
        ("tab", "Switching menus", -25, 0.55,
         ["Heroes, Summon, Goals and Collections, from the title or from each other", "Every tab: Heroes, Settings, Collections, Featured and Standard", "Back to the menu"],
         ["book_pick_up_05", "card_draw_02", "catalogue_page_turn_9", "swoosh_03", "wood_block1", "book_close"]),
        ("tick", "Shifting focus", -30, 0.15,
         ["Moving between targets", "The next face in Profile", "A hero in the Heroes list", "Resting the mouse on a card", "Letting go of a slider"],
         ["wood_block1", "minimalist7", "ui_mechanical_move_40", "thelibrarybymtc_ui_droplet_06", "pop_03", "glass_ding_01"]),
        ("modal", "Opening a sheet", -26, 0.7,
         ["Pause, Settings and Profile", "Summon Details and History"],
         ["book_open", "book_handled_04", "page_turn", "toggle_on_02", "stone_push_short"]),
        ("modalClose", "Closing a sheet", -28, 0.4,
         ["The × or Esc on any sheet", "A press outside it", "Continue on the summon results"],
         ["book_close", "toggle_off_02", "card_draw_03", "wood_block2", "denied"]),
    ]),
    ("Choosing", [
        ("select", "Picking a card", -26, 0.35,
         ["An ability in battle", "A road, curio, event answer, leader or game mode"],
         ["card_draw_02", "card_draw_01", "card_fan", "book_pick_up_01", "wood_small_pickup"]),
        ("confirm", "Pressing a button", -24, 0.4,
         ["Using an ability", "Confirming a curio, event or Camp choice", "Summon", "A new shortcut in Settings"],
         ["wood_block3", "metal_blunt_tap", "wood_block2", "hover", "marimba_tone_007", "menu_confirm", "glass_ding_10"]),
        ("toggle", "Flipping a setting", -28, 0.2,
         ["Auto and battle speed", "Every switch in Settings", "Skill techniques, the title hero and Mute"],
         ["light_switch_off", "ui_mechanical_move_40", "minimalist8", "light_switch_on", "decline"]),
        ("deny", "Not possible", -26, 0.3,
         ["An ability that is not ready", "A card that cannot be chosen", "The first press on Abandon Run or Erase"],
         ["denied", "decline", "wood_small_hollow", "cancel", "deny"]),
    ]),
    ("Moments", [
        ("depart", "Setting out", -20, 1.8,
         ["Play and Continue", "Choosing a leader or a road", "Set Out Again after a run"],
         ["zither_string_plucks_01_cntct", "harp_02", "zither_string_plucks_10_cntct", "grand_piano_chime_quick", "piano_string_pick_resonant_muted_02", "startselect_ui_set1_strings_ethnic_tonal_plucked_aura_hold_release"]),
        ("grow", "Growing stronger", -20, 1.8,
         ["Level Up", "Upgrading a weapon", "Raising a Rank"],
         ["gem_collect", "success_2a", "harp_01", "music_box_chime_positive", "grand_piano_positive_long"]),
    ]),
    ("Summoning", [
        ("gather", "Lights gather", -21, 2.6,
         ["Swells under the build-up and peaks as the way opens"],
         ["glow_med_c_002", "reverse_production_element_bells_001", "long_rising_whoosh", "casting_charge_matter_grow_04"]),
        ("land", "A weapon’s light lands", -25, 0.6,
         ["Once for each weapon, a little higher each time"],
         ["glass_ding_01", "glass_ding_10", "glass_clink_07", "bell_guitar_gliss_up_01", "ice_spell_ice_spell_buff_positive_02"]),
        ("herald", "A hero’s light turns opal", -18, 1.6,
         ["Once for each hero, last of all"],
         ["bell_guitar_gliss_up_01", "ice_cast_spell_soft_01", "success_2a", "harp_01", "magspel_cast_casting_buff_hy_pc_006"]),
        ("burst", "The way opens", -17, 1.6,
         ["Light fills the screen before the first result"],
         ["ice_cast_spell_soft_02", "whoosh_sound_design_airy_full_forceful_soft", "ice_spell_ice_spell_buff_positive_02", "door_stone_long_02"]),
        ("weapon", "A weapon is shown", -23, 0.9,
         ["Each weapon among the results"],
         ["heavy_weapon_unsheathe", "metal_ringout_mkh8060_14", "sword_unsheath_01", "sword_ring_scrape_gleam_02", "sword_slide_swish"]),
    ]),
]
# Heard in battle. Listed so the whole set can be judged together; this script does not cut them.
BATTLE = [
    ("hit", "A basic attack or Skill lands"), ("heavy", "An Ultimate lands"), ("ultimate", "An Ultimate’s painting cuts in"),
    ("support", "A guard or counter"), ("mantle", "Oriel’s Prismatic Mantle"), ("dread", "Dread and judgement effects"),
    ("virtue", "Resolve holds, and a summoned hero’s painting opens"), ("affliction", "Resolve breaks, and a boss’s second phase"),
]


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


def cut(path, level, longest):
    x = decode(path)
    loud = np.where(np.abs(x) > np.abs(x).max() * 0.02)[0]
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
    jobs = [(cue, stem, level, longest) for _, cues in CUES for cue, _, level, longest, _, stems in cues for stem in stems]
    with ThreadPoolExecutor(6) as pool:
        made = dict(zip([job[:2] for job in jobs], pool.map(lambda job: encode(cut(find(files, job[1]), *job[2:])), jobs)))

    before = {}
    old = os.environ.get("SOUNDS_BEFORE")  # A folder of earlier files to compare with.
    if old:
        before = {os.path.basename(f)[:-4]: open(f, "rb").read() for f in glob.glob(os.path.join(old, "*.mp3"))}
    if "--page" not in sys.argv:
        for _, cues in CUES:
            for cue, *_, stems in cues:
                with open(os.path.join(AUDIO, f"{cue}.mp3"), "wb") as out:
                    out.write(made[cue, stems[0]])

    os.makedirs(PAGE, exist_ok=True)
    data = [{"group": group, "cues": [
        {"id": cue, "name": name, "where": where, "sounds": [
            *([{"file": "Before", "old": True, "src": source(before[was])}] if (was := {"tab": "confirm", "toggle": "tick", "depart": "confirm", "grow": "confirm"}.get(cue, cue)) in before else []),
            *({"file": stem, "src": source(made[cue, stem])} for stem in stems)]}
        for cue, name, _, _, where, stems in cues]} for group, cues in CUES]
    data.append({"group": "Battle", "cues": [
        {"id": cue, "name": where, "where": [], "sounds": [{"file": cue, "src": source(open(os.path.join(AUDIO, f"{cue}.mp3"), "rb").read())}]} for cue, where in BATTLE]})
    template = open(os.path.join(ROOT, "Scripts/sound_library.html"), encoding="utf-8").read()
    with open(os.path.join(PAGE, "index.html"), "w", encoding="utf-8") as out:
        out.write(template.replace("/*DATA*/[]", json.dumps(data).replace("</", "<\\/")))
    for _, cues in CUES:
        for cue, name, level, *_, stems in cues:
            print(f"{cue:11} {level:4} dB  {html.unescape(name)}: {stems[0]}")


def source(mp3):
    return "data:audio/mpeg;base64," + base64.b64encode(mp3).decode()


if __name__ == "__main__":
    main()
