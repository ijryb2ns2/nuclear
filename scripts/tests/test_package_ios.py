import contextlib
import hashlib
import importlib.util
import io
from pathlib import Path
import plistlib
import struct
import tempfile
import unittest
import zipfile

spec = importlib.util.spec_from_file_location('package_ios', Path(__file__).parents[1] / 'package-ios.py')
package_ios = importlib.util.module_from_spec(spec)
spec.loader.exec_module(package_ios)


class PackageIosTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        self.source = self.root / 'export' / 'arm64' / 'Nuclear.ipa'
        self.output = self.root / 'output' / 'nuclear-ios.ipa'

    def make_ipa(self, platform='iPhoneOS', executable='Nuclear', cpu=0x0100000C, mode=0o755):
        self.source.parent.mkdir(parents=True, exist_ok=True)
        info = {
            'CFBundleIdentifier': 'com.nuclearplayer',
            'CFBundleExecutable': executable,
            'CFBundleSupportedPlatforms': [platform],
        }
        with zipfile.ZipFile(self.source, 'w') as archive:
            archive.writestr('Payload/Nuclear.app/Info.plist', plistlib.dumps(info))
            binary = zipfile.ZipInfo('Payload/Nuclear.app/Nuclear')
            binary.external_attr = mode << 16
            archive.writestr(binary, struct.pack('<II', 0xFEEDFACF, cpu))

    def test_packages_device_ipa_and_writes_checksum(self):
        self.make_ipa()
        with contextlib.redirect_stdout(io.StringIO()):
            package_ios.package_ipa(self.root / 'export', self.output)
        self.assertEqual(self.source.read_bytes(), self.output.read_bytes())
        checksum = hashlib.sha256(self.output.read_bytes()).hexdigest()
        self.assertEqual(self.output.with_suffix('.ipa.sha256').read_text(), f'{checksum}  nuclear-ios.ipa\n')

    def test_rejects_simulator(self):
        self.make_ipa(platform='iPhoneSimulator')
        with self.assertRaisesRegex(ValueError, 'physical iOS'):
            package_ios.validate_ipa(self.source)

    def test_rejects_wrong_architecture(self):
        self.make_ipa(cpu=0x01000007)
        with self.assertRaisesRegex(ValueError, 'arm64'):
            package_ios.validate_ipa(self.source)

    def test_rejects_non_executable_binary(self):
        self.make_ipa(mode=0o644)
        with self.assertRaisesRegex(ValueError, 'not executable'):
            package_ios.validate_ipa(self.source)

    def test_rejects_invalid_executable_path(self):
        self.make_ipa(executable='../Nuclear')
        with self.assertRaisesRegex(ValueError, 'CFBundleExecutable'):
            package_ios.validate_ipa(self.source)

    def test_rejects_zip_without_app(self):
        self.source.parent.mkdir(parents=True)
        with zipfile.ZipFile(self.source, 'w') as archive:
            archive.writestr('unrelated.txt', 'not an app')
        with self.assertRaisesRegex(ValueError, 'exactly one'):
            package_ios.validate_ipa(self.source)

    def test_fails_when_no_ipa_was_built(self):
        with self.assertRaisesRegex(ValueError, 'Expected one'):
            package_ios.package_ipa(self.root, self.output)
        self.assertFalse(self.output.exists())

    def test_rejects_ambiguous_build_outputs(self):
        self.make_ipa()
        self.source.with_name('Other.ipa').write_bytes(self.source.read_bytes())
        with self.assertRaisesRegex(ValueError, 'Expected one'):
            package_ios.package_ipa(self.root, self.output)


if __name__ == '__main__':
    unittest.main()
