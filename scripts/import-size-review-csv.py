#!/usr/bin/env python3
"""把 docs/accessory-size-fill.csv 里「请填写-宽/高」列写入确认尺寸覆盖文件。

用户填过的数值优先于清单原读数；gen-accessory-sprite.py 生成 ACC_LIST 时会读取
生成的 docs/accessory-sizes.confirmed.json，从而让画布/导出使用复核后的 mm 尺寸。
"""
import csv
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CSV_PATH = os.path.join(ROOT, 'docs/accessory-size-fill.csv')
JS_PATH = os.path.join(ROOT, 'src/js/15-accessories.js')
OUT_PATH = os.path.join(ROOT, 'docs/accessory-sizes.confirmed.json')


def num(s):
    s = (s or '').strip()
    if not s:
        return None
    v = float(s)
    if v <= 0:
        return None
    return int(v) if v.is_integer() else v


def current_sizes():
    text = open(JS_PATH, encoding='utf-8').read()
    m = re.search(r'const ACC_LIST=(\[.*?\]);', text, re.S)
    items = json.loads(m.group(1)) if m else []
    return {a['model']: (a.get('w'), a.get('h')) for a in items}, [a['model'] for a in items]


def main():
    cur, order = current_sizes()
    overrides, changed = {}, []
    with open(CSV_PATH, encoding='utf-8-sig', newline='') as f:
        for row in csv.DictReader(f):
            model = (row.get('型号') or '').strip()
            if not model:
                continue
            w = num(row.get('请填写-宽(mm)'))
            h = num(row.get('请填写-高(mm)'))
            if w is None or h is None:
                continue  # 没填完整的行不覆盖
            overrides[model] = {'w': w, 'h': h}
            if cur.get(model) != (w, h):
                changed.append((model, cur.get(model), (w, h)))

    missing = [m for m in order if m not in overrides]
    extra = [m for m in overrides if m not in cur]
    with open(OUT_PATH, 'w', encoding='utf-8') as f:
        json.dump(overrides, f, ensure_ascii=False, indent=2)
        f.write('\n')

    print('confirmed %d / %d models -> %s' % (len(overrides), len(order), OUT_PATH))
    print('changed %d:' % len(changed))
    for model, old, new in changed:
        print('  %-6s %s -> %s' % (model, old, tuple(new)))
    if missing:
        print('not filled:', ', '.join(missing))
    if extra:
        print('unknown models in CSV:', ', '.join(extra))


if __name__ == '__main__':
    main()
