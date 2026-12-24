"""Bake the hero idles at the full size of their takes, for Heroes and Collections. Battles keep the small strips.

Each loop is one video with the premultiplied drawing above its mask. Separately compressed
drawings each carry different errors, which shimmer once they are seen this large.
"""
import argparse
import json
import subprocess
from concurrent.futures import ProcessPoolExecutor

import cv2
import numpy as np

from stage_duelist_motion import H, OUT, ROOT, W, samples
from stage_starter_idles import HEROES

SOURCE = ROOT / 'RawAssets/animations'
WIDE, TALL = 720, 1280
# Black rows between the drawing and its mask, so neither bleeds into the other.
GAP = 16
# Frames that ease the end of a loop into its start.
SEAM = 16


def read(hero):
    # The takes store color at half size. Smooth it while decoding, or it leaves a dotted fringe along every outline.
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(SOURCE / f'{hero}_idle.mp4'), '-sws_flags',
                          'lanczos+accurate_rnd+full_chroma_int+full_chroma_inp', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, TALL, WIDE, 3)


def calm(video):
    """Average out the grain of the compressed video wherever a drawing matches its neighbors."""
    soft = [cv2.GaussianBlur(f, (0, 0), 1.5).astype(np.int16) for f in video]
    out = np.empty_like(video)
    for i, frame in enumerate(video):
        total, weight = frame.astype(np.float32), np.ones(frame.shape[:2], np.float32)
        for j in range(max(0, i - 3), min(len(video), i + 4)):
            if j == i:
                continue
            near = np.exp(-(np.abs(soft[i] - soft[j]).max(axis=2).astype(np.float32) / 6) ** 2)
            total += video[j] * near[:, :, None]
            weight += near
        out[i] = np.clip(total / weight[:, :, None] + 0.5, 0, 255)
    return out


def cut(frame, threshold, channel):
    """Key a frame, taking all of the key color off its outline but leaving the same hue alone inside."""
    rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB).astype(np.float32)
    key = rgb[:, :, channel]
    other = np.maximum(rgb[:, :, 0], rgb[:, :, 3 - channel])
    spill = key - other
    alpha = np.clip((120 - spill) / (120 - threshold), 0, 1)
    outline = cv2.dilate((alpha < 0.5).astype(np.uint8), np.ones((9, 9), np.uint8)).astype(np.float32)
    outline = np.maximum(cv2.GaussianBlur(outline, (0, 0), 1.5), alpha < 0.99)
    rgb[:, :, channel] = np.minimum(key, other + threshold * alpha * (1 - outline))
    # Outlines are ink, so what the key color lit goes dark instead of gray.
    rgb *= (1 - outline * np.clip((spill - 6) / 114, 0, 1))[:, :, None]
    return np.dstack((rgb * alpha[:, :, None], alpha * 255))


def close(frames):
    """Bend the last drawings toward the first, so nothing jumps and no edge doubles."""
    gray = lambda f: cv2.cvtColor(f[:, :, :3], cv2.COLOR_RGB2GRAY)
    flow = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
    first = frames[0].copy()
    ys, xs = np.mgrid[:TALL, :WIDE].astype(np.float32)
    ahead = cv2.GaussianBlur(flow.calc(gray(first), gray(frames[-1]), None), (0, 0), 4)
    for i in range(1, SEAM + 1):
        t = 1 - i / (SEAM + 1)
        t *= t * (3 - 2 * t)
        bent = cv2.remap(frames[-i], xs + ahead[:, :, 0] * t, ys + ahead[:, :, 1] * t, cv2.INTER_CUBIC)
        # Only the last few also fade, once the shapes have met.
        fade = max(0, (4 - i) / 4)
        frames[-i] = cv2.addWeighted(bent, 1 - fade, first, fade, 0)


def encode(path, frames):
    count, tall, wide = frames.shape[:3]
    encoder = subprocess.Popen(
        ['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{wide}x{tall * 2 + GAP}', '-r', '24', '-i', '-',
         '-vf', 'scale=out_color_matrix=bt709:out_range=tv:flags=lanczos+accurate_rnd+full_chroma_int', '-pix_fmt', 'yuv420p',
         '-c:v', 'libx264', '-preset', 'slow', '-tune', 'animation', '-crf', '14', '-threads', '3', '-colorspace', 'bt709',
         '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-movflags', '+faststart', str(path)],
        stdin=subprocess.PIPE)
    sheet = np.zeros((tall * 2 + GAP, wide, 3), np.uint8)
    for frame in frames:
        sheet[:tall] = frame[:, :, :3]
        sheet[tall + GAP:] = frame[:, :, 3:]
        encoder.stdin.write(sheet.tobytes())
    encoder.stdin.close()
    if encoder.wait():
        raise RuntimeError(path)


def stage(hero):
    cv2.setNumThreads(2)
    video = calm(read(hero))
    if hero == 'duelist':
        frames, _ = samples((W, H), video, lambda f: cut(f, 15, 1))
        frames = np.array([np.clip(f + 0.5, 0, 255).astype(np.uint8) for f in frames])
        whole = dict(left=0, bottom=0, width=406, height=774)
    else:
        whole = json.loads((ROOT / f'web/src/{hero}Motion.json').read_text())['idle']['bounds']
        channel = 2 if hero == 'ysabel' else 1
        threshold = 55 if hero == 'bodyguard' else 6 if hero.startswith('morrow') else 23
        frames = np.array([np.clip(cut(f, threshold, channel) + 0.5, 0, 255).astype(np.uint8) for f in video])
        if hero == 'ysabel':
            frames[:, :, :9] = frames[:, :, :9] * np.linspace(0, 1, 9)[None, None, :, None]
        if hero == 'morrow':
            # The clean half, there and back. See stage_starter_idles.py.
            frames = np.concatenate((frames[:107:-1], frames[108:]))
        else:
            close(frames)
    # Trim to everything the loop touches. Video needs even sides, so an odd crop gains an empty row or column.
    tall, wide = frames.shape[1:3]
    frames = np.pad(frames, ((0, 0), (0, tall % 2), (0, wide % 2), (0, 0)))
    touched = frames[:, :, :, 3].max(axis=0) > 8
    ys, xs = np.where(touched.any(axis=1))[0], np.where(touched.any(axis=0))[0]
    top, bottom, left, right = (int(v) for v in (ys[0] // 2 * 2, (ys[-1] + 2) // 2 * 2, xs[0] // 2 * 2, (xs[-1] + 2) // 2 * 2))
    k = whole['width'] / wide, whole['height'] / tall
    bounds = dict(left=round(whole['left'] + left * k[0], 2), bottom=round(whole['bottom'] - (tall - bottom) * k[1], 2),
                  width=round((right - left) * k[0], 2), height=round((bottom - top) * k[1], 2))
    path = OUT / f'{hero}_closeup.mp4'
    encode(path, frames[:, top:bottom, left:right])
    print(hero, len(frames), right - left, bottom - top, 'MiB', round(path.stat().st_size / 2**20, 2))
    return hero, dict(path=str(path.relative_to(ROOT / 'web/public')), width=int(right - left), height=int(bottom - top),
                      gap=GAP, bounds=bounds)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--hero', choices=('duelist', *HEROES), action='append')
    chosen = parser.parse_args().hero or ('duelist', *HEROES)
    path = ROOT / 'web/src/closeupMotion.json'
    data = json.loads(path.read_text()) if path.exists() else {}
    with ProcessPoolExecutor(3) as pool:
        data.update(pool.map(stage, chosen))
    path.write_text(json.dumps(dict(sorted(data.items())), indent=2) + '\n')
