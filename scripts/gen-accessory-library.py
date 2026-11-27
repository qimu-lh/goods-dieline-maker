#!/usr/bin/env python3
"""从 accessory-photos 目录生成第 6 步配件库（款式 → 颜色两级数据）。

- 图片只复制，不调色、不重绘；保留原始 JPG/PNG 与文件名。
- docs/accessory-style-sizes.csv 是尺寸参数表：默认给每款一个「最长边 mm」占位值，
  后续把真实尺寸填进 width_mm / height_mm 即可，重跑本脚本会更新程序内数据。
"""
import csv
import json
import os
import shutil
from PIL import Image

DEFAULT_SRC = '/Users/qimu/WorkBuddy/自动生成刀版图/accessory-photos'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MANIFEST = 'manifest.json'
SIZE_CSV = os.path.join(ROOT, 'docs', 'accessory-style-sizes.csv')
ASSET_DIR = os.path.join(ROOT, 'app', 'assets', 'accessories')
OUT_JS = os.path.join(ROOT, 'src', 'js', '15b-accessory-library.js')

# 占位尺寸（mm）：只用于让配件和产品按同一比例显示；真实尺寸请填 SIZE_CSV
DEFAULT_LONG = {
    'Bead Chain': 150, 'Lobster Lanyard': 70, 'PS Cord': 70,
    'Star Bell Ring': 30, 'D Shape': 26, 'U style': 24,
}
FALLBACK_LONG = 25


def num(s):
    if s is None:
        return None
    if isinstance(s, (int, float)):
        return float(s) if s > 0 else None
    s = str(s).strip()
    if not s:
        return None
    try:
        v = float(s)
    except ValueError:
        return None
    return v if v > 0 else None


def load_sizes(styles):
    """读尺寸表；不存在则按默认占位值创建，之后绝不覆盖用户填写。"""
    os.makedirs(os.path.dirname(SIZE_CSV), exist_ok=True)
    existing = {}
    if os.path.exists(SIZE_CSV):
        with open(SIZE_CSV, encoding='utf-8-sig', newline='') as f:
            existing = {r['style']: r for r in csv.DictReader(f)}
    rows = []
    for st in styles:
        r = existing.get(st, {})
        rows.append({
            'style': st,
            'longest_side_mm': r.get('longest_side_mm') or DEFAULT_LONG.get(st, FALLBACK_LONG),
            'width_mm': r.get('width_mm', ''),
            'height_mm': r.get('height_mm', ''),
            'note': r.get('note') or 'placeholder — replace with real measured mm',
        })
    with open(SIZE_CSV, 'w', encoding='utf-8-sig', newline='') as f:
        w = csv.DictWriter(f, fieldnames=['style', 'longest_side_mm', 'width_mm', 'height_mm', 'note'])
        w.writeheader()
        w.writerows(rows)
    return {r['style']: r for r in rows}


def dims(path):
    with Image.open(path) as im:
        return im.size


def main():
    src = os.path.join(os.sys.argv[1] if len(os.sys.argv) > 1 else DEFAULT_SRC, MANIFEST)
    data = json.load(open(src, encoding='utf-8'))
    items = data['items']
    styles = sorted({it['style'] for it in items if it.get('style')})
    sizes = load_sizes(styles)

    out = []
    copied = 0
    for st in styles:
        icon = next((it for it in items if it['style'] == st and it['kind'] == 'style_icon'), None)
        if icon:
            icon_dst = os.path.join(ASSET_DIR, *icon['rel'].split('/'))
            os.makedirs(os.path.dirname(icon_dst), exist_ok=True)
            icon_src = os.path.join(os.path.dirname(src), icon['rel'])
            if not os.path.exists(icon_dst) or os.path.getsize(icon_dst) != os.path.getsize(icon_src):
                shutil.copy2(icon_src, icon_dst)
                copied += 1
        colors = []
        for it in items:
            if it['style'] != st or it['kind'] != 'accessory':
                continue
            rel = it['rel']
            dst = os.path.join(ASSET_DIR, *rel.split('/'))
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            origin = os.path.join(os.path.dirname(src), rel)
            if not os.path.exists(dst) or os.path.getsize(dst) != os.path.getsize(origin):
                shutil.copy2(origin, dst)
                copied += 1
            iw, ih = dims(dst)
            colors.append({
                'id': str(it.get('accessory_id') or ''),
                'name': it.get('colour') or it.get('name') or '',
                'src': 'assets/accessories/' + rel,
                'pxW': iw, 'pxH': ih,
            })
        s = sizes[st]
        out.append({
            'id': st, 'name': st,
            'icon': 'assets/accessories/' + icon['rel'] if icon else '',
            'colors': colors,
            'size': {
                'longest': num(s['longest_side_mm']) or FALLBACK_LONG,
                'w': num(s['width_mm']), 'h': num(s['height_mm']),
                'unknown': not (num(s['width_mm']) and num(s['height_mm'])),
            },
        })

    js = ('// 由 scripts/gen-accessory-library.py 从 accessory-photos 生成；图片仅复制，不调色不重绘。\n'
          '// 尺寸占位值来自 docs/accessory-style-sizes.csv，填入真实 mm 后重跑本脚本即可更新。\n'
          'const ACC_STYLES=%s;\n' % json.dumps(out, ensure_ascii=False))
    with open(OUT_JS, 'w', encoding='utf-8') as f:
        f.write(js)
    print('styles=%d colors=%d copied=%d -> %s' %
          (len(out), sum(len(s['colors']) for s in out), copied, OUT_JS))


if __name__ == '__main__':
    main()
