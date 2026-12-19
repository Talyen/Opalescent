"""Bake the four matching-frame Veo idles from their fixed portrait plates."""
import json

import cv2
import numpy as np
from PIL import Image

from stage_duelist_motion import ROOT, OUT, bake


def extract(frame, threshold):
    # Keep the Bodyguard's teal lining opaque. Only suppress spill at the key.
    rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB).astype(np.float32)
    red, green, blue = cv2.split(rgb)
    other = np.maximum(red, blue)
    dominance = green - other
    alpha = np.clip((120 - dominance) / (120 - threshold), 0, 1)
    rgb[:, :, 1] = np.minimum(green, other + threshold * alpha)
    premult = np.dstack((rgb * alpha[:, :, None], alpha * 255))
    return cv2.resize(premult, (324, 576), interpolation=cv2.INTER_AREA)


def stage(hero):
    source = ROOT / 'RawAssets/animations'
    video = cv2.VideoCapture(str(source / f'{hero}_idle.mp4'))
    plate = cv2.imread(str(source / f'{hero}_key.png'))
    if video.get(cv2.CAP_PROP_FPS) != 24 or video.get(cv2.CAP_PROP_FRAME_COUNT) != 192:
        raise ValueError(f'Expected 8 seconds at 24 fps for {hero}')
    # Leave the whole plate for moving hair and capes. The lowest solid key
    # pixel coincides with the footline of the trimmed sprite.
    w, h = Image.open(ROOT / f'web/public/assets/sprites/hero_{hero}.webp').size
    b, g, r = cv2.split(plate.astype(np.int16))
    bottom = np.where(g - np.maximum(r, b) < 75)[0].max() + 1
    scale = h / (2 * bottom - 1280)
    bounds = dict(left=round(w / 2 - 360 * scale, 2), bottom=round((1280 - bottom) * scale, 2),
                  width=round(720 * scale, 2), height=round(1280 * scale, 2))
    frames = []
    for i in range(192):
        ok, frame = video.read()
        if not ok or frame.shape != (1280, 720, 3):
            raise ValueError(f'Invalid frame {hero} {i}')
        frames.append(extract(frame, 55 if hero == 'bodyguard' else 23))
    video.release()
    clip = bake('idle', frames, 24, [], bounds, hero)
    (ROOT / f'web/src/{hero}Motion.json').write_text(json.dumps(dict(idle=clip), indent=2) + '\n')


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    for name in ('crimson', 'bodyguard', 'flora', 'melanthe'):
        stage(name)
