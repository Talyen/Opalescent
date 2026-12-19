#!/usr/bin/env python3
"""
Stage ability cards, exact-footline sprites, and backdrops into web/public/assets/.
Reads from RawAssets/ by default, or copies newly downloaded card files from --input-dir.
"""
import argparse
import shutil
from pathlib import Path
from PIL import Image
from process_assets import (
    OPAQUE_KEYS,
    SPRITE_KEYS,
    find_raw,
    load_backdrop,
    make_cutout,
    make_portrait_crop,
    PORTRAIT_FOCUS,
    save_webp,
    trim_sprite_exact_footline,
)

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_RAW = PROJECT_ROOT / "RawAssets"
DEFAULT_WEB_ASSETS = PROJECT_ROOT / "web" / "public" / "assets"

# Ability cards: key -> downloaded source filename (None while the card is a placeholder
# from Scripts/make_placeholder_art.py).
CARDS = {
    "card_duelist_basic": "Silver_rapier_lunges_through_ribbon_86162823.jpg",
    "card_duelist_skill": "Crossed_rapiers_parrying_with_sp…_1a2a66ac.jpg",
    "card_duelist_ult": "Sword_cutting_iron_chain_e9231abc.jpg",
    "card_crimson_basic": "Ruby_droplets_spiral_into_chalice_01a2706c.jpg",
    "card_crimson_skill": "Hand_offering_crimson_droplet_7cd1cc43.jpg",
    "card_crimson_ult": "Gilded_chalice_overflowing_with_…_5d93519b.jpg",
    "card_bodyguard_basic": "Gloved_fist_driving_golden_sword_358304de.jpg",
    "card_bodyguard_skill": "Cape_sweeping_amidst_arrows_and_ffe3a420.jpg",
    "card_bodyguard_ult": "Dark-fantasy_object_concept_illu…_c0c271fe.jpg",
    "card_flora_basic": "Melted_candle_in_silver_holder_ea81090e.jpg",
    "card_flora_skill": "Hand_lighting_violet_candle_ca5b0400.jpg",
    "card_flora_ult": "Candelabrum_erupts_in_firestorm_28af3816.jpg",
    "card_melanthe_basic": "White_blossom_freezing_on_twig_0984fd3a.jpg",
    "card_melanthe_skill": "Petal_suspended_in_ice_crystal_d9cf7f24.jpg",
    "card_melanthe_ult": "Ice_spears_descending_through_bl…_f74953b1.jpg",
    "card_ysabel_basic": None,
    "card_ysabel_skill": None,
    "card_ysabel_ult": None,
    "card_sevra_basic": None,
    "card_sevra_skill": None,
    "card_sevra_ult": None,
    "card_ondine_basic": None,
    "card_ondine_skill": None,
    "card_ondine_ult": None,
}


def main():
    parser = argparse.ArgumentParser(description="Stage Opalescent web assets from RawAssets (or --input-dir).")
    parser.add_argument("--input-dir", type=Path, default=None, help="Optional directory containing newly downloaded card art.")
    parser.add_argument("--raw-dir", type=Path, default=DEFAULT_RAW, help="Directory for archived raw assets.")
    parser.add_argument("--output-dir", type=Path, default=DEFAULT_WEB_ASSETS, help="Target web/public/assets directory.")
    args = parser.parse_args()

    raw_dir: Path = args.raw_dir
    web_assets: Path = args.output_dir
    (web_assets / "cards").mkdir(parents=True, exist_ok=True)
    (web_assets / "sprites").mkdir(parents=True, exist_ok=True)
    (web_assets / "bg").mkdir(parents=True, exist_ok=True)

    # 1. Stage ability cards
    rows = max(1, (len(CARDS) + 2) // 3)
    card_sheet = Image.new("RGB", (1080, rows * 480), (14, 11, 20))
    for idx, (key, fname) in enumerate(CARDS.items()):
        raw_card = raw_dir / f"{key}.jpg"
        if args.input_dir and fname and (args.input_dir / fname).exists():
            shutil.copy2(args.input_dir / fname, raw_card)
        if not raw_card.exists():
            print(f"Skipping missing card: {raw_card}")
            continue
        im = Image.open(raw_card).convert("RGB")
        im = im.resize((360, 480), Image.Resampling.LANCZOS)
        save_webp(im, web_assets / "cards" / f"{key}.webp")
        card_sheet.paste(im, ((idx % 3) * 360, (idx // 3) * 480))
        print(f"Staged card: {key}")
    card_sheet.save(raw_dir / "cards_sheet.jpg", "JPEG", quality=88)

    for event in ("reliquary", "lantern", "font", "hearth", "bell", "altar", "cairn"):
        key = f"event_{event}"
        im = Image.open(raw_dir / f"{key}.jpg").convert("RGB")
        im.thumbnail((600, 800), Image.Resampling.LANCZOS)
        save_webp(im, web_assets / "cards" / f"{key}.webp")

    # 2. Stage exact-footline transparent sprites + portraits
    for key in SPRITE_KEYS:
        src = find_raw(raw_dir, key)
        if src is None:
            print(f"Skipping missing sprite: {raw_dir / key}")
            continue
        cutout = make_cutout(src)
        trimmed = trim_sprite_exact_footline(cutout)
        save_webp(trimmed, web_assets / "sprites" / f"{key}.webp")
        focus = PORTRAIT_FOCUS.get(key)
        portrait = make_portrait_crop(trimmed if focus else cutout, focus)
        save_webp(portrait, web_assets / "sprites" / f"portrait_{key}.webp")
        print(f"Staged 0px-footline sprite: {key} {trimmed.size}")

    # 3. Stage backdrops & ultimates
    for key in OPAQUE_KEYS:
        src = raw_dir / f"{key}.jpg"
        if not src.exists():
            print(f"Skipping missing backdrop: {src}")
            continue
        im = load_backdrop(src)
        save_webp(im, web_assets / "bg" / f"{key}.webp")
        print(f"Staged backdrop/ult: {key} {im.size}")


if __name__ == "__main__":
    main()
