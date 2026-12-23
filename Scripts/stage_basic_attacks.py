"""Cut individual attack drawings from matched Veo takes. Run from the repo root."""
import argparse
import json

import cv2
import numpy as np
from PIL import Image

from stage_duelist_motion import ROOT, OUT, bake
from stage_starter_idles import extract

# Key height, fixed horizontal crop, contact frame (output), source drawings.
# Each cut has a distinct compression, brief extension, hit hold and recovery.
CUTS = {
    'bodyguard': (588, 176, 900, 8, [
        0, 12, 17, 22, 27, 33, 36, 38, 40, 41, 42, 70, 96, 110, 114, 118, 123, 129, 139, 180]),
    'crimson': (588, 62, 970, 8, [
        0, 12, 18, 23, 27, 31, 34, 37, 46, 47, 49, 57, 85, 94, 98, 105, 113, 122, 132, 154]),
    'flora': (560, 300, 1140, 9, [
        0, 8, 14, 20, 29, 49, 59, 64, 67, 69, 70, 73, 78, 91, 109, 116, 120, 124, 131, 151]),
    'ysabel': (560, 180, 946, 8, [
        0, 9, 16, 22, 29, 38, 45, 49, 52, 53, 55, 61, 72, 89, 97, 103, 110, 116, 123, 146]),
    'ondine': (504, 268, 930, 9, [
        0, 15, 21, 28, 34, 39, 44, 47, 49, 51, 52, 55, 61, 66, 75, 93, 113, 119, 125, 130, 143, 185]),
    'melanthe': (588, 226, 960, 8, [
        0, 10, 16, 20, 25, 29, 32, 35, 38, 40, 43, 51, 68, 89, 100, 104, 108, 114, 122, 160]),
    'sevra': (560, 186, 1020, 8, [
        0, 12, 18, 24, 33, 38, 42, 45, 48, 49, 51, 59, 77, 108, 119, 125, 130, 135, 140, 155]),
    # Her blade leaves the top of the picture between 43 and 53. A ghost of his crosses his coat from 47 to 57.
    'morrow': (560, 113, 1053, 9, [
        0, 14, 20, 24, 28, 31, 43, 53, 59, 63, 65, 72, 96, 120, 128, 133, 138, 144, 150, 160, 170, 186]),
    'morrow_man': (560, 96, 1010, 9, [
        0, 11, 16, 20, 25, 29, 36, 43, 45, 59, 61, 65, 80, 110, 126, 132, 137, 141, 146, 152, 172, 188]),
}


# Release points measured on the contact drawings in plate pixels.
RELEASE = {
    'bodyguard': (834, 222), 'crimson': (886, 273), 'flora': (843, 235),
    'melanthe': (882, 224), 'ysabel': (844, 230), 'ondine': (886, 380),
    'sevra': (868, 285),
    'morrow': (1030, 95), 'morrow_man': (948, 48),
}


