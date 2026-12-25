"""Bake the 19 non-boss Flow takes into the same two-frame strips as the bosses."""
from concurrent.futures import ProcessPoolExecutor
import argparse
import json

import cv2
import numpy as np
from PIL import Image

from blackthorn import PLATES, matte
from stage_duelist_motion import ROOT, OUT, bake
from stage_starter_idles import extract
from takes import lift, read

# Centered key width, fixed crop width (including moving extremities),
# runtime width, first source frame of the 184-frame loop.
ENEMIES = {
    'adder': (611, 728, 512, 0),
    'aurochs': (710, 982, 744, 1),
    'bearer': (474, 776, 536, 0),
    'boar': (762, 828, 664, 1),
    'bowman': (598, 658, 408, 1),
    'coalhorn': (742, 766, 524, 1),
    'duelist': (598, 612, 512, 0),
    'fallen': (456, 696, 624, 1),
    'hart': (790, 894, 704, 0),
    'hollow_moon': (598, 598, 544, 1),
    'palace_moth': (522, 736, 588, 2),
    'reach': (880, 880, 532, 0),
    'revenant': (598, 652, 424, 2),
    'scarab': (826, 1000, 564, 2),
    'shade': (598, 608, 472, 0),
    'veil_moth': (480, 648, 568, 1),
    'weaver': (798, 798, 660, 2),
    'witch': (546, 584, 564, 0),
    'wolf': (1062, 1100, 564, 0),
}

# Breath, veils, threads and pale flames, on art without any green.
MIST = {'coalhorn', 'hart', 'hollow_moon', 'palace_moth', 'revenant', 'veil_moth', 'weaver', 'wolf'}


def stage(name):
    cv2.setNumThreads(1)
    placed, crop, width, first = ENEMIES[name]
    key = f'enemy_{name}'
    source = ROOT / 'RawAssets/animations'
    video = read(source / f'{key}_idle.mp4')
    w, h = Image.open(ROOT / f'web/public/assets/sprites/{key}.webp').size
    pw, ph = Image.open(source / f'{key}_key.png').size
    # A wide tail, wing stroke or raised brazier can exceed one plate dimension.
    # Pad symmetrically to keep still and motion in the same coordinate space.
    height = round(crop * h / w)
    x, y = (pw - crop) // 2, (ph - height) // 2
    mask = None
    if key in PLATES:
        # The clean trim moves the sprite center on its original Veo plate.
        cx, cy = (386, 607) if name == 'witch' else (739, 349)
        x, y = cx - crop // 2, cy - height // 2
        mask = np.asarray(matte(key, (pw, ph)))
    size = (width, round(width * h / w))
    scale = crop / placed
    bounds = None if crop == placed else dict(
        left=round(w * (1 - scale) / 2, 3), bottom=round(h * (scale - 1) / 2, 3),
        width=round(w * scale, 3), height=round(h * scale, 3))
    frames = []
    for frame in video[first:first + 184]:
        if name == 'fallen':
            # A few stray flecks appear below the planted boots (last row 911).
            frame[920:] = (84, 223, 21)
        if mask is not None:
            frame[mask == 0] = (84, 223, 21)
            if name == 'adder':
                # The tail travels across the solid black patch under the coil.
                # Follow its scales and preserve two pixels of ink around them.
                tail = frame[565:650, 600:890]
                scales = cv2.inRange(tail, (16, 0, 11), (255, 62, 255))
                solid = cv2.morphologyEx(scales, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
                ink = cv2.dilate(solid, np.ones((5, 5), np.uint8))
                # Keep a margin around the mask to sample uninterrupted scales.
                patch = tail[20:65, 15:-15]
                patch[ink[20:65, 15:-15] == 0] = (84, 223, 21)
        area = frame[max(y, 0):y + height, max(x, 0):x + crop]
        if x < 0 or y < 0:
            area = cv2.copyMakeBorder(area, max(0, -y), max(0, y + height - ph),
                                      max(0, -x), max(0, x + crop - pw),
                                      cv2.BORDER_CONSTANT, value=(84, 223, 21))
        if name in MIST:
            clear = lift(area)
            if name == 'hollow_moon':
                # The plate shows through the lilac shawl and turns it teal.
                clear[:, :, 0] = np.maximum(clear[:, :, 0], clear[:, :, 1] * 0.97)
            frames.append(cv2.resize(clear, size, interpolation=cv2.INTER_AREA))
        else:
            # Protect the green rune on the Aurochs's brow while removing the green plate.
            frames.append(extract(area, 56 if name == 'aurochs' else 23, 1, size))
    return bake('idle', frames, 24, [], bounds, key)


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--enemy', choices=ENEMIES, action='append', help='rebuild only these, keeping the rest')
    chosen = parser.parse_args().enemy
    path = ROOT / 'web/src/enemyMotion.json'
    clips = json.loads(path.read_text()) if chosen else {}
    names = chosen or list(ENEMIES)
    with ProcessPoolExecutor(max_workers=3) as pool:
        clips.update(zip(names, pool.map(stage, names)))
    path.write_text(json.dumps(clips, indent=2) + '\n')
