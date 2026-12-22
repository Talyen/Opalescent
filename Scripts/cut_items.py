#!/usr/bin/env python3
"""
Cut reward objects out of their paintings into RawAssets/item_<id>.png.

    python3 Scripts/cut_items.py iron_rose tonic

Needs rembg (pip install rembg). Check every result at 200 px: when the painting's haze or a loose strap comes along,
paint the object alone on a flat ground with the objects template instead and save that cutout under the same name.
"""
import argparse
from pathlib import Path

import numpy as np
from PIL import Image
from rembg import new_session, remove
from scipy import ndimage

RAW = Path(__file__).resolve().parent.parent / "RawAssets"


def cut(item: str, session) -> None:
    art = np.array(remove(Image.open(RAW / f"offer_{item}.jpg").convert("RGB"), session=session)).astype(float)
    # Drop the faint haze, then any speck far smaller than the object.
    alpha = np.clip((art[..., 3] - 120) / 110, 0, 1)
    parts, count = ndimage.label(alpha > 0.3)
    if count:
        sizes = ndimage.sum(np.ones_like(parts), parts, range(1, count + 1))
        keep = np.isin(parts, 1 + np.where(sizes > 0.03 * sizes.max())[0])
        alpha *= ndimage.binary_dilation(keep, iterations=2)
    art[..., 3] = alpha * 255
    out = Image.fromarray(art.astype("uint8"))
    out.crop(out.getchannel("A").getbbox()).save(RAW / f"item_{item}.png")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("items", nargs="+", help="offer ids, such as iron_rose")
    session = new_session("isnet-general-use")
    for item in parser.parse_args().items:
        cut(item, session)
