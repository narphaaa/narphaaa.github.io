# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["onnxruntime", "numpy", "pillow", "scipy"]
# ///
"""uv run scripts/depth.py src/static/photos/helvellyn.webp [more photos]

gets a photo ready for "go in" (src/js/goin.js). it makes two files:
  photos/depth/   how close everything is. red is the photo, green is what's behind the close things
  photos/behind/  a guess at what's behind the close things, for when they move out of the way

it all runs on your computer, the photo doesn't get sent anywhere. the first run downloads two models, 310 MB:
  https://huggingface.co/onnx-community/depth-anything-v2-small  how close things are (Apache 2.0)
  https://huggingface.co/Carve/LaMa-ONNX                         what's behind them (Apache 2.0)
"""
import os
import sys
import urllib.request
from pathlib import Path

import numpy as np
import onnxruntime
from PIL import Image, ImageFilter, ImageOps
from scipy import ndimage

HUB = 'https://huggingface.co'
DEPTH = 'depth.onnx', f'{HUB}/onnx-community/depth-anything-v2-small/resolve/main/onnx/model.onnx'
BEHIND = 'behind.onnx', f'{HUB}/Carve/LaMa-ONNX/resolve/c3c0c9e468934d62e79c329e35d82dd09ff8c444/lama_fp32.onnx'
MODELS = Path(os.environ.get('DEPTH_MODELS', Path.home() / '.cache/narphaaa.github.io'))


def model(name, url):
    file = MODELS / name
    if not file.exists():
        print(f'getting {url}')
        MODELS.mkdir(parents=True, exist_ok=True)
        part = file.with_suffix('.part')
        urllib.request.urlretrieve(url, part)
        part.rename(file)
    return onnxruntime.InferenceSession(str(file), providers=['CPUExecutionProvider'])


def closeness(session, photo):
    # the model wants sizes that divide by 14. looking at it mirrored as well evens out its mistakes.
    scale = 1008 / max(photo.size)
    size = tuple(round(v * scale / 14) * 14 for v in photo.size)
    looks = []
    for turn in (lambda i: i, ImageOps.mirror):
        x = np.asarray(turn(photo).resize(size, Image.BICUBIC), np.float32) / 255
        x = (x - np.float32([0.485, 0.456, 0.406])) / np.float32([0.229, 0.224, 0.225])
        looks.append(session.run(None, {'pixel_values': x.transpose(2, 0, 1)[None]})[0][0])
    both = (looks[0] + looks[1][:, ::-1]) / 2
    low, high = np.percentile(both, 0.5), np.percentile(both, 99.8)
    return Image.fromarray((np.clip((both - low) / (high - low), 0, 1) * 255).round().astype(np.uint8))


def crisp(depth):
    # the edges come out a bit soft, and soft edges stretch when the camera moves. snap them to one side or the other,
    # then grow the close things slightly so their outline moves with them.
    for _ in range(2):
        near, far = (np.asarray(depth.filter(f(9)), np.int16) for f in (ImageFilter.MaxFilter, ImageFilter.MinFilter))
        here = np.asarray(depth, np.int16)
        snapped = np.where(near - here <= here - far, near, far)
        depth = Image.fromarray(np.where(near - far > 24, snapped, here).astype(np.uint8))
    return depth.filter(ImageFilter.MaxFilter(3))


def hidden(depth):
    """where something close might move and show what's behind it, and how close that would be."""
    here = np.asarray(depth, np.float32) / 255
    far = ndimage.minimum_filter(here, 7)
    edge = here - far > 0.07
    if not edge.any():
        return np.zeros_like(edge), depth
    away, nearest = ndimage.distance_transform_edt(~edge, return_indices=True)
    back = far[tuple(nearest)]
    mask = (away < here.shape[1] * 0.22) & (here > back + 0.025)
    # even out the guess, using only the guessed bits.
    weight = ndimage.gaussian_filter(mask.astype(np.float32), 7)
    smooth = ndimage.gaussian_filter(back * mask, 7) / np.maximum(weight, 1e-3)
    back = np.where(mask, np.minimum(smooth, here), here)
    return mask, Image.fromarray((back * 255).round().astype(np.uint8))


def fill(session, photo, mask):
    # the model only does 512 by 512. it's behind things and only shows for a moment, so that's plenty.
    grown = Image.fromarray(mask).convert('L').resize(photo.size).filter(ImageFilter.MaxFilter(13))
    x = np.asarray(photo.resize((512, 512), Image.LANCZOS), np.float32).transpose(2, 0, 1)[None] / 255
    m = (np.asarray(grown.resize((512, 512), Image.NEAREST), np.float32)[None, None] > 127).astype(np.float32)
    guess = session.run(None, {'image': x, 'mask': m})[0][0].transpose(1, 2, 0)
    guess = Image.fromarray(np.clip(guess, 0, 255).astype(np.uint8)).resize(photo.size, Image.BICUBIC)
    whole = Image.composite(guess, photo, grown.filter(ImageFilter.GaussianBlur(2)))
    # the rest never gets seen. blurring it makes the file a lot smaller.
    return Image.composite(whole, photo.filter(ImageFilter.GaussianBlur(20)), grown.filter(ImageFilter.MaxFilter(41)))


if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    see, imagine = model(*DEPTH), model(*BEHIND)
    for path in map(Path, sys.argv[1:]):
        photo = Image.open(path).convert('RGB')
        depth = crisp(closeness(see, photo))
        mask, back = hidden(depth)
        for folder, image, how in (
            ('depth', Image.merge('RGB', (depth, back, Image.new('L', depth.size))), {'lossless': True}),
            ('behind', fill(imagine, photo, mask).resize((800, round(800 * photo.height / photo.width)), Image.LANCZOS), {'quality': 72}),
        ):
            out = path.parent / folder / f'{path.stem}.webp'
            out.parent.mkdir(exist_ok=True)
            image.save(out, method=6, **how)
            print(f'{out} {out.stat().st_size / 1024:.0f} KB')
