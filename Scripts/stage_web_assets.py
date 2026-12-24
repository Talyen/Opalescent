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
    battle_figure,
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

# Ability cards by original Flow download name.
CARDS = {
    # Cropped from her sprite and the two cut-ins until their own paintings are made.
    "card_morrow_basic": "",
    "card_morrow_skill": "",
    "card_morrow_ult": "",
    "card_duelist_basic": "silver-rapier-piercing1.jpg",
    "card_duelist_skill": "rapier-guard-deflectin2.jpg",
    "card_duelist_ult": "garnet-velvet-theater-2.jpg",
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
    "card_ysabel_basic": "Poisonous_berries_on_garden_wall_48e47496.jpg",
    "card_ysabel_skill": "Bramble_coils_around_shattered_b…_7d447ea8.jpg",
    "card_ysabel_ult": "Black_rose_bursting_into_plague_91a0914c.jpg",
    "card_sevra_basic": "Gloved_hand_driving_sword_pommel_3f42853a.jpg",
    "card_sevra_skill": "War_banner_in_wind_e68cde93.jpg",
    "card_sevra_ult": "split-crown-and-sword-2.jpg",
    "card_ondine_basic": "Scythe_slicing_starry_midnight_sky_d47d15ec.jpg",
    "card_ondine_skill": "Hands_cradling_glowing_moon_52543fe2.jpg",
    "card_ondine_ult": "Black_sun_swallowing_daylight_1f7bb3f0.jpg",
}

PORTRAITS = {
    # Stand-ins: the sword from his cut-in, and the standing stone of Moonwake Pass.
    "weapon_hero_morrow": "",
    "event_milestone": "",
    "event_gate": "Bodyguard_bracing_door_against_c…_c1894a76.jpg",
    "event_confession": "Companions_sharing_smoke_through…_1e338629.jpg",
    "event_challenge": "Fencing_master_lowers_her_rapier_22430257.jpg",
    "event_ledger": "Noblewoman_burning_ledger_in_bra…_453ffc7b.jpg",
    "event_locket": "Survivor_holding_open_locket_955a0d83.jpg",
    "event_roll": "Woman_captain_reading_muster_roll_0eefdba7.jpg",
    "event_crossing": "Woman_crossing_rope_over_ice_d8ae1ed8.jpg",
    "event_ferryman": "Woman_offering_glowing_cottage_t…_30e1d352.jpg",
    "event_orchard": "Woman_plucks_golden_pear_9ba01343.jpg",
    "event_vigil": "Woman_singing_by_shrouded_bier_0d4211e6.jpg",
    "resolve_stalwart": "Golden_lion_holding_sword_41bc444e.jpg",
    "resolve_vigilant": "Owl_staring_amidst_falling_arrows_94465648.jpg",
    "resolve_inspiring": "White_stag_calling_in_mist_aa01972a.jpg",
    "resolve_focused": "Peregrine_falcon_diving_in_clouds_9d8a25ef.jpg",
    "resolve_resilient": "Phoenix_rising_from_charcoal_ashes_c22c4677.jpg",
    "resolve_terrified": "Hare_huddles_before_wolf_jaws_b8c33cf0.jpg",
    "resolve_wrathful": "Black_bull_breaking_burning_chains_7c6284df.jpg",
    "resolve_haunted": "Raven_perches_on_bough_e14f8cc0.jpg",
    "resolve_despairing": "Swan_sinking_into_dark_water_06240186.jpg",
    "resolve_paranoid": "Red_fox_looking_in_mirrors_fb11cad1.jpg",
    "resolve_distracted": "Luna_moth_separating_into_tiny_361e23a7.jpg",
    "resolve_reckless": "Chestnut_stallion_leaping_from_c…_d381ea5d.jpg",
    "offer_iron_rose": "Black_iron_rose_on_anvil_e9797695.jpg",
    "offer_vigil_bell": "Silver_handbell_ringing_over_par…_fb8cad25.jpg",
    "crown_gilded_thorns": "Crown_of_Gilded_Thorns_illustration_b02ab32d.jpg",
    "salt_ward": "Amulet_hanging_above_turquoise_t…_2f735f67.jpg",
    "glass_bead": "Glass_bead_on_wet_slate_4e0f8008.jpg",
    "iron_talisman": "Iron_talisman_pendant_illustration_3e30f7ea.jpg",
    "whet_pin": "Golden_cloak_pin_fastening_wool_cc63f9ce.jpg",
    "briar_ring": "Green_gold_briar_ring_illustration_6d50a849.jpg",
    "silver_locket": "Silver_locket_revealing_pink_light_1120bd88.jpg",
    "weapon_hero_duelist": "Gilded_Estoc_on_tavern_table_a6650acd.jpg",
    "weapon_hero_crimson": "Sanguine_chalice_object_illustra…_52883d9b.jpg",
    "weapon_hero_bodyguard": "Vigil_Greatblade_sword_on_steps_96ae838f.jpg",
    "weapon_hero_flora": "Handheld_candelabrum_with_lit_ca…_6803aa6d.jpg",
    "weapon_hero_melanthe": "Dark_flowering_branch_wand_illus…_40d6164d.jpg",
    "weapon_hero_ysabel": "Sinister_bridal_bouquet_object_i…_5a8dece8.jpg",
    "weapon_hero_sevra": "Iron_broadsword_on_military_coat_d174cfc9.jpg",
    "weapon_hero_ondine": "Low_Moon_Scythe_object_illustration_7332ed47.jpg",
    "offer_whetstone": "Sword_sharpening_on_whetstone_45e0f6ab.jpg",
    "offer_bulwark": "Bulwark_charm_dark-fantasy_illus…_17a120cf.jpg",
    "offer_medal": "Medal_pinned_to_military_coat_5d535453.jpg",
    "offer_veil": "Veil_floating_above_tomb_27a330e2.jpg",
    "offer_thornwreath": "Briars_with_berries_in_woods_1dfbd7fd.jpg",
    "offer_hook": "Silver_surgical_hook_illustration_b1db9321.jpg",
    "offer_knucklebone": "Bone_suspended_in_ancient_reliquary_e0a15c4c.jpg",
    "offer_hourglass": "Hourglass_on_ruined_library_desk_784b7844.jpg",
    "offer_cinder_lens": "Magnifying_lens_focusing_fiery_beam_aec87624.jpg",
    "offer_mirror_shard": "Mirror_shard_reflecting_dawn_f9b4259f.jpg",
    "offer_warden_seal": "Bronze_seal_stamping_wax_impression_95adb697.jpg",
    "offer_salts": "Cobalt_apothecary_jar_spilling_c…_53c52bc8.jpg",
    "offer_dressing": "Medicine_satchel_with_linen_bandage_9209bcf1.jpg",
    "offer_tonic": "Potion_flask_on_moonlit_windowsill_f5acf240.jpg",
    "offer_brazier": "Golden_flames_in_bronze_brazier_a48a61fc.jpg",
}