def stage(hero):
    placed, left, right, hit, cut = CUTS[hero]
    source = ROOT / 'RawAssets/animations'
    cap = cv2.VideoCapture(str(source / f'{hero}_basic.mp4'))
    if cap.get(cv2.CAP_PROP_FPS) != 24 or cap.get(cv2.CAP_PROP_FRAME_COUNT) != 192:
        raise ValueError(hero)
    w, h = Image.open(ROOT / f'web/public/assets/sprites/hero_{hero}.webp').size
    # Key center x=510, sole y=652. Work in original sprite pixels throughout.
    scale = h / placed
    bounds = dict(left=round(w / 2 + (left - 510) * scale, 2), bottom=round(68 * scale, 2),
                  width=round((right-left) * scale, 2), height=round(720 * scale, 2))
    size = (round((right-left) * .75), 540)
    frames, poses = {}, {}
    for i in range(max(cut) + 1):
        ok, frame = cap.read()
        if i not in cut:
            continue
        if not ok or frame.shape != (720, 1280, 3):
            raise ValueError(f'Invalid frame {hero} {i}')
        if hero == 'crimson':
            frame[:, 955:] = (84, 223, 21)  # Discard the detached speed streak.
        # Nothing Morrow wears is green, so more of the key's spill can go.
        rgba = extract(frame, 48 if hero == 'bodyguard' else 6 if hero.startswith('morrow') else 23, 2 if hero == 'ysabel' else 1, (1280, 720))
        # Remove disconnected generator debris, retaining details on the figure.
        n, labels, stats, _ = cv2.connectedComponentsWithStats((rgba[:, :, 3] > 120).astype('uint8'))
        keep = np.flatnonzero(stats[:, cv2.CC_STAT_AREA] > 180)
        keep = keep[keep != 0]
        mask = cv2.dilate(np.isin(labels, keep).astype('uint8'), np.ones((5, 5), np.uint8))
        rgba[mask == 0] = 0
        if hero == 'morrow' and i == 59:
            # The blade's tip grazes the top edge in the middle of the swing.
            rgba[:10] *= np.linspace(0, 1, 10, dtype=np.float32)[:, None, None]
        alpha = rgba[:, :, 3]
        y, x = np.where(alpha > 128)
        if x.min() <= left or x.max() >= right - 1 or y.min() == 0 or y.max() >= 719:
            raise ValueError(f'Clipped {hero} {i}: {x.min(),x.max(),y.min(),y.max()}')
        contacts = {}
        for boot, start, end in [('leftBoot', 270, 525), ('rightBoot', 525, 920)]:
            ys, xs = np.where(alpha[560:, start:end] > 140)
            cx = start + np.median(xs[ys >= ys.max() - 9])
            contacts[boot] = dict(x=round(w / 2 + (cx - 510) * scale, 1),
                                  rise=round((651 - 560 - int(ys.max())) * scale, 1))
        # The vertical blade reaches lower than the lead boot on the shove.
        if hero == 'sevra':
            times = [0, 12, 18, 24, 33, 38, 45, 130, 135, 140, 155]
            toe = np.interp(i, times, [570, 570, 590, 645, 655, 710, 714, 714, 702, 645, 570])
            sole = np.interp(i, times, [641, 641, 639, 632, 633, 639, 639, 639, 639, 635, 641])
            contacts['rightBoot'] = dict(x=round(w / 2 + (toe - 510) * scale, 1),
                                         rise=round((651 - sole) * scale, 1))
        # A moving train can cover both soles. Keep its contact behind
        # the rear boot and lift the soft patch when the fabric kicks up.
        if hero in ('crimson', 'melanthe'):
            if hero == 'crimson':
                times = [0, 18, 27, 38, 46, 98, 105, 113, 122, 132, 154]
                positions = [517, 504, 442, 399, 401, 401, 416, 474, 517, 517, 517]
                flight = 39 <= i <= 129
            else:
                times = [0, 20, 29, 38, 100, 114, 122, 160]
                positions = [509, 505, 455, 415, 415, 461, 490, 509]
                flight = 38 <= i <= 108
            rear = contacts['leftBoot']
            rear['x'] = round(w / 2 + (np.interp(i, times, positions) - 510) * scale, 1)
            contacts['hem'] = dict(x=rear['x'] - 110, rise=rear['rise'] + (80 if flight else 0),
                                   lift=80 if flight else 0)
        poses[i] = dict(contacts=contacts)
        frames[i] = cv2.resize(rgba[:, left:right], size, interpolation=cv2.INTER_AREA)
    cap.release()
    x, y = RELEASE[hero]
    origin = dict(x=round((x - 510) * scale, 1), y=round((y - 652) * scale, 1))
    return dict(**bake('basic', [frames[i].copy() for i in cut], 32,
                       [poses[i] for i in cut], bounds, hero), impact=hit, origin=origin)


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    cv2.setNumThreads(1)
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--hero', choices=CUTS, action='append', help='rebuild only these, keeping the rest')
    chosen = parser.parse_args().hero
    path = ROOT / 'web/src/basicMotion.json'
    clips = json.loads(path.read_text()) if chosen else {}
    for hero in chosen or CUTS:
        clips[hero] = stage(hero)
    path.write_text(json.dumps(clips, indent=2) + '\n')
