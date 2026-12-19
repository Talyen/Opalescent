"""Bake the three Veo boss takes in the coordinate space of their shipped sprites."""
import json

import cv2
from PIL import Image

from stage_duelist_motion import ROOT, OUT, bake
from stage_starter_idles import extract

# Placed width on the centered 720 x 1280 plate, fixed crop width, output width.
# Allow extra room around all four wings as the Seraph rises and spreads them.
BOSSES = {'champion': (640, 640, 352), 'witness': (640, 640, 352), 'seraph': (594, 712, 448)}


def stage(boss, placed, crop, width):
    source = ROOT / 'RawAssets/animations'
    video = cv2.VideoCapture(str(source / f'{boss}_idle.mp4'))
    if video.get(cv2.CAP_PROP_FPS) != 24 or video.get(cv2.CAP_PROP_FRAME_COUNT) != 192:
        raise ValueError(f'Expected 8 seconds at 24 fps for {boss}')
    w, h = Image.open(ROOT / f'web/public/assets/sprites/enemy_{boss}.webp').size
    crop_h = round(crop * h / w)
    left, top = (720 - crop) // 2, (1280 - crop_h) // 2
    size = (width, round(width * h / w))
    bounds = None
    if crop != placed:
        scale = crop / placed
        bounds = dict(left=w * (1 - scale) / 2, bottom=h * (scale - 1) / 2,
                      width=w * scale, height=h * scale)
    frames = []
    # Frames 1 and 184 match closely. The remaining tail begins another wing beat.
    for index in range(185):
        ok, frame = video.read()
        if not ok or frame.shape != (1280, 720, 3):
            raise ValueError(f'Invalid frame {boss} {index}')
        if index:
            frames.append(extract(frame[top:top + crop_h, left:left + crop], 23, 1, size))
    video.release()
    clip = bake('idle', frames, 24, [], bounds, boss)
    (ROOT / f'web/src/{boss}Motion.json').write_text(json.dumps(dict(idle=clip), indent=2) + '\n')


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    for name, dimensions in BOSSES.items():
        stage(name, *dimensions)