# The four roads a fork can offer, square so either half of the screen can hold one.
ROADS = ("battle", "elite", "event", "camp")


def stage_roads(raw_dir: Path, web_assets: Path):
    for road in ROADS:
        im = Image.open(raw_dir / f"road_{road}.jpg").convert("RGB")
        im.thumbnail((2048, 2048), Image.Resampling.LANCZOS)
        save_webp(im, web_assets / "bg" / f"road_{road}.webp")


def stage_items(raw_dir: Path, web_assets: Path):
    """Spoils and curios as objects that lie on the battlefield, cut out by cut_items.py."""
    (web_assets / "items").mkdir(parents=True, exist_ok=True)
    for src in sorted(raw_dir.glob("item_*.png")):
        im = Image.open(src)
        im.thumbnail((640, 640), Image.Resampling.LANCZOS)
        save_webp(im, web_assets / "items" / f"{src.stem.removeprefix('item_')}.webp")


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

    events = ("reliquary", "font", "hearth", "bell", "altar", "cairn")
    for key in [*PORTRAITS, *(f"event_{event}" for event in events)]:
        if args.input_dir and PORTRAITS.get(key) and (args.input_dir / PORTRAITS[key]).exists():
            shutil.copy2(args.input_dir / PORTRAITS[key], raw_dir / f"{key}.jpg")
        im = Image.open(raw_dir / f"{key}.jpg").convert("RGB")
        im.thumbnail((864, 1152), Image.Resampling.LANCZOS)
        save_webp(im, web_assets / "cards" / f"{key}.webp")

    # 2. Stage exact-footline transparent sprites + portraits
    for key in SPRITE_KEYS:
        src = find_raw(raw_dir, key)
        if src is None:
            print(f"Skipping missing sprite: {raw_dir / key}")
            continue
        cutout = make_cutout(src)
        trimmed = trim_sprite_exact_footline(cutout)
        figure = battle_figure(key, trimmed)
        save_webp(figure, web_assets / "sprites" / f"{key}.webp")
        focus = PORTRAIT_FOCUS.get(key)
        portrait = make_portrait_crop(trimmed if focus else cutout, focus)
        save_webp(portrait, web_assets / "sprites" / f"portrait_{key}.webp")
        print(f"Staged 0px-footline sprite: {key} {figure.size}")

    # 3. Stage backdrops & ultimates
    for key in OPAQUE_KEYS:
        src = raw_dir / f"{key}.jpg"
        if not src.exists():
            print(f"Skipping missing backdrop: {src}")
            continue
        im = load_backdrop(src)
        save_webp(im, web_assets / "bg" / f"{key}.webp")
        print(f"Staged backdrop/ult: {key} {im.size}")

    # 4. Stage roads and the objects cut from the reward paintings
    stage_roads(raw_dir, web_assets)
    stage_items(raw_dir, web_assets)


if __name__ == "__main__":
    main()
