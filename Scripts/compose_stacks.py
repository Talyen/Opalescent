"""Builds the Whispering Stacks battlefield from two finished paintings: the Archive's shelves above, the Glass Kilns
flagstones below, recast in the library's cool light. The Archive itself has furniture where fighters stand.
Run from the repository root: python3 Scripts/compose_stacks.py"""
import numpy as np
from PIL import Image

BG = "web/public/assets/bg/"
W, H = 2720, 1530
SEAM = int(H * 0.49)
LUMA = np.array([0.3, 0.59, 0.11])


def luma(pixels):
    return (pixels * LUMA).sum(-1)


archive = Image.open(BG + "bg_archive.webp").convert("RGB")
wall = np.asarray(archive.crop((0, 300, archive.width, 868)).resize((W, SEAM), Image.LANCZOS)).astype(float) * 1.25 + 4

kilns = Image.open(BG + "bg_glass_kilns.webp").convert("RGB").resize((W, H), Image.LANCZOS)
stone = np.asarray(kilns.crop((0, int(H * 0.56), W, H)).resize((W, H - SEAM), Image.LANCZOS)).astype(float)
grey = luma(stone)
floor = np.stack([grey * 0.62, grey * 0.66, grey * 0.80], -1) * 0.75 + stone * 0.18
rows, columns = np.mgrid[0:H - SEAM, 0:W]
depth = H - SEAM
# Brightest under the skylight, and dark where the floor meets the shelves.
pool = np.exp(-(((columns - W / 2) / (W * 0.36)) ** 2 + ((rows - depth * 0.45) / (depth * 0.55)) ** 2))
floor *= (62 / np.median(luma(floor))) * (0.72 + 0.75 * pool)[..., None]
floor *= np.clip(0.35 + rows / 90, 0, 1)[..., None]

scene = np.clip(np.concatenate([wall, floor]), 0, 255).astype("uint8")
Image.fromarray(scene).save(BG + "bg_whispering_stacks.webp", quality=86, method=6)
