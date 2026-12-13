"""디자인 계약: 값이 아니라 약속을 검사한다.

색과 크기는 자유롭게 바꿀 수 있다. 다만 (1) 화면이 의존하는 토큰이 있어야 하고
(2) 밝은 테마 하나(2026-12-13 다크 모드 제거)에서 글자와 바탕의 대비가 읽을 수 있어야 하며 (3) 동작 줄이기를 따라야 한다.
복사 같은 동작은 tests/test_copy_ui.cjs와 브라우저 검사가 실제로 실행해 확인한다.
"""
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
REQUIRED_TOKENS = (
    "--paper", "--surface", "--ink", "--muted", "--line", "--accent", "--on-accent", "--tint",
    "--on-accent-container", "--feature-surface", "--font-body-size", "--font-ui-size", "--line-height-body",
    "--radius-card", "--radius-control", "--space-1", "--space-4", "--space-12",
    "--site-max-width", "--home-max-width", "--tap-target",
    "--type-display", "--type-section", "--type-lead", "--dur-1", "--dur-2", "--dur-3",
)
# (글자, 바탕, 최소 대비). WCAG 2.x 본문 기준 4.5:1.
CONTRAST_PAIRS = (
    ("--ink", "--paper", 4.5), ("--ink", "--surface", 4.5), ("--ink", "--feature-surface", 4.5),
    ("--muted", "--paper", 4.5), ("--muted", "--surface", 4.5),
    ("--accent", "--paper", 4.5), ("--accent", "--surface", 4.5),
    ("--on-accent", "--accent", 4.5), ("--on-accent-container", "--tint", 4.5),
    ("--accent", "--tint", 4.5), ("--muted", "--tint", 4.5), ("--ink", "--core-bg", 4.5),
)
THEMES = {"light": r":root"}


def tokens(css, theme):
    """테마에 실제로 적용되는 토큰: 뒤에 쓴 선언이 이긴다."""
    css = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
    css = re.sub(r"@(media|supports)[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}", "", css)
    names = ["light"]
    values = {}
    for name in names:
        for block in re.findall(r"(?:^|(?<=[}\s]))" + THEMES[name] + r"\s*\{([^{}]*)\}", css):
            values.update((k, v.strip()) for k, v in re.findall(r"(--[a-z\d-]+)\s*:\s*([^;]+)", block))
    return values


def rgb(value, values, depth=0):
    value = value.strip()
    ref = re.fullmatch(r"var\((--[a-z\d-]+)\)", value)
    if ref and depth < 8:
        return rgb(values.get(ref.group(1), ""), values, depth + 1)
    short = re.fullmatch(r"#([0-9a-fA-F]{3})", value)
    if short:
        value = "#" + "".join(c * 2 for c in short.group(1))
    if re.fullmatch(r"#[0-9a-fA-F]{6}", value):
        return tuple(int(value[i:i + 2], 16) for i in (1, 3, 5))
    return None


def contrast(a, b):
    def luminance(color):
        channel = [c / 255 for c in color]
        channel = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in channel]
        return 0.2126 * channel[0] + 0.7152 * channel[1] + 0.0722 * channel[2]
    high, low = sorted((luminance(a), luminance(b)), reverse=True)
    return (high + 0.05) / (low + 0.05)


def contract_errors(root=ROOT):
    issues = []
    css = (root / "assets/site.css").read_text(encoding="utf-8")
    if 'data-theme="dark"' in css or "prefers-color-scheme" in css:
        issues.append("다크 모드 규칙이 남아 있다(밝은 테마 하나로 고정)")
    for theme in THEMES:
        values = tokens(css, theme)
        issues += [f"{theme}: token missing: {n}" for n in REQUIRED_TOKENS if n not in values]
        for text, back, minimum in CONTRAST_PAIRS:
            fg, bg = rgb(values.get(text, ""), values), rgb(values.get(back, ""), values)
            if not fg or not bg:
                issues.append(f"{theme}: {text} / {back} must resolve to hex colors")
            elif contrast(fg, bg) < minimum:
                issues.append(f"{theme}: {text} on {back} contrast {contrast(fg, bg):.2f} < {minimum}")
    if not re.search(r"prefers-reduced-motion:reduce\)\{:root\{[^}]*--dur-1:0s;?[^}]*--dur-2:0s;?[^}]*--dur-3:0s", css):
        issues.append("motion tokens must collapse under reduced motion")
    tap = re.fullmatch(r"(\d+)px", tokens(css, "light").get("--tap-target", ""))
    if not tap or int(tap.group(1)) < 44:
        issues.append("--tap-target must be at least 44px")
    issues += [f"undefined token used without fallback: {n}" for n in undefined_tokens(root, css)]
    return issues


def undefined_tokens(root, css):
    """폴백 없이 var()로 읽는데 CSS에도 스크립트에도 선언이 없는 토큰."""
    plain = re.sub(r"/\*.*?\*/", "", css, flags=re.S)
    defined = set(re.findall(r"(--[a-zA-Z\d-]+)\s*:", plain))
    for script in (root / "assets").glob("*.js"):
        defined |= set(re.findall(r"setProperty\(\s*['\"](--[a-zA-Z\d-]+)", script.read_text(encoding="utf-8")))
    return sorted(set(re.findall(r"var\(\s*(--[a-zA-Z\d-]+)\s*\)", plain)) - defined)


if __name__ == "__main__":
    errors = contract_errors()
    print("\n".join(errors) if errors else "PASS: design tokens, contrast and reduced motion")
    sys.exit(bool(errors))
