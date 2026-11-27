import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest

from PIL import Image


class CompareTest(unittest.TestCase):
    def test_one_changed_pixel_at_fraction_limit(self):
        with TemporaryDirectory() as directory:
            reference = Path(directory) / 'reference.png'
            capture = Path(directory) / 'capture.png'
            image = Image.new('RGBA', (3, 1), (0, 0, 0, 255))
            image.save(reference)
            image.putpixel((0, 0), (255, 0, 0, 255))
            image.save(capture)
            command = [sys.executable, str(Path(__file__).with_name('visual.py')),
                       'compare', str(reference), str(capture), '--max-changed']

            at_limit = subprocess.run(command + [str(1 / 3)], capture_output=True, text=True)
            self.assertEqual(at_limit.returncode, 0, at_limit.stderr)
            self.assertEqual(json.loads(at_limit.stdout)['changed_fraction'], 1 / 3)

            below_limit = subprocess.run(command + ['0'], capture_output=True, text=True)
            self.assertEqual(below_limit.returncode, 1, below_limit.stderr)
            self.assertFalse(json.loads(below_limit.stdout)['passed'])
