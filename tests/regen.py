# SPDX-License-Identifier: MIT
from PIL import Image
import numpy as np, os, shutil
shutil.rmtree('data', ignore_errors=True); os.makedirs('data/sub'); rng = np.random.default_rng(1); W, H = 320, 240
def img(name): Image.fromarray(rng.integers(0, 255, (H, W, 3), dtype=np.uint8)).save('data/' + name, quality=90)
grad = np.tile(np.linspace(0, 255, W).astype(np.uint8), (H, 1)); grad[60:180, 80:240] = 255
alpha = np.zeros((H, W), np.uint8); alpha[60:180, 80:240] = 255; alpha[100:140, 120:200] = 128; bw = grad > 127
img('a_gray8.jpg'); Image.fromarray(grad).save('data/a_gray8-masklabel.png')
img('b_gray16.png'); Image.fromarray(grad.astype(np.uint16) * 257).save('data/b_gray16-masklabel.png')
img('c_rgb.png'); Image.fromarray(np.stack([grad, grad, grad], -1)).save('data/c_rgb-masklabel.png')
img('d_rgba.png'); Image.fromarray(np.dstack([np.full((H, W, 3), 255, np.uint8), alpha])).save('data/d_rgba-masklabel.png')
img('e_la.png'); Image.fromarray(np.dstack([grad, alpha])).save('data/e_la-masklabel.png')
img('f_1bit.png'); Image.fromarray(bw).convert('1').save('data/f_1bit-masklabel.png')
img('g_palette.png'); Image.fromarray((grad // 64 * 85).astype(np.uint8)).convert('P').save('data/g_palette-masklabel.png')
img('h_webp.png'); Image.fromarray(grad).save('data/h_webp-masklabel.webp', lossless=True)
img('i_nomask.jpg'); img('j_halfsize.png'); Image.fromarray(grad).resize((W // 2, H // 2), Image.BILINEAR).save('data/j_halfsize-masklabel.png')
img('sub/k_sub.png'); Image.fromarray(grad).save('data/sub/k_sub-masklabel.png'); open('data/a_gray8.txt', 'w').write('tag')
grad_a, alpha_a = grad.copy(), alpha.copy()
shutil.rmtree('data2', ignore_errors=True); os.makedirs('data2'); rng = np.random.default_rng(3)
def img2(n, size): Image.fromarray(rng.integers(0, 255, (size[1], size[0], 3), dtype=np.uint8)).save('data2/' + n, quality=90)
H = W = 600; yy, xx = np.mgrid[0:H, 0:W]; ang = np.arctan2(yy - 300, xx - 300); r = np.hypot(xx - 300, yy - 300)
edge = 200 + 6 * np.sign(np.sin(ang * 40)) + 10 * (np.sin(ang * 9) > 0.95) - 12 * (np.sin(ang * 7 + 1) > 0.97)
blob = np.kron((r < edge)[::4, ::4], np.ones((4, 4), bool))
img2('01_jagged.png', (W, H)); Image.fromarray((blob * 255).astype(np.uint8)).save('data2/01_jagged-masklabel.png')
img2('02_same_shape.png', (W, H)); img2('03_bigger.jpg', (900, 900)); img2('04_wide.jpg', (800, 400))

# What Pillow reads from each mask in data/, for server_test.js to compare the page's own PNG decoder against.
import json
exp = {'a_gray8.jpg': grad_a, 'b_gray16.png': grad_a, 'c_rgb.png': grad_a, 'd_rgba.png': alpha_a,
       'e_la.png': np.floor(grad_a.astype(float) * alpha_a / 255 + 0.5).astype(np.uint8), 'f_1bit.png': ((grad_a > 127) * 255).astype(np.uint8),
       'g_palette.png': np.asarray(Image.open('data/g_palette-masklabel.png').convert('L')), 'h_webp.png': grad_a,
       'j_halfsize.png': np.asarray(Image.open('data/j_halfsize-masklabel.png').resize((320, 240), Image.BILINEAR))}
json.dump({k: v.flatten().tolist() for k, v in exp.items()}, open('expected.json', 'w'))
