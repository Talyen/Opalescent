"""Bake the Flow idle and action takes into independently decodable strips. Run from any cwd."""
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import json

import cv2
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
VIDEO = ROOT / "RawAssets/animations/duelist_idle.mp4"
OUT = ROOT / "web/public/assets/animations"
# Fixed crop of the 720 x 1280 portrait plate, matching the 406 x 774 static art.
X, Y, W, H = 55, 59, 609, 1161
WIDTH, HEIGHT, PAD = 320, 610, 4
COUNT = 144
STRIP = 2
BOOTS = {"leftBoot": (149, 28), "rightBoot": (331, 0)}


def key(frame):
    rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB).astype(np.float32)
    r, g, b = cv2.split(rgb)
    green = g - np.maximum(r, b)
    alpha = np.clip((126 - green) / 111, 0, 1)
    # Despill the compressed key along ink lines. Resize in premultiplied space.
    rgb[:, :, 1] = np.minimum(g, np.maximum(r, b) + 2)
    # The perimeter is ink. Darken mixed key pixels instead of amplifying
    # video chroma noise when unpremultiplying narrow hair and blade edges.
    rgb *= np.clip(1 - np.maximum(0, green - 6) / 120, 0, 1)[:, :, None]
    return np.dstack((rgb * alpha[:, :, None], alpha * 255))


def soles(alpha):
    points = []
    for x, _ in BOOTS.values():
        start = int(X + (x - 55) * 1.5)
        ys, xs = np.where(alpha[1100:1238, start:start + 165] > 140)
        if not len(ys):
            raise ValueError("Missing boot on green plate")
        points.append([start + np.median(xs[ys >= ys.max() - 9]), 1100 + ys.max()])
    return np.array(points)


def samples(size=(WIDTH, HEIGHT), video=None, extract=None):
    """The timed, steadied idle. Close-ups pass their own cleaned frames and key."""
    extract = extract or key
    cap = cv2.VideoCapture(str(VIDEO))
    if not cap.isOpened() or cap.get(cv2.CAP_PROP_FPS) != 24 or cap.get(cv2.CAP_PROP_FRAME_COUNT) != 192:
        raise ValueError("Expected the approved 192-frame, 24 fps Flow take")
    # Shorten the prolonged closed eyes and exhale. Overlap the quiet ends
    # by twelve samples so the last displayed frame flows directly into the first.
    indices = np.rint(np.interp(np.arange(COUNT + 12),
                      [0, 54, 61, 70, 82, 92, 155], [0, 54, 61, 78, 94, 123, 191])).astype(int)
    frames, anchors = [], []
    for i in range(192):
        ok, frame = cap.read()
        if not ok or frame.shape[:2] != (1280, 720):
            raise ValueError(f"Invalid source frame {i}")
        if i not in indices:
            continue
        rgba = extract(frame if video is None else video[i])
        feet = soles(rgba[:, :, 3])
        if not frames:
            reference = feet
        drift = np.rint(np.mean(feet - reference, axis=0)).astype(int)
        if np.abs(drift).max() > 8:
            raise ValueError(f"Excessive camera drift at {i}")
        x, y = X + drift[0], Y + drift[1]
        crop = rgba[y:y + H, x:x + W]
        if np.max(crop[:, [0, -1], 3]) > 128 or np.max(crop[0, :, 3]) > 128:
            raise ValueError(f"Clipped silhouette at {i}")
        frames.append(cv2.resize(crop, size, interpolation=cv2.INTER_AREA))
        anchors.append((feet - reference - drift) / 1.5)
    cap.release()
    for i in range(12):
        weight = (i + 1) / 13
        frames[i] = frames[i + COUNT] * (1 - weight) + frames[i] * weight
        anchors[i] = anchors[i + COUNT] * (1 - weight) + anchors[i] * weight
    shifts = np.array(anchors[:COUNT])
    shifts = sum(np.roll(shifts, j, axis=0) for j in range(-2, 3)) / 5
    # Ignore subpixel compression noise at a stationary foot.
    shifts[np.abs(shifts) < 1] = 0
    return frames[:COUNT], shifts


