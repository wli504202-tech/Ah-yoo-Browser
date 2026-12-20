#!/usr/bin/env python3
"""Generate Ah yoo~ Store cover artwork into assets/store-covers/.

Cropped covers come from the approved store concept-A artwork
(2048x1152): the launcher rocket hero and the eight card artworks.
Coordinates were measured on that image and inset a few px so no card
border / caption text is carried over. Items with no concept artwork
(CLI English, Taiwan-stock English) are drawn programmatically in the
same style: dark gradient + geometry/chart + big title typography,
each with its own accent colour.

Usage: python3 scripts/make-store-covers.py [path-to-concept.webp]
Default concept path: ~/workspace/imagine_media/<concept-A file>.
"""
import math
import os
import random
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
OUT = os.path.join(ROOT, "assets", "store-covers")
DEFAULT_CONCEPT = os.path.expanduser(
    "~/workspace/imagine_media/"
    "media-generation-16-9-widescreen-ui-concept-scr-0-"
    "63fc9fe8-a743-41d2-9889-b213089e71d1.webp")

# name -> crop box (left, upper, right, lower) on the 2048x1152 concept.
# Card columns x: 192-596 / 612-1012 / 1028-1428 / 1444-1848,
# cover rows y: 566-742 / 843-1010. Hero: right-hand rocket area only,
# bottom trimmed above the concept's carousel dots.
CROPS = {
    "hero-launcher": (862, 160, 1842, 464),
    "launcher":      (862, 160, 1842, 464),
    "browser":       (195, 569, 593, 740),
    "aicity":        (615, 569, 1009, 740),
    "backup":        (1031, 569, 1425, 740),
    "deepfetch":     (1447, 569, 1845, 740),
    "bgplayer":      (195, 846, 593, 1008),
    "cli-zh":        (615, 846, 1009, 1008),
    "stock-zh":      (1031, 846, 1425, 1008),
    "glassflow":     (1447, 846, 1845, 1008),
}

FONT_BOLD = "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"
FONT_REG = "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"
FONT_MONO = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono-Bold.ttf"


def font(path, size):
    return ImageFont.truetype(path, size)


def gradient(w, h, top, bottom, glow=None, glow_xy=(0.78, 0.3)):
    img = Image.new("RGB", (w, h))
    px = img.load()
    for y in range(h):
        t = y / max(1, h - 1)
        row = tuple(int(top[i] + (bottom[i] - top[i]) * t) for i in range(3))
        for x in range(w):
            px[x, y] = row
    if glow:
        layer = Image.new("RGB", (w, h), (0, 0, 0))
        d = ImageDraw.Draw(layer)
        cx, cy = int(w * glow_xy[0]), int(h * glow_xy[1])
        r = int(w * 0.42)
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=glow)
        layer = layer.filter(ImageFilter.GaussianBlur(90))
        img = Image.blend(img, Image.blend(img, layer, 0.55), 0.8)
    return img


def wave_lines(d, w, h, colour, base=0.78, amp=26, lines=5):
    for i in range(lines):
        pts = []
        for x in range(0, w + 8, 8):
            y = h * base + math.sin(x / 130.0 + i * 0.55) * amp \
                + math.sin(x / 47.0 + i) * 6 + i * 9
            pts.append((x, y))
        alpha = max(40, 190 - i * 34)
        d.line(pts, fill=colour + (alpha,), width=3)


