"""assets/css/*.css를 이름 순서로 이어 붙여 assets/site.css를 만든다. --check는 어긋남만 확인한다."""
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def bundle(root=ROOT):
    parts = sorted((Path(root) / "assets/css").glob("*.css"))
    if not parts:
        raise ValueError("assets/css has no source files")
    return b"".join(p.read_bytes() for p in parts)


def build(check=False, root=ROOT):
    target = Path(root) / "assets/site.css"
    content = bundle(root)
    if check:
        stale = not target.exists() or target.read_bytes() != content
        print("FAIL: assets/site.css differs from assets/css (run scripts/build_all.py)" if stale
              else "PASS: stylesheet matches source")
        return stale
    target.write_bytes(content)
    return False


if __name__ == "__main__":
    sys.exit(build("--check" in sys.argv))
