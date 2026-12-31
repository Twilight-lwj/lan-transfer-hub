#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""生成启动图标 PNG（纯标准库）：黑底圆角方块 + 白色闪电，与网页 favicon 同一路径。
用法：python make_icons.py [资源根目录]
"""
import os
import struct
import sys
import zlib

BOLT = [(36, 10), (18, 36), (30, 36), (28, 54), (46, 27), (34, 27)]
RADIUS = 14.0
SIZES = {
    'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192,
}


def inside_round_rect(x, y, r):
    # 单位坐标 [0,1] 的圆角矩形
    if x < 0 or y < 0 or x > 1 or y > 1:
        return False
    cx = min(max(x, r), 1 - r)
    cy = min(max(y, r), 1 - r)
    return (x - cx) ** 2 + (y - cy) ** 2 <= r * r


def inside_polygon(x, y, pts):
    inside = False
    n = len(pts)
    j = n - 1
    for i in range(n):
        xi, yi = pts[i]
        xj, yj = pts[j]
        if ((yi > y) != (yj > y)) and (x < (xj - xi) * (y - yi) / (yj - yi) + xi):
            inside = not inside
        j = i
    return inside


def render(size, ss=4):
    r = RADIUS / 64.0
    rows = []
    step = 1.0 / (size * ss)
    for py in range(size):
        row = bytearray()
        for px in range(size):
            cov_black = 0
            cov_white = 0
            for sy in range(ss):
                y = (py * ss + sy + 0.5) * step
                for sx in range(ss):
                    x = (px * ss + sx + 0.5) * step
                    if not inside_round_rect(x, y, r):
                        continue
                    cov_black += 1
                    if inside_polygon(x * 64.0, y * 64.0, BOLT):
                        cov_white += 1
            total = ss * ss
            cov = cov_black / total
            if cov <= 0:
                row += bytes((0, 0, 0, 0))
                continue
            # 底色黑，闪电白：按覆盖度混合
            wf = cov_white / max(1, cov_black)
            v = int(round(255 * wf))
            row += bytes((v, v, v, int(round(255 * cov))))
        rows.append(bytes(row))
    return rows


def write_png(path, size, rows):
    raw = b''.join(b'\x00' + r for r in rows)

    def chunk(tag, data):
        c = struct.pack('>I', len(data)) + tag + data
        return c + struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff)

    png = b'\x89PNG\r\n\x1a\n'
    png += chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0))
    png += chunk(b'IDAT', zlib.compress(raw, 9))
    png += chunk(b'IEND', b'')
    with open(path, 'wb') as f:
        f.write(png)


def main():
    root = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'app', 'res')
    for d, size in SIZES.items():
        out = os.path.join(root, 'mipmap-' + d, 'ic_launcher.png')
        os.makedirs(os.path.dirname(out), exist_ok=True)
        write_png(out, size, render(size))
        print('%s %dx%d %d B' % (out, size, size, os.path.getsize(out)))


if __name__ == '__main__':
    main()
