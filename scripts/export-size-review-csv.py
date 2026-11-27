#!/usr/bin/env python3
"""导出全部配件的尺寸复核表（CSV，UTF-8 BOM，可直接用 Excel 打开）。

数据来源：src/js/15-accessories.js 的 ACC_LIST（由 gen-accessory-sprite.py 生成）。
若 docs/accessory-size-fill.csv 已存在，按型号保留「请填写-宽/高」和「已复核」两列，
避免覆盖用户已经填过的内容。
"""
import csv
import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'src/js/15-accessories.js')
OUT = os.path.join(ROOT, 'docs/accessory-size-fill.csv')

HEADER = ['序号', '型号', '类别', '颜色/款式', '当前采用-宽(mm)', '当前采用-高(mm)',
          '尺寸来源/说明', '请填写-宽(mm)', '请填写-高(mm)', '已复核(Y/N)']

GROUP_CN = {'charm': '造型扣', 'clip': '弹簧扣', 'ring': '圆环',
            'cord': '挂绳', 'ballchain': '珠链'}
VARIANT_CN = {
    'silver': '银色', 'rose': '玫瑰金', 'gold': '金色', 'red': '红色', 'pink': '粉色',
    'orange': '橙色', 'green': '绿色', 'navy': '藏青', 'blue': '蓝色', 'purple': '紫色',
    'black': '黑色', 'white': '白色', 'khaki': '卡其', 'champagne': '香槟', 'sky': '天蓝',
    'lime': '浅绿', 'mint': '薄荷绿', 'brown': '棕色', 'grey': '灰色',
    'glossy': '亮面', 'matte': '磨砂',
}


def load_list():
    text = open(SRC, encoding='utf-8').read()
    m = re.search(r'const ACC_LIST=(\[.*?\]);', text, re.S)
    if not m:
        raise SystemExit('Cannot find ACC_LIST in ' + SRC)
    return json.loads(m.group(1))


def load_existing():
    """型号 -> (请填写宽, 请填写高, 已复核)；旧表只有部分行，缺的返回空。"""
    if not os.path.exists(OUT):
        return {}
    with open(OUT, encoding='utf-8-sig', newline='') as f:
        return {
            row['型号']: (row.get('请填写-宽(mm)', ''), row.get('请填写-高(mm)', ''),
                        row.get('已复核(Y/N)', ''))
            for row in csv.DictReader(f) if row.get('型号')
        }


def main():
    items = load_list()
    old = load_existing()
    rows = []
    for i, a in enumerate(items, 1):
        fill_w, fill_h, confirmed = old.get(a['model'], ('', '', ''))
        note = a.get('note') or ''
        if a['w'] is None:
            note = note or '配件清单图中无尺寸标注，请按实物填写'
        elif not note:
            note = '清单图读数（低分辨率，请逐项复核）'
        rows.append([
            i,
            a['model'],
            GROUP_CN.get(a['group'], a['group']),
            VARIANT_CN.get(a['variant'], a['variant']),
            '' if a['w'] is None else a['w'],
            '' if a['h'] is None else a['h'],
            note,
            fill_w, fill_h, confirmed,
        ])
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w', encoding='utf-8-sig', newline='') as f:
        w = csv.writer(f)
        w.writerow(HEADER)
        w.writerows(rows)
    print('wrote %d accessories to %s' % (len(rows), OUT))


if __name__ == '__main__':
    main()