def idle():
    frames, shifts = samples()
    poses = []
    for shift in shifts:
        contacts = {}
        for (name, (x, rise)), (dx, dy) in zip(BOOTS.items(), shift):
            if dx or dy:
                contacts[name] = dict(x=round(x + dx, 2), rise=round(rise - dy, 2))
        poses.append(dict(contacts=contacts) if contacts else {})
    return bake("idle", frames, 24, poses, None)


# The guard comes from the old Lunge windup, so its art keeps the 652 px standing plate
# as its scale. All guard clips share the coordinates of the trimmed guard still.
GUARD_SCALE = 774 / 652


def guard_still():
    """Trim the key plate into the still the battle uses for taps, bars and shadows."""
    k = GUARD_SCALE / 1.55
    plate = key(cv2.imread(str(VIDEO.with_name("duelist_guard_key.png"))))
    ys, xs = np.where(plate[:, :, 3] > 140)
    crop = plate[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    size = (round(crop.shape[1] * k), round(crop.shape[0] * k))
    crop = cv2.resize(crop, size, interpolation=cv2.INTER_AREA)
    crop[:, :, :3] *= 255 / np.maximum(1, crop[:, :, 3:])
    Image.fromarray(np.clip(crop + 0.5, 0, 255).astype(np.uint8)).save(
        ROOT / "web/public/assets/sprites/hero_duelist_guard.webp", quality=92, method=6, alpha_quality=100)
    print("guard still", size)
    return size


def body(rgba, reach=None):
    """Keep her and her blade. The takes add speed lines and sparks that never touch either."""
    count, labels, stats, _ = cv2.connectedComponentsWithStats((rgba[:, :, 3] > 60).astype(np.uint8))
    mask = cv2.dilate((labels == 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA])).astype(np.uint8), np.ones((5, 5), np.uint8))
    rgba[mask == 0] = 0
    if reach:
        rgba[:, reach:] = 0
    return rgba


def guard_clip(name, video, plate, crop, indices, fps, size, ease=0, reach=None, lifts=None, impact=None):
    """Bake one take. `plate` is (scale, left, sole) of the key inside it, `crop` is left, top, right, bottom."""
    scale, origin, sole = plate
    k = GUARD_SCALE / scale
    left, top, right, bottom = crop
    bounds = dict(left=round((left - origin) * k, 2), bottom=round((bottom - sole - 1) * k, 2),
                  width=round((right - left) * k, 2), height=round((bottom - top) * k, 2))
    cap = cv2.VideoCapture(str(VIDEO.with_name(video)))
    if cap.get(cv2.CAP_PROP_FPS) != 24 or cap.get(cv2.CAP_PROP_FRAME_COUNT) != 192:
        raise ValueError(name)
    art, contacts = {}, {}
    for i in range(192):
        ok, frame = cap.read()
        if not ok:
            raise ValueError(f"{name} {i}")
        if i not in indices:
            continue
        rgba = body(key(frame), reach(i) if reach else None)
        ys, xs = np.where(rgba[:, :, 3] > 140)
        if xs.min() <= left or xs.max() >= right - 1 or ys.min() <= top or ys.max() >= bottom - 1:
            raise ValueError(f"Clipped {name} {i}: {xs.min(), ys.min(), xs.max(), ys.max()}")
        if lifts:
            contacts[i] = {}
            for boot, times in lifts.items():
                at, x, y, up = (np.array(v, float) for v in zip(*times))
                point = dict(x=round((float(np.interp(i, at, x)) - origin) * k, 1),
                             rise=round((sole - float(np.interp(i, at, y))) * k, 1))
                lift = round(float(np.interp(i, at, up)) * k, 1)
                contacts[i][boot] = dict(**point, lift=lift) if lift else point
        art[i] = cv2.resize(rgba[top:bottom, left:right], size, interpolation=cv2.INTER_AREA)
    cap.release()
    frames = [art[i].copy() for i in indices]
    for i in range(1, ease + 1):
        frames[-i] = cv2.addWeighted(frames[-i], i / (ease + 1), frames[0], 1 - i / (ease + 1), 0)
    clip = bake(name, frames, fps, [dict(contacts=contacts[i]) if lifts else {} for i in indices], bounds)
    return dict(**clip, impact=indices.index(impact)) if impact is not None else clip


