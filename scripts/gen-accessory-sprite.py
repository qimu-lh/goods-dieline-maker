#!/usr/bin/env python3
"""从配件清单原图裁切每个配件，生成原色精灵图 + 型号清单 JS。

用法: python3 scripts/gen-accessory-sprite.py [配件清单.jpg]
默认读取剪贴板中的 配件清单.jpg。裁剪只做像素拷贝，不缩放、不调色、不重绘。

清单中标注的尺寸（mm）写在 w/h 字段；没有标注的写 null，由用户在界面手工填写。
"""
import json
import os
import sys
from collections import deque
from PIL import Image


def cutout_white(crop):
    """只把与裁切边缘连通的近白背景设为透明；配件本身 RGB 原样保留，不调色、不重绘。"""
    w, h = crop.size
    src = crop.load()
    out = Image.new('RGBA', (w, h))
    dst = out.load()
    white = lambda c: c[0] >= 240 and c[1] >= 240 and c[2] >= 240
    seen, queue = set(), deque()
    for x in range(w):
        for y in (0, h - 1):
            if white(src[x, y]):
                queue.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if white(src[x, y]):
                queue.append((x, y))
    while queue:
        x, y = queue.popleft()
        if (x, y) in seen or not (0 <= x < w and 0 <= y < h) or not white(src[x, y]):
            continue
        seen.add((x, y))
        queue.extend(((x + 1, y), (x - 1, y), (x, y + 1), (x, y - 1)))
    for y in range(h):
        for x in range(w):
            r, g, b = src[x, y][:3]
            dst[x, y] = (r, g, b, 0 if (x, y) in seen else 255)
    return out

DEFAULT_SRC = '/Users/qimu/.workbuddy/clipboard-images/clipboard-2026-11-25T08-24-40-138Z-180a7b70.jpg'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OVERRIDE_PATH = os.path.join(ROOT, 'docs', 'accessory-sizes.confirmed.json')


def load_overrides():
    """用户复核后的 mm 尺寸；由 import-size-review-csv.py 从复核表生成。"""
    if not os.path.exists(OVERRIDE_PATH):
        return {}
    with open(OVERRIDE_PATH, encoding='utf-8') as f:
        return json.load(f)


OVERRIDES = load_overrides()

# 只做原图裁剪：矩形 = (x0, y0, x1, y1)，均来自清单原图像素坐标
CROPS = []


def add(model, group, variant, w, h, box, note=''):
    if model in OVERRIDES:
        ow, oh = OVERRIDES[model]['w'], OVERRIDES[model]['h']
        if w is None and h is None:
            note = '用户复核确认尺寸'
        w, h = ow, oh
    CROPS.append({'model': model, 'group': group, 'variant': variant,
                  'w': w, 'h': h, 'box': box, 'note': note})


# 造型扣：左六行（A~F）+ 右七行（G,H,J,K,L,N,R），每行三个颜色
LEFT_ROWS = [
    ('A', (158, 236), 24, 36), ('B', (272, 363), 25, 41), ('C', (400, 490), 28, 40),
    ('D', (522, 607), 17, 32), ('E', (639, 739), 20, 41), ('F', (785, 869), 35, 40),
]
LEFT_COLS = [(98, 156), (170, 228), (241, 300)]
RIGHT_ROWS = [
    ('G', (150, 240), 19, 35), ('H', (277, 368), 24, 42), ('J', (401, 483), 26, 35),
    ('K', (514, 603), 24, 35), ('L', (632, 700), 40, 35), ('N', (726, 794), 40, 35),
    ('R', (813, 893), 40, 60),
]
RIGHT_COLS = [(385, 440), (461, 515), (527, 582)]
VARIANTS = ['silver', 'rose', 'gold']
for prefix, (y0, y1), w, h in LEFT_ROWS + RIGHT_ROWS:
    for i, (x0, x1) in enumerate(LEFT_COLS if prefix in 'ABCDEF' else RIGHT_COLS):
        add('%s-%d' % (prefix, i + 1), 'charm', VARIANTS[i], w, h, (x0, y0, x1, y1))

# Q 系列：17 款弹簧扣，图中统一标注 13mm × 34mm
Q_COLS = [(768, 815), (892, 939), (1016, 1063), (1139, 1186), (1263, 1312)]
Q_ROWS = [(156, 242), (351, 438), (543, 630), (727, 814)]
Q_VARIANTS = ['red', 'pink', 'orange', 'gold', 'green', 'navy', 'blue', 'purple',
              'black', 'white', 'khaki', 'champagne', 'rose', 'sky', 'lime', 'mint', 'brown']
