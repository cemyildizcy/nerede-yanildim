"""Reads images of handwritten lines with the TeXlet ONNX model (data files only, no code of theirs), and draws MathWriting inks.

The model, the data and every result stay in .cache/hand: the weights are AGPL-3.0-only, the inks CC BY-NC-SA 4.0."""

from __future__ import annotations

import json
import xml.etree.ElementTree as ET
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageOps

ROOT = Path(__file__).resolve().parents[2]
HAND = ROOT / ".cache" / "hand"
MODEL = HAND / "model" / "onnx" / "int8"
DATA = HAND / "data" / "mathwriting-2024-excerpt"
SVG = "{http://www.w3.org/2003/InkML}"


def ink(path):
    """(strokes, {annotation: text})"""
    root = ET.parse(path).getroot()
    notes = {a.get("type"): a.text for a in root.iter(SVG + "annotation")}
    strokes = [[tuple(float(v) for v in p.split()[:2]) for p in t.text.strip().split(",")] for t in root.iter(SVG + "trace")]
    return strokes, notes


def draw(strokes, height=160, width=5):
    """Black ink on white paper, the way a scan after thresholding looks."""
    xs, ys = [p[0] for s in strokes for p in s], [p[1] for s in strokes for p in s]
    w, h = max(xs) - min(xs) or 1, max(ys) - min(ys) or 1
    k = min(height / h, 1400 / w)
    up, m = 3, 14
    img = Image.new("L", (int((w * k + 2 * m) * up), int((h * k + 2 * m) * up)), 255)
    d = ImageDraw.Draw(img)
    r = width * up / 2
    for s in strokes:
        pts = [((x - min(xs)) * k * up + m * up, (y - min(ys)) * k * up + m * up) for x, y in s]
        if len(pts) > 1:
            d.line(pts, fill=0, width=int(width * up), joint="curve")
        for x, y in pts:
            d.ellipse([x - r, y - r, x + r, y + r], fill=0)
    return img.resize((max(1, img.width // up), max(1, img.height // up)), Image.LANCZOS)


class Reader:
    def __init__(self):
        import onnxruntime as ort
        o = ort.SessionOptions()
        o.intra_op_num_threads = 4
        self.enc = ort.InferenceSession(str(MODEL / "encoder.onnx"), o, providers=["CPUExecutionProvider"])
        self.dec = ort.InferenceSession(str(MODEL / "decoder.onnx"), o, providers=["CPUExecutionProvider"])
        self.meta = json.loads((MODEL / "onnx_meta.json").read_text())
        self.vocab = json.loads((MODEL / "tokenizer_meta.json").read_text(encoding="utf-8"))["vocab"]
        self.pre = json.loads((MODEL / "preprocess.json").read_text())
        self.shape = self.enc.get_inputs()[0].shape
        self.kind = {i.name: i.type for i in self.dec.get_inputs()}

    def prepare(self, img):
        a = np.asarray(img.convert("L"), dtype=np.float32)
        n = (a - a.min()) / max(1.0, a.max() - a.min()) * 255
        rows, cols = np.where(n < 200)
        if len(rows):
            img = img.crop((cols.min(), rows.min(), cols.max() + 1, rows.max() + 1))
        size = self.meta["image_size"]
        img = img.convert("L")
        k = min(size / img.width, size / img.height)
        img = img.resize((max(1, round(img.width * k)), max(1, round(img.height * k))), Image.BILINEAR)
        dw, dh = size - img.width, size - img.height
        img = ImageOps.expand(img, (dw // 2, dh // 2, dw - dw // 2, dh - dh // 2), fill=self.pre["pad_fill"])
        x = (np.asarray(img, dtype=np.float32) / 255 - self.pre["image_mean"]) / self.pre["image_std"]
        channels = self.shape[1] if isinstance(self.shape[1], int) else 1
        return np.repeat(x[None, None], channels, axis=1)

    def __call__(self, img, limit=200):
        cross = dict(zip([o.name for o in self.enc.get_outputs()], self.enc.run(None, {self.enc.get_inputs()[0].name: self.prepare(img)})))
        m = self.meta
        half = next(iter(cross.values())).dtype
        past = {f"past_{q}_{i}": np.zeros((1, m["heads"], 0, m["head_dim"]), dtype=half) for i in range(m["layers"]) for q in "kv"}
        ids, out = [m["bos"]], []
        names = [o.name for o in self.dec.get_outputs()]
        while len(out) < limit:
            got = dict(zip(names, self.dec.run(None, {"input_ids": np.array([[ids[-1]]], dtype=np.int64), **past, **cross})))
            t = int(got["logits"].reshape(-1, m["vocab_size"])[-1].argmax())
            if t == m["eos"]:
                break
            out.append(t)
            ids.append(t)
            past = {k: got[k.replace("past", "present")] for k in past}
        return " ".join(self.vocab[t] for t in out)


if __name__ == "__main__":
    r = Reader()
    print(r.shape, r.kind["input_ids"])
    for p in sorted((DATA / "test").glob("*.inkml"))[:12]:
        s, notes = ink(p)
        print(notes.get("normalizedLabel") or notes.get("label"), "\n     ", r(draw(s)))
