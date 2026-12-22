"""Cut the interface's opal from the painted one.

Facet colors are sampled from the blade of Ondine's scythe, then laid out as flat,
hard-edged shards that repeat without a seam. Writes three cuts to web/public/assets:
opal.webp for plates and the wordmark, opal_rim.webp with deeper color for thin rims, and
opal_fire.webp, the same shards as opal.webp in the colors they turn when light crosses them.

    python3 Scripts/opal_texture.py
"""
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
ASSETS = ROOT / "web/public/assets"
WIDTH, HEIGHT, OVER = 480, 240, 3
FACETS = 84


def blade_colors() -> np.ndarray:
    """Pale pixels of the blade, without its ink lines or the night behind it."""
    art = np.asarray(Image.open(ASSETS / "cards/weapon_hero_ondine.webp").convert("RGB"), float)
    blade = art[60:260, 60:440].reshape(-1, 3)
    pale = blade[blade.min(axis=1) > 165]
    # Keep the tints. Most of the blade is plain pearl.
    tint = pale.max(axis=1) - pale.min(axis=1)
    return pale[tint > np.quantile(tint, 0.72)]


def cut(name: str, tint: float, pearls: float, glare: float, turn: float = 0) -> None:
    rng = np.random.default_rng(11)
    colors = blade_colors()
    w, h = WIDTH * OVER, HEIGHT * OVER
    y, x = np.mgrid[0:h, 0:w].astype(float)
    seeds = rng.uniform((0, 0), (w, h), (FACETS, 2))
    best = np.full((h, w), np.inf)
    owner = np.zeros((h, w), int)
    for i, (sx, sy) in enumerate(seeds):
        # Wrapped distance, stretched along one diagonal like the strokes on the blade.
        dx = (x - sx + w / 2) % w - w / 2
        dy = (y - sy + h / 2) % h - h / 2
        along, across = dx * 0.6 + dy * 0.8, dx * 0.8 - dy * 0.6
        d = np.hypot(along * 0.3, across)
        near = d < best
        best[near], owner[near] = d[near], i
    # Take hues evenly around the wheel, or the blade's blues crowd out its rose and lilac.
    hue = np.arctan2(np.sqrt(3) * (colors[:, 1] - colors[:, 2]), 2 * colors[:, 0] - colors[:, 1] - colors[:, 2])
    colors = colors[np.argsort(hue)]
    order = np.sort(hue)
    picks = np.array([colors[min(np.searchsorted(order, a), len(colors) - 1)]
                      for a in (rng.permutation(np.linspace(-np.pi, np.pi, FACETS, endpoint=False)) + turn + np.pi) % (2 * np.pi) - np.pi])
    mean = picks.mean(axis=1, keepdims=True)
    picks = np.clip(np.maximum(mean, 212) + (picks - mean) * tint, 0, 255)
    pearl = rng.random(FACETS) < pearls
    picks[pearl] = np.array([240, 236, 243])
    # Each shard pales toward one edge, as light crosses it.
    dx = (x - seeds[owner, 0] + w / 2) % w - w / 2
    light = np.clip(0.3 + dx / (w * 0.09), 0, 1)[..., None] * glare
    shaded = picks[owner] * (1 - light) + np.array([246, 243, 247]) * light
    out = Image.fromarray(shaded.astype(np.uint8))
    out.resize((WIDTH, HEIGHT), Image.LANCZOS).save(ASSETS / name, quality=88, method=6)


if __name__ == "__main__":
    cut("opal.webp", tint=1.25, pearls=0.36, glare=0.7)
    cut("opal_fire.webp", tint=3.4, pearls=0, glare=0.2, turn=2.2)
    # A thin rim shows far less color than a whole plate.
    cut("opal_rim.webp", tint=2.7, pearls=0.1, glare=0.25)
