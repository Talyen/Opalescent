"""Bake matching-frame Veo idles from their fixed portrait plates."""
import argparse
import json

import cv2
import numpy as np
from PIL import Image

from stage_duelist_motion import ROOT, OUT, bake


HEROES = ('crimson', 'bodyguard', 'flora', 'melanthe', 'ysabel', 'sevra', 'ondine', 'morrow', 'morrow_man')


def extract(frame, threshold, channel, size=(324, 576)):
    # Keep the Bodyguard's teal lining opaque. Only suppress spill at the key.
    rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB).astype(np.float32)
    key = rgb[:, :, channel]
    other = np.maximum(rgb[:, :, 0], rgb[:, :, 3 - channel])
    dominance = key - other
    alpha = np.clip((120 - dominance) / (120 - threshold), 0, 1)
    rgb[:, :, channel] = np.minimum(key, other + threshold * alpha)
    premult = np.dstack((rgb * alpha[:, :, None], alpha * 255))
    return cv2.resize(premult, size, interpolation=cv2.INTER_AREA)


def stage(hero):
    source = ROOT / 'RawAssets/animations'
    video = cv2.VideoCapture(str(source / f'{hero}_idle.mp4'))
    plate = cv2.imread(str(source / f'{hero}_key.png'))
    if video.get(cv2.CAP_PROP_FPS) != 24 or video.get(cv2.CAP_PROP_FRAME_COUNT) != 192:
        raise ValueError(f'Expected 8 seconds at 24 fps for {hero}')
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
    for i in range(192):
        ok, frame = video.read()
        if not ok or frame.shape != (1280, 720, 3):
            raise ValueError(f'Invalid frame {hero} {i}')
        frames.append(extract(frame, 55 if hero == 'bodyguard' else 6 if hero.startswith('morrow') else 23, channel))
    video.release()
    if hero == 'ysabel':
        # A few outer leaves brush the left edge as the bouquet rises.
        for frame in frames:
            frame[:, :4] *= np.linspace(0, 1, 4, dtype=np.float32)[None, :, None]
    if hero == 'morrow':
        # She breathes a puff of mist in the first half. The second is clean and still at 108, so it plays there and back.
        frames = [f.copy() for f in frames[:107:-1] + frames[108:]]
    if hero in ('ysabel', 'sevra', 'ondine', 'morrow_man'):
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
    for name in parser.parse_args().hero or HEROES:
        stage(name)
