#!/usr/bin/env python3
import argparse
import hashlib
import os
from pathlib import Path
import plistlib
import re
import shutil
import stat
import struct
import zipfile


def validate_ipa(path):
    with zipfile.ZipFile(path) as archive:
        corrupt_member = archive.testzip()
        if corrupt_member:
            raise ValueError(f'Corrupt ZIP member: {corrupt_member}')
        plists = [
            name for name in archive.namelist()
            if re.fullmatch(r'Payload/[^/]+\.app/Info\.plist', name)
        ]
        if len(plists) != 1:
            raise ValueError('IPA must contain exactly one Payload/*.app/Info.plist')
        info = plistlib.loads(archive.read(plists[0]))
        if 'iPhoneOS' not in info.get('CFBundleSupportedPlatforms', []):
            raise ValueError('IPA is not built for physical iOS devices')
        executable = info.get('CFBundleExecutable', '')
        if not executable or Path(executable).name != executable or executable in ('.', '..'):
            raise ValueError('Missing or invalid CFBundleExecutable')
        binary_path = str(Path(plists[0]).parent / executable)
        binary_info = archive.getinfo(binary_path)
        if not (binary_info.external_attr >> 16) & stat.S_IXUSR:
            raise ValueError('App binary is not executable')
        with archive.open(binary_path) as binary:
            header = binary.read(8)
        if len(header) != 8 or struct.unpack('<II', header) != (0xFEEDFACF, 0x0100000C):
            raise ValueError('Expected a device arm64 Mach-O executable')
        if not info.get('CFBundleIdentifier'):
            raise ValueError('Missing CFBundleIdentifier')
        return info


def package_ipa(search_root, output):
    candidates = sorted(Path(search_root).rglob('*.ipa'))
    candidates = [path for path in candidates if path.resolve() != output.resolve()]
    if len(candidates) != 1:
        raise ValueError(f'Expected one Tauri-generated IPA under {search_root}, found {candidates}')
    source = candidates[0]
    info = validate_ipa(source)
    output.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(source, output)
    with output.open('rb') as built_ipa:
        checksum = hashlib.file_digest(built_ipa, 'sha256').hexdigest()
    output.with_suffix(output.suffix + '.sha256').write_text(f'{checksum}  {output.name}\n')
    summary = (
        f'### iOS IPA ready (unsigned)\n\n'
        f'- App: {info["CFBundleIdentifier"]}\n'
        f'- File: `{output.name}` ({output.stat().st_size:,} bytes)\n'
        f'- SHA-256: `{checksum}`\n\n'
        'Download the `nuclear-ios-ipa` artifact. This IPA requires signing with '
        'your own Apple account using a compatible sideloading tool; it is not a TestFlight release.\n'
    )
    print(summary)
    if os.environ.get('GITHUB_STEP_SUMMARY'):
        with open(os.environ['GITHUB_STEP_SUMMARY'], 'a') as target:
            target.write(summary)
    return output


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--search-root', default='packages/player/src-tauri/gen/apple')
    parser.add_argument('--output', type=Path, default=Path('nuclear-ios.ipa'))
    arguments = parser.parse_args()
    package_ipa(arguments.search_root, arguments.output)


if __name__ == '__main__':
    main()
