#!/usr/bin/env python3
"""Generate the Kaustav Fitness app icons (deep green tile, sun-yellow mark).

Run from the project root:  python3 scripts/generate_icons.py
Requires Pillow (PIL). Outputs go to public/ (icons, apple-touch-icon, favicon.svg).
"""

from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"
ICONS = PUBLIC / "icons"

GREEN = (20, 67, 47)      # #14432F brand green
GREEN_2 = (29, 91, 65)    # #1D5B41 lighter green
SUN = (242, 179, 61)      # #F2B33D sun yellow
CREAM = (255, 253, 248)   # #FFFDF8

# Dumbbell shapes on a 64 x 64 grid: (x, y, w, h, radius)
SHAPES = [
    (11.0, 22.5, 5.5, 19.0, 2.7),   # outer plate, left
    (17.0, 17.5, 7.5, 29.0, 3.6),   # inner plate, left
    (39.5, 17.5, 7.5, 29.0, 3.6),   # inner plate, right
    (47.5, 22.5, 5.5, 19.0, 2.7),   # outer plate, right
    (22.5, 28.0, 19.0, 8.0, 4.0),   # bar
]


def gradient(size: int) -> Image.Image:
    n = 128
    small = Image.new("RGB", (n, n))
    px = small.load()
    for y in range(n):
        for x in range(n):
            t = (x + y) / (2 * (n - 1))
            px[x, y] = tuple(round(GREEN[i] + (GREEN_2[i] - GREEN[i]) * t) for i in range(3))
    return small.resize((size, size), Image.Resampling.BICUBIC)


def draw_glyph(draw: ImageDraw.ImageDraw, cx: float, cy: float, unit: float, color: tuple) -> None:
    """Draw the dumbbell glyph centred at (cx, cy); unit is pixels per 64-grid step."""
    for x, y, w, h, r in SHAPES:
        x0 = cx + (x - 32.0) * unit
        y0 = cy + (y - 32.0) * unit
        draw.rounded_rectangle(
            [round(x0), round(y0), round(x0 + w * unit), round(y0 + h * unit)],
            radius=max(1, round(r * unit)),
            fill=color,
        )


def mark(size: int, tile_ratio: float, rounded: bool, glyph_scale: float = 1.0) -> Image.Image:
    """Green tile with a centred sun-yellow rounded square holding a green dumbbell."""
    s = size * 2
    bg = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    grad = gradient(s).convert("RGBA")
    if rounded:
        mask = Image.new("L", (s, s), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, s - 1, s - 1], radius=round(s * 0.235), fill=255)
        bg.paste(grad, (0, 0), mask)
    else:
        bg.paste(grad, (0, 0))

    draw = ImageDraw.Draw(bg)
    tile = s * tile_ratio
    x0 = (s - tile) / 2.0
    y0 = (s - tile) / 2.0
    draw.rounded_rectangle([x0, y0, x0 + tile, y0 + tile], radius=round(tile * 0.24), fill=SUN)
    draw_glyph(draw, s / 2.0, s / 2.0, (tile * glyph_scale) / 64.0, GREEN)
    return bg.resize((size, size), Image.Resampling.LANCZOS)


def main() -> None:
    ICONS.mkdir(parents=True, exist_ok=True)

    mark(192, 0.66, True).save(ICONS / "icon-192.png", optimize=True)
    mark(512, 0.66, True).save(ICONS / "icon-512.png", optimize=True)
    mark(512, 0.56, False).save(ICONS / "icon-maskable-512.png", optimize=True)
    mark(180, 0.62, False).convert("RGB").save(PUBLIC / "apple-touch-icon.png", optimize=True)

    svg_shapes = "\n".join(
        f'    <rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{r}"/>' for x, y, w, h, r in SHAPES
    )
    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="Kaustav Fitness">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#14432F"/>
      <stop offset="1" stop-color="#1D5B41"/>
    </linearGradient>
  </defs>
  <rect width="64" height="64" rx="15" fill="url(#bg)"/>
  <rect x="11" y="11" width="42" height="42" rx="10" fill="#F2B33D"/>
  <g fill="#14432F" transform="translate(11 11) scale(0.65625)">
{svg_shapes}
  </g>
</svg>
"""
    (PUBLIC / "favicon.svg").write_text(svg, encoding="utf-8")
    print("Generated icons in", ICONS, "and favicon.svg / apple-touch-icon.png")


if __name__ == "__main__":
    main()
