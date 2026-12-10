#!/usr/bin/env python3
import json
from pathlib import Path
import struct


def verify_catalog(catalog):
    manifest = json.loads((catalog / 'Contents.json').read_text())
    entries = manifest['images']
    if not entries:
        raise ValueError('iOS icon catalog is empty')
    marketing_icon = False
    for entry in entries:
        name = entry['filename']
        if Path(name).name != name:
            raise ValueError('Invalid icon filename')
        path = catalog / name
        with path.open('rb') as icon:
            header = icon.read(24)
        if len(header) != 24 or header[:8] != b'\x89PNG\r\n\x1a\n' or header[12:16] != b'IHDR':
            raise ValueError(f'Invalid PNG: {name}')
        width, height = struct.unpack('>II', header[16:24])
        points = [float(value) for value in entry['size'].split('x')]
        scale = float(entry['scale'].removesuffix('x'))
        expected = tuple(round(value * scale) for value in points)
        if (width, height) != expected:
            raise ValueError(f'Incorrect icon dimensions: {name}: {(width, height)} != {expected}')
        marketing_icon |= entry['idiom'] == 'ios-marketing' and (width, height) == (1024, 1024)
    if not marketing_icon:
        raise ValueError('Missing 1024px iOS marketing icon')
    print(f'Validated {len(entries)} iOS app icon entries, including the 1024px icon')


if __name__ == '__main__':
    root = Path(__file__).resolve().parents[1]
    verify_catalog(root / 'packages/player/src-tauri/gen/apple/Assets.xcassets/AppIcon.appiconset')
