"""Bake matching-frame Veo idles from their fixed portrait plates."""
import argparse
from concurrent.futures import ProcessPoolExecutor
import json

import cv2
import numpy as np
from PIL import Image

from stage_duelist_motion import ROOT, OUT, bake
from takes import cut, read


HEROES = ('crimson', 'bodyguard', 'flora', 'melanthe', 'ysabel', 'sevra', 'ondine', 'morrow', 'morrow_man')


# The hero whose turn it is stands about 870 real pixels tall on a Retina screen. This keeps 871 of the take's 1161.
SIZE = (540, 960)


def keep_main_body(frame):
    """Drop detached floating specks on the key background while keeping the full character silhouette."""
    mask = (frame[:, :, 3] > 32).astype(np.uint8)
    count, labels, stats, _ = cv2.connectedComponentsWithStats(mask)
    if count <= 2:
        return frame
    main = 1 + int(np.argmax(stats[1:, cv2.CC_STAT_AREA]))
    keep = cv2.dilate((labels == main).astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
    out = frame.copy()
    out[~keep] = 0
    return out


def extract(frame, threshold, channel, size=SIZE):
    return cv2.resize(cut(frame, threshold, channel), size, interpolation=cv2.INTER_AREA)


def stage(hero):
    source = ROOT / 'RawAssets/animations'
    cv2.setNumThreads(2)
    video = read(source / f'{hero}_idle.mp4')
    plate = cv2.imread(str(source / f'{hero}_key.png'))
    # Leave the whole plate for moving hair and capes. The lowest solid key
    # pixel coincides with the footline of the trimmed sprite.
    w, h = Image.open(ROOT / f'web/public/assets/sprites/hero_{hero}.webp').size
    # Ysabel's green dress requires a blue key. Channel indices here are RGB.
    channel = 2 if hero == 'ysabel' else 1
    rgb = cv2.cvtColor(plate, cv2.COLOR_BGR2RGB).astype(np.int16)
    other = np.maximum(rgb[:, :, 0], rgb[:, :, 3 - channel])
    bottom = np.where(rgb[:, :, channel] - other < 75)[0].max() + 1
    scale = h / (2 * bottom - 1280)
    bounds = dict(left=round(w / 2 - 360 * scale, 2), bottom=round((1280 - bottom) * scale, 2),
                  width=round(720 * scale, 2), height=round(1280 * scale, 2))
    frames = []
    for frame in video:
        frames.append(extract(frame, 55 if hero == 'bodyguard' else 6 if hero.startswith('morrow') else 23, channel))
    if hero == 'ysabel':
        # A few outer leaves brush the left edge as the bouquet rises.
        for frame in frames:
            frame[:, :4] *= np.linspace(0, 1, 4, dtype=np.float32)[None, :, None]
    if hero == 'morrow':
        # Drop any detached floating specks on the green plate while keeping the full 192-frame loop.
        frames = [keep_main_body(f) for f in frames]
    if hero in ('ysabel', 'sevra', 'ondine', 'morrow', 'morrow_man'):
        # Ease the small residual endpoint drift while still premultiplied.
        for i in range(1, 6):
            weight = (6 - i) / 6
            frames[-i] = cv2.addWeighted(frames[-i], 1 - weight, frames[0], weight, 0)
    clip = bake('idle', frames, 24, [], bounds, hero)
    (ROOT / f'web/src/{hero}Motion.json').write_text(json.dumps(dict(idle=clip), indent=2) + '\n')


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--hero', choices=HEROES, action='append')
    with ProcessPoolExecutor(3) as pool:
        list(pool.map(stage, parser.parse_args().hero or HEROES))