def draw_cli_en():
    """Computer-good-CLI-ENGLISH: navy terminal window, blue accent."""
    w, h = 960, 432
    img = gradient(w, h, (4, 14, 38), (2, 6, 20), glow=(10, 60, 160))
    ov = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(ov)
    wave_lines(d, w, h, (56, 150, 255), base=0.86, amp=18, lines=4)
    img = Image.alpha_composite(img.convert("RGBA"), ov)
    d = ImageDraw.Draw(img)
    # terminal window
    d.rounded_rectangle([64, 48, 896, 336], 18, fill=(5, 12, 28, 235),
                        outline=(70, 140, 255, 200), width=2)
    d.line([64, 102, 896, 102], fill=(70, 140, 255, 90), width=2)
    for i, c in enumerate([(248, 113, 113), (251, 191, 36), (52, 211, 153)]):
        d.ellipse([92 + i * 34, 66, 110 + i * 34, 84], fill=c + (255,))
    mono = font(FONT_MONO, 30)
    lines = [("> computer-good --init", (125, 211, 252)),
             ("> system ready_", (52, 255, 170)),
             ("> status: online", (52, 255, 170)),
             ("~/ah-yoo >>", (147, 197, 253))]
    for i, (text, colour) in enumerate(lines):
        d.text((104, 124 + i * 50), text, font=mono, fill=colour + (255,))
    # big title block, bottom-left over the wave
    d.text((64, 356), "Computer-good CLI", font=font(FONT_BOLD, 44),
           fill=(255, 255, 255, 255), stroke_width=2, stroke_fill=(2, 8, 24, 255))
    d.text((660, 372), "ENGLISH", font=font(FONT_BOLD, 34),
           fill=(96, 190, 255, 255), stroke_width=2, stroke_fill=(2, 8, 24, 255))
    return img.convert("RGB")


def draw_stock_en():
    """Taiwan Stock bot (English): teal candlestick chart, no fake returns."""
    w, h = 960, 432
    img = gradient(w, h, (2, 32, 34), (1, 14, 18), glow=(0, 110, 100),
                   glow_xy=(0.72, 0.25))
    d = ImageDraw.Draw(img, "RGBA")
    # grid
    for gx in range(80, w - 40, 80):
        d.line([gx, 40, gx, h - 110], fill=(45, 212, 191, 36), width=1)
    for gy in range(60, h - 100, 56):
        d.line([48, gy, w - 48, gy], fill=(45, 212, 191, 36), width=1)
    # candlesticks trending up (decorative chart, no numbers)
    random.seed(7)
    price = 300.0
    closes = []
    for i in range(22):
        x = 70 + i * 38
        drift = -7.5
        open_ = price
        close = price + drift + random.uniform(-16, 10)
        hi = min(open_, close) - random.uniform(4, 20)
        lo = max(open_, close) + random.uniform(4, 20)
        up = close < open_
        colour = (45, 255, 190, 255) if up else (251, 113, 133, 255)
        d.line([x + 9, hi, x + 9, lo], fill=colour, width=3)
        d.rounded_rectangle([x, min(open_, close), x + 18, max(open_, close)],
                            3, fill=colour)
        closes.append((x + 9, close))
        price = close
    d.line(closes, fill=(153, 246, 228, 220), width=3)
    # title block bottom-left on a dark plate
    d.rounded_rectangle([44, 300, 632, 404], 16, fill=(1, 18, 20, 215),
                        outline=(45, 212, 191, 160), width=2)
    d.text((72, 316), "Taiwan Stock", font=font(FONT_BOLD, 52),
           fill=(255, 255, 255, 255))
    d.text((74, 372), "VIRTUAL TRADING · AI ANALYSIS",
           font=font(FONT_BOLD, 24), fill=(94, 234, 212, 255))
    return img


def main():
    concept = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_CONCEPT
    os.makedirs(OUT, exist_ok=True)
    src = Image.open(concept).convert("RGB")
    if src.size != (2048, 1152):
        print(f"warning: concept is {src.size}, crop boxes assume 2048x1152")
    for name, box in CROPS.items():
        cover = src.crop(box)
        path = os.path.join(OUT, name + ".jpg")
        cover.save(path, quality=90)
        print(f"{name}.jpg {cover.size} {os.path.getsize(path)}B")
    for name, maker in [("cli-en", draw_cli_en), ("stock-en", draw_stock_en)]:
        cover = maker()
        path = os.path.join(OUT, name + ".png")
        cover.save(path, optimize=True)
        print(f"{name}.png {cover.size} {os.path.getsize(path)}B")


if __name__ == "__main__":
    main()