vi = 0
for y0, y1 in Q_ROWS:
    for x0, x1 in Q_COLS:
        if vi >= 17:
            break
        add('Q-%d' % (vi + 1), 'clip', Q_VARIANTS[vi], 13, 34, (x0, y0, x1, y1))
        vi += 1

# 圆环：图中标注的是「环直径 × 含链总长」
RING_COLS = [(65, 137), (173, 243), (277, 338), (375, 429), (460, 517), (547, 615)]
RING_DIMS = [(30, 54), (30, 54), (30, 60), (18, 42), (18, 42), (30, 50)]
for i, ((x0, x1), (w, h)) in enumerate(zip(RING_COLS, RING_DIMS)):
    add(['#1', '#2', '#3', '#4-1', '#4-3', '#8'][i], 'ring', VARIANTS[i % 3],
        w, h, (x0, 1144, x1, 1265), '宽=环直径，高=含链总长')

# PS 挂绳：图中没有任何尺寸标注 → w/h 留空，界面里手工填写
PS_COLS1 = [(84, 136), (195, 237), (291, 335), (395, 437), (494, 537), (581, 627)]
PS_COLS2 = [(80, 116), (166, 194), (243, 269), (332, 363), (419, 447), (503, 526), (594, 623)]
for i, (x0, x1) in enumerate(PS_COLS1 + PS_COLS2):
    add('PS-%d' % (i + 1), 'cord', ['red', 'pink', 'orange', 'lime', 'green', 'blue',
                                 'navy', 'blue', 'pink', 'brown', 'grey', 'white', 'black'][i],
        None, None, (x0, 1400, x1, 1560) if i < 6 else (x0, 1638, x1, 1782),
        '尺寸未在清单标注，需手工填写')

# 珠链：亮面 11 款（150mm / 2.0mm），磨砂 15 款（150mm / 2.4mm）
GLOSSY_Y = [1158, 1180, 1203, 1223, 1247, 1269, 1292, 1314, 1342, 1360, 1383]
MATTE_Y = [1492, 1514, 1536, 1560, 1584, 1606, 1629, 1651, 1675, 1697, 1719, 1740, 1764, 1788, 1808]
for i, cy in enumerate(GLOSSY_Y):
    add('BC-%d' % (i + 1), 'ballchain', 'glossy', 150, 2.0, (820, cy - 5, 1080, cy + 7),
        '长=150mm，高=珠径 2.0mm（清单横向示意绘制）')
for i, cy in enumerate(MATTE_Y):
    add('BC-%d' % (i + 21), 'ballchain', 'matte', 150, 2.4, (820, cy - 5, 1080, cy + 7),
        '长=150mm，高=珠径 2.4mm（清单横向示意绘制）')


def main():
    src = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_SRC
    im = Image.open(src).convert('RGBA')
    pad = 4
    placed, x, y, row_h, max_w = [], pad, pad, 0, 1024
    for c in CROPS:
        x0, y0, x1, y1 = c['box']
        crop = cutout_white(im.crop((x0, y0, x1, y1)))
        cw, ch = crop.size
        if x + cw + pad > max_w:
            x, y, row_h = pad, y + row_h + pad, 0
        c['rect'] = [x, y, cw, ch]
        placed.append((x, y, crop))
        x += cw + pad
        row_h = max(row_h, ch)
    sprite = Image.new('RGBA', (max_w, y + row_h + pad), (0, 0, 0, 0))
    for px, py, crop in placed:
        sprite.alpha_composite(crop, (px, py))
    out_png = os.path.join(ROOT, 'app', 'assets', 'accessory-sprite.png')
    sprite.save(out_png, optimize=True)

    records = [{'id': '%s-%d' % (c['group'], i + 1), 'model': c['model'], 'group': c['group'],
                'variant': c['variant'], 'w': c['w'], 'h': c['h'],
                'rect': c['rect'], 'note': c.get('note', '')}
               for i, c in enumerate(CROPS)]
    js = ('// 由 scripts/gen-accessory-sprite.py 从配件清单原图生成 —— 只做像素裁剪，原色保留。\n'
          "const ACC_SPRITE='assets/accessory-sprite.png',ACC_SIZE=[%d,%d];\n"
          'const ACC_LIST=%s;\n' % (sprite.width, sprite.height, json.dumps(records, ensure_ascii=False)))
    out_js = os.path.join(ROOT, 'src', 'js', '15-accessories.js')
    with open(out_js, 'w', encoding='utf-8') as f:
        f.write(js)
    print('sprite', sprite.size, 'items', len(records), '->', out_png, out_js)


if __name__ == '__main__':
    main()
