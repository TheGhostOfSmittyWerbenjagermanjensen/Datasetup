# SPDX-License-Identifier: MIT
"""Draws the small picture set used for the README's screenshots (docs/screenshots.js).
    python docs/sample_images.py <folder>
Needs Pillow. The pictures are simple drawings made here, so they can be published freely."""
import os
import sys
from PIL import Image, ImageDraw, ImageFilter

W, H = 1200, 900


def scene(sky, hill, far, coat, hair, shift=0, sun=True, head_only=False):
    im = Image.new("RGB", (W, H), sky)
    d = ImageDraw.Draw(im)
    if sun:
        d.ellipse((880, 90, 1020, 230), fill=(250, 226, 150))
    d.polygon([(0, 560), (260, 380), (520, 520), (800, 340), (1200, 540), (1200, 900), (0, 900)], fill=far)
    d.ellipse((-300, 560, 800, 1400), fill=hill)
    d.ellipse((500, 620, 1600, 1500), fill=tuple(max(0, c - 14) for c in hill))
    for x, y, s in ((150, 520, 1.0), (1010, 600, 0.8)):                         # two trees
        d.rectangle((x - 8 * s, y, x + 8 * s, y + 90 * s), fill=(86, 62, 48))
        d.ellipse((x - 60 * s, y - 110 * s, x + 60 * s, y + 20 * s), fill=(52, 104, 76))
    x = 560 + shift                                                            # the figure
    fig = Image.new("L", (W, H), 0)
    f = ImageDraw.Draw(fig)
    for dr, colour in ((d, None), (f, 255)):
        c = (lambda col: colour if colour is not None else col)
        if colour is None or not head_only:                                          # a mask of the head alone leaves these out
            dr.rounded_rectangle((x - 62, 760, x - 12, 880), 16, fill=c((48, 52, 70)))   # legs
            dr.rounded_rectangle((x + 12, 760, x + 62, 880), 16, fill=c((48, 52, 70)))
            dr.rounded_rectangle((x - 105, 400, x + 105, 790), 60, fill=c(coat))         # coat
            dr.rounded_rectangle((x - 150, 430, x - 100, 690), 24, fill=c(coat))         # arms
            dr.rounded_rectangle((x + 100, 430, x + 150, 690), 24, fill=c(coat))
        dr.rectangle((x - 22, 360, x + 22, 420), fill=c((224, 178, 150)))            # neck
        dr.ellipse((x - 78, 220, x + 78, 390), fill=c((232, 188, 160)))              # head
        dr.pieslice((x - 86, 205, x + 86, 380), 180, 360, fill=c(hair))              # hair
        dr.rounded_rectangle((x - 86, 285, x - 62, 400), 10, fill=c(hair))
        dr.rounded_rectangle((x + 62, 285, x + 86, 400), 10, fill=c(hair))
    d.ellipse((x - 34, 300, x - 18, 316), fill=(50, 50, 60))
    d.ellipse((x + 18, 300, x + 34, 316), fill=(50, 50, 60))
    d.arc((x - 26, 320, x + 26, 356), 20, 160, fill=(150, 80, 80), width=4)
    return im.filter(ImageFilter.GaussianBlur(0.6)), fig


TAGS = ["1girl, solo, standing, yellow coat, blue hair, short hair, meadow, hills, tree, sun, blue sky, outdoors",
        "1girl, solo, standing, blue coat, black hair, short hair, meadow, hills, tree, sun, sunset, outdoors",
        "1girl, solo, standing, yellow coat, brown hair, short hair, meadow, hills, tree, dusk, outdoors"]
CAPTIONS = ["A figure in a yellow coat stands in a meadow between two trees, with hills behind and the sun in a clear sky.",
            "A figure in a blue coat stands to the left in a meadow at sunset, with hills and two trees behind.",
            "A figure in a yellow coat stands in a meadow at dusk, with dark hills behind."]


def main(out):
    os.makedirs(out, exist_ok=True)
    sets = [("meadow_01", (150, 196, 232), (104, 160, 96), (120, 150, 170), (236, 200, 80), (60, 70, 110), 0, True),   # no red or brown: the mask is shown in red
            ("meadow_02", (236, 190, 150), (120, 150, 90), (150, 130, 150), (60, 110, 170), (30, 30, 36), -120, True),
            ("meadow_03", (120, 140, 190), (80, 120, 100), (90, 100, 140), (210, 170, 60), (150, 90, 50), 90, False),
            ("meadow_04", (190, 220, 230), (140, 170, 110), (150, 170, 180), (110, 70, 140), (200, 190, 170), 30, True)]
    for i, (name, sky, hill, far, coat, hair, shift, sun) in enumerate(sets):
        im, fig = scene(sky, hill, far, coat, hair, shift, sun, head_only=(i == 0))   # the first one's mask is half done
        im.save(os.path.join(out, name + ".jpg"), quality=92)
        if i < 2:                                                             # the first two already have a mask
            fig.filter(ImageFilter.GaussianBlur(1.2)).save(os.path.join(out, name + "-masklabel.png"))
        if i < 3:                                                             # and the first three have tags and a caption
            with open(os.path.join(out, name + ".txt"), "w", encoding="utf-8") as fh:
                fh.write(TAGS[i])
            with open(os.path.join(out, name + ".caption"), "w", encoding="utf-8") as fh:
                fh.write(CAPTIONS[i])
        if i == 0:                                                            # copies for the picture of duplicate finding, kept aside
            extra = os.path.join(out, "_extra")
            os.makedirs(extra, exist_ok=True)
            im.resize((W // 2, H // 2), Image.LANCZOS).save(os.path.join(extra, "meadow_01_small.jpg"), quality=80)
            im.save(os.path.join(extra, "meadow_01_copy.png"))


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "sample_set")
