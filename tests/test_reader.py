import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'scripts'))
from build_reader import EDITION, LESSONS, ROOT, files


class ReaderTests(unittest.TestCase):
    def test_public_edition(self):
        catalog = json.loads((ROOT / 'lectures.json').read_text())
        selected = {row['id'] for row in catalog if row['topic'] == '마음근력'}
        self.assertEqual(selected, set(LESSONS))
        generated = dict(files())
        self.assertEqual(set(EDITION.iterdir()), set(generated))
        for path, content in generated.items():
            self.assertEqual(path.read_text(), content, path.name)
        for row in catalog:
            href = 'lectures/' + row['id'] + '.html'
            for name in ('index.html', 'sw.js'):
                self.assertEqual(href in generated[EDITION / name], row['id'] in selected)
