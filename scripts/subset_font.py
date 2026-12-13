"""본문 글꼴(Pretendard Variable)을 사이트에 쓰는 글자만 남겨 줄인다.

새 강의에 KS X 1001 밖의 글자가 생기면 다시 돌린다. 원본은 npm 패키지 pretendard의
dist/web/variable/woff2/PretendardVariable.woff2 (OFL, assets/fonts/Pretendard-OFL.txt).

  python3 scripts/subset_font.py <PretendardVariable.woff2 경로>
"""
import glob
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "assets/fonts/pretendard-variable-subset.woff2"


def site_chars(root=ROOT):
    chars = {chr(c) for c in range(0x20, 0x7F)} | {chr(c) for c in range(0xA0, 0x100)}
    for lo, hi in ((0x2000, 0x2070), (0x2190, 0x2200), (0x25A0, 0x2600), (0x3000, 0x3040), (0x3131, 0x318F)):
        chars |= {chr(c) for c in range(lo, hi)}
    for b1 in range(0xB0, 0xC9):  # KS X 1001 한글 2,350자
        for b2 in range(0xA1, 0xFF):
            try:
                chars.add(bytes([b1, b2]).decode("euc-kr"))
            except UnicodeDecodeError:
                pass
    for pattern in ("*.html", "lectures/*.html", "data/*.json", "assets/*.js", "*.json", "*.webmanifest"):
        for path in glob.glob(str(root / pattern)):
            chars |= set(Path(path).read_text(encoding="utf-8", errors="ignore"))
    return "".join(sorted(c for c in chars if ord(c) >= 0x20))


def main(source):
    with tempfile.NamedTemporaryFile("w", suffix=".txt", encoding="utf-8", delete=False) as handle:
        handle.write(site_chars())
        text = handle.name
    subprocess.run(["pyftsubset", source, f"--text-file={text}", "--flavor=woff2",
                    "--layout-features=kern,liga,calt,tnum,ccmp,locl,mark,mkmk",
                    f"--output-file={OUT}"], check=True)
    print(f"{OUT.relative_to(ROOT)} {OUT.stat().st_size // 1024}KB")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
