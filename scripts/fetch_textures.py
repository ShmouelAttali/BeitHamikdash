#!/usr/bin/env python3
"""Download the CC0 Poly Haven textures used by the simulator and convert them to WebP.

Run from the repo root:  python3 scripts/fetch_textures.py
Output: public/textures/<name>_{diff,nor,rough}.webp (committed to the repo).
"""
import io
import json
import sys
import urllib.request

from PIL import Image, ImageEnhance, ImageOps

OUT = 'public/textures'

# name -> (resolution, colour adjustment)
TEXTURES = {
    'marble_01': ('2k', None),               # limestone slabs: Azara paving
    'rock_tile_floor': ('1k', 'warmstone'),    # Har HaBayit / Ezrat Nashim paving
    'large_sandstone_blocks': ('2k', 'limestone'),  # court walls (cropped, see CROP)
    'dry_ground_rocks': ('1k', None),        # hillsides
    'castle_wall_varriation': ('1k', 'whitewash'),  # whole stones, whitewashed: Mizbeach and kevesh
    'rough_wood': ('1k', None),              # wood of the ma'arachah
    'japanese_cedar_planks': ('1k', None),   # cedar beams and doors
}
# Only the four plain courses between the photo's cornices, saved under another name. The
# places of the joints between the stones are written in src/world/stoneShader.ts.
CROP = {'large_sandstone_blocks': ('sandstone_courses', (0, 410, 2048, 1665))}
MAPS = {'diff': 'Diffuse', 'nor': 'nor_gl', 'rough': 'Rough'}


def fetch(url: str) -> bytes:
    req = urllib.request.Request(url, headers={'User-Agent': 'beithamikdash-texture-fetch/1.0'})
    with urllib.request.urlopen(req) as r:
        return r.read()


def adjust(img: Image.Image, mode: str | None) -> Image.Image:
    if mode is None:
        return img
    if mode == 'lighten':
        return ImageEnhance.Brightness(img).enhance(1.15)
    grey = ImageOps.autocontrast(ImageOps.grayscale(img), cutoff=1)
    if mode == 'limestone':
        # weathered dark sandstone -> pale golden Jerusalem limestone
        return ImageOps.colorize(grey, black=(120, 104, 82), white=(246, 236, 214), mid=(206, 188, 158))
    if mode == 'warmstone':
        return ImageOps.colorize(grey, black=(104, 96, 82), white=(242, 234, 216), mid=(196, 184, 162))
    if mode == 'whitewash':
        return ImageOps.colorize(grey, black=(150, 144, 134), white=(250, 248, 242), mid=(226, 222, 212))
    raise ValueError(mode)


def main() -> None:
    for name, (res, mode) in TEXTURES.items():
        files = json.loads(fetch(f'https://api.polyhaven.com/files/{name}'))
        for short, key in MAPS.items():
            url = files[key][res]['jpg']['url']
            img = Image.open(io.BytesIO(fetch(url))).convert('RGB')
            if short == 'diff':
                img = adjust(img, mode)
            if short == 'rough':
                img = img.convert('L')
            out, box = CROP.get(name, (name, None))
            if box:
                img = img.crop(box)
            q = {'diff': 82, 'nor': 88, 'rough': 75}[short]
            path = f'{OUT}/{out}_{short}.webp'
            img.save(path, 'WEBP', quality=q, method=6)
            print(path, file=sys.stderr)


if __name__ == '__main__':
    main()
