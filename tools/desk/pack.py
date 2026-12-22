"""Cleans the faint veil of the shadow catcher and writes small WebP files into public/desk."""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

src, out = Path(sys.argv[1]), Path("public/desk")
out.mkdir(parents=True, exist_ok=True)
for f, width in (("pen-red-hold", 720), ("pen-red", 1000), ("eraser", 460), ("sharpener", 320)):
    im = Image.open(src / f"{f}.png").convert("RGBA")
    a = np.asarray(im).astype(float)
    alpha = a[..., 3] / 255
    dark = a[..., :3].max(axis=2) < 40  # only the shadow is thinned, never the object
    h, w = alpha.shape
    y, x = np.mgrid[0:h, 0:w]
    edge = np.clip(np.minimum.reduce([x, y, w - 1 - x, h - 1 - y]) / (0.09 * min(w, h)), 0, 1)
    thin = np.clip((alpha - 0.07) / 0.93, 0, 1) * edge * 0.8
    a[..., 3] = np.where(dark, thin, alpha) * 255
    im = Image.fromarray(a.astype("uint8"))
    im = im.resize((width, round(width * h / w)), Image.LANCZOS)
    im.save(out / f"{f}.webp", quality=84, method=6)
    print(f, im.size, (out / f"{f}.webp").stat().st_size)
