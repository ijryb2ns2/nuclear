import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest


class BuildIosTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        (self.root / 'packages/player').mkdir(parents=True)
        (self.root / 'scripts').mkdir()
        shutil.copyfile(Path(__file__).parents[1] / 'build-ios.sh', self.root / 'scripts/build-ios.sh')
        self.bin = self.root / 'bin'
        self.bin.mkdir()

    def run_build(self, message, status, recover=False):
        pnpm = self.bin / 'pnpm'
        pnpm.write_text(
            '#!/usr/bin/env bash\n'
            'count=0\n'
            'if [ -f "$BUILD_TEST_COUNT" ]; then count=$(cat "$BUILD_TEST_COUNT"); fi\n'
            'echo $((count + 1)) > "$BUILD_TEST_COUNT"\n'
            'echo "$BUILD_TEST_MESSAGE"\n'
            'if [ "$BUILD_TEST_RECOVER" = true ] && [ "$count" -gt 0 ]; then exit 0; fi\n'
            'exit "$BUILD_TEST_STATUS"\n'
        )
        pnpm.chmod(0o755)
        count_file = self.root / 'count'
        environment = {
            **os.environ,
            'PATH': f'{self.bin}{os.pathsep}{os.environ["PATH"]}',
            'BUILD_TEST_COUNT': str(count_file),
            'BUILD_TEST_MESSAGE': message,
            'BUILD_TEST_STATUS': str(status),
            'BUILD_TEST_RECOVER': str(recover).lower(),
            'GITHUB_STEP_SUMMARY': str(self.root / 'summary.md'),
        }
        result = subprocess.run(
            ['bash', str(self.root / 'scripts/build-ios.sh')],
            env=environment, capture_output=True, text=True, timeout=10,
        )
        return result, int(count_file.read_text())

    def test_success_only_runs_once(self):
        result, attempts = self.run_build('Build completed', 0)
        self.assertEqual(result.returncode, 0)
        self.assertEqual(attempts, 1)

    def test_recovers_from_transient_download_failure(self):
        result, attempts = self.run_build('failed to download dependency', 1, recover=True)
        self.assertEqual(result.returncode, 0)
        self.assertEqual(attempts, 2)
        self.assertTrue((self.root / 'ios-build-1.log').exists())
        self.assertTrue((self.root / 'ios-build-2.log').exists())

    def test_preserves_compiler_failure_without_retry(self):
        result, attempts = self.run_build('error[E0412]: missing type', 65)
        self.assertEqual(result.returncode, 65)
        self.assertEqual(attempts, 1)
        self.assertIn('::error title=iOS compiler::error[E0412]: missing type', result.stdout)
        self.assertIn('missing type', (self.root / 'summary.md').read_text())

    def test_stops_after_second_transient_failure(self):
        result, attempts = self.run_build('HTTP 503', 7)
        self.assertEqual(result.returncode, 7)
        self.assertEqual(attempts, 2)


if __name__ == '__main__':
    unittest.main()