def bake(name, frames, fps, poses, bounds, hero="duelist"):
    height, width = frames[0].shape[:2]
    assert len(frames) % STRIP == 0
    paths = []
    for start in range(0, len(frames), STRIP):
        sheet = Image.new("RGBA", (width + 2 * PAD, (height + 2 * PAD) * STRIP))
        for j, rgba in enumerate(frames[start:start + STRIP]):
            rgba[:, :, :3] *= 255 / np.maximum(1, rgba[:, :, 3:])
            image = Image.fromarray(np.clip(rgba + 0.5, 0, 255).astype(np.uint8))
            sheet.paste(image, (PAD, PAD + j * (height + PAD * 2)))
        path = OUT / f"{hero}_{name}_{start // STRIP:02}.webp"
        sheet.save(path, quality=90, method=4, alpha_quality=100)
        paths.append(str(path.relative_to(ROOT / "web/public")))
    print(name, len(frames), width, height, 'two strips MiB', round(sheet.width * sheet.height * 8 / 2**20, 2))
    return dict(fps=fps, width=width, height=height, pad=PAD, cells=STRIP, paths=paths,
                bounds=bounds, poses=poses if any(poses) else [])


def reach(i):
    """The spark at full extension begins just past the point."""
    return 1025 if 48 <= i <= 52 else None


def take(*args, **options):
    return guard_clip, args, options


def bake_take(run, args, options):
    cv2.setNumThreads(1)
    return run(*args, **options)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    guard_still()
    # The blade leaves the top of the plate from 31 to 33 and is a white streak from 40 to 47.
    # The take loses the sword between 118 and 125.
    lunge = [*range(14, 28, 2), 27, 28, 29, 30, 34, 35, 36, 36, 37, 37, 38, 38, 38, 39, 39,
             *range(48, 62), *range(62, 83, 3), *range(112, 118), 126, 127, 128, 130, *range(132, 166, 3), 168, 171, 175]
    # The blade dips below the plate around 30.
    riposte = [*range(4, 22, 2), *range(22, 29), *range(32, 49), *range(49, 72, 2), 75, 80, 85]
    takes = dict(
        idle=(idle, (), {}),
        guard=take("guard", "duelist_guard_idle.mp4", (1.55, 62, 1150), (36, 214, 668, 1160),
                         list(range(192)), 24, (381, 571), ease=5),
        lunge=take("lunge", "duelist_guard_lunge.mp4", (0.86, 330, 665), (100, 0, 1036, 680),
                         lunge, 60, (936, 680), reach=reach, impact=48,
                         # Frame, plate x and y of the painted sole, clearance above the floor.
                         lifts=dict(leftBoot=[(0, 351, 662, 0), (37, 345, 662, 0), (41, 325, 663, 0),
                                              (118, 316, 663, 0), (124, 351, 662, 0)],
                                    rightBoot=[(0, 626, 665, 0), (26, 630, 665, 0), (30, 640, 647, 18),
                                               (33, 650, 645, 20), (35, 656, 659, 6), (37, 675, 665, 0),
                                               (118, 673, 665, 0), (125, 653, 659, 6), (130, 627, 653, 12),
                                               (135, 621, 657, 8), (140, 626, 665, 0)])),
        riposte=take("riposte", "duelist_guard_riposte.mp4", (0.86, 330, 665), (228, 16, 936, 680),
                           riposte, 60, (708, 664),
                           lifts=dict(leftBoot=[(0, 351, 662, 0), (28, 357, 663, 0), (60, 351, 662, 0)],
                                      rightBoot=[(0, 626, 665, 0), (24, 622, 663, 0)]))
    )
    # One process per take. Each spends most of its time compressing strips.
    with ProcessPoolExecutor(len(takes)) as pool:
        jobs = {name: pool.submit(bake_take, *job) for name, job in takes.items()}
        data = {name: job.result() for name, job in jobs.items()}
    # A counter springs from the parry straight into the drawn-back blade.
    data["lunge"]["counterFrom"] = lunge.index(36)
    for stale in OUT.glob("duelist_*.webp"):
        if str(stale.relative_to(ROOT / "web/public")) not in {p for clip in data.values() for p in clip["paths"]}:
            stale.unlink()
    (ROOT / "web/src/duelistMotion.json").write_text(json.dumps(data, indent=2) + "\n")
