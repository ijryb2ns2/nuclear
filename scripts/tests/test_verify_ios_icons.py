import importlib.util
import json
from pathlib import Path
import struct
import tempfile
import unittest

spec = importlib.util.spec_from_file_location('verify_ios_icons', Path(__file__).parents[1] / 'verify-ios-icons.py')
icons = importlib.util.module_from_spec(spec)
spec.loader.exec_module(icons)


class VerifyIosIconsTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.catalog = Path(self.temporary.name)
        self.entries = [{'filename': 'AppIcon.png', 'size': '1024x1024', 'scale': '1x', 'idiom': 'ios-marketing'}]
        self.write_manifest()
        self.write_header(1024)

    def write_manifest(self):
        (self.catalog / 'Contents.json').write_text(json.dumps({'images': self.entries}))

    def write_header(self, size):
        (self.catalog / 'AppIcon.png').write_bytes(b'\x89PNG\r\n\x1a\n' + struct.pack('>I', 13) + b'IHDR' + struct.pack('>II', size, size))

    def test_accepts_matching_icon_sizes(self):
        icons.verify_catalog(self.catalog)

    def test_rejects_missing_icons(self):
        (self.catalog / 'AppIcon.png').unlink()
        with self.assertRaises(FileNotFoundError):
            icons.verify_catalog(self.catalog)

    def test_rejects_incorrect_dimensions(self):
        self.write_header(512)
        with self.assertRaisesRegex(ValueError, 'dimensions'):
            icons.verify_catalog(self.catalog)

    def test_rejects_invalid_png(self):
        (self.catalog / 'AppIcon.png').write_bytes(b'not an icon')
        with self.assertRaisesRegex(ValueError, 'Invalid PNG'):
            icons.verify_catalog(self.catalog)

    def test_requires_marketing_icon(self):
        self.entries[0]['idiom'] = 'iphone'
        self.write_manifest()
        with self.assertRaisesRegex(ValueError, '1024px'):
            icons.verify_catalog(self.catalog)


if __name__ == '__main__':
    unittest.main()
