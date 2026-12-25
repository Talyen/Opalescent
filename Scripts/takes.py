"""Read a Flow take and key it cleanly. Every clip in the game goes through here."""
import subprocess

import cv2
import numpy as np


def read(path):
    """The 192 drawings of an eight-second take, without its grain."""
    video = cv2.VideoCapture(str(path))
    if video.get(cv2.CAP_PROP_FPS) != 24 or video.get(cv2.CAP_PROP_FRAME_COUNT) != 192:
        raise ValueError(f'Expected 8 seconds at 24 fps: {path}')
    wide, tall = int(video.get(cv2.CAP_PROP_FRAME_WIDTH)), int(video.get(cv2.CAP_PROP_FRAME_HEIGHT))
    video.release()
    # The takes store color at half size. Smooth it while decoding, or it leaves a dotted fringe along every outline.
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-sws_flags',
                          'lanczos+accurate_rnd+full_chroma_int+full_chroma_inp', '-f', 'rawvideo', '-pix_fmt', 'bgr24', '-'],
                         capture_output=True, check=True).stdout
    return calm(np.frombuffer(raw, np.uint8).reshape(192, tall, wide, 3))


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


def lift(frame):
    """Key a frame with breath, veils or threads by subtracting the green plate seen through them.

    Pale mist stays pale and ink stays dark. Only for art with no green of its own.
    """
    rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB).astype(np.float32)
    plate = np.median(rgb[:12].reshape(-1, 3), axis=0)
    spill = rgb[:, :, 1] - np.maximum(rgb[:, :, 0], rgb[:, :, 2])
    alpha = np.clip((120 - spill) / 112, 0, 1)
    rgb = np.clip(rgb - (1 - alpha)[:, :, None] * plate, 0, 255 * alpha[:, :, None])
    rgb[:, :, 1] = np.minimum(rgb[:, :, 1], np.maximum(rgb[:, :, 0], rgb[:, :, 2]))
    return np.dstack((rgb, alpha * 255))
