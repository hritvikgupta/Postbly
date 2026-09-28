#!/usr/bin/env python3
"""Inject a brand's typography into a staged composition's <style>.

The shipped starters hardcode `font-family: Helvetica, Arial, sans-serif` and
load no webfonts. This rewrites that rule to the brand's heading/body fonts
and prepends a Google Fonts stylesheet, so every starter wears the brand's own
type (the same fonts the posts and the story films use).

Usage:
    python3 apply_brand_fonts.py <staged_composition_dir> <heading_font> <body_font>

Both fonts are read from the brand profile by the pipeline; there is nothing
for the model to choose here.
"""

from __future__ import annotations

import re
import sys

GENERIC = re.compile(r"font-family:\s*Helvetica,\s*Arial,\s*sans-serif\s*;")
FALLBACK = re.compile(r"font-family:\s*[^;{]*(sans-serif|serif|monospace)[^;{]*;")


def google_fonts_url(fonts: list[str]) -> str:
    fams = "&family=".join(f.replace(" ", "+") for f in dict.fromkeys(fonts) if f)
    return f"https://fonts.googleapis.com/css2?family={fams}:wght@400;500;600;700&display=block"


def apply(comp_dir: str, heading: str, body: str) -> str:
    index = f"{comp_dir.rstrip('/')}/index.html"
    html = open(index, encoding="utf-8").read()
    font_css = (
        f"font-family: \"{heading}\", \"{body}\", Helvetica, Arial, sans-serif;"
    )
    sub = lambda m: font_css  # noqa: E731
    html, n1 = GENERIC.subn(font_css, html)
    if n1 == 0:
        html, n2 = FALLBACK.subn(font_css, html)
    else:
        n2 = 0
    link = f"  <link rel=\"stylesheet\" href=\"{google_fonts_url([heading, body])}\" />"
    if "fonts.googleapis.com" not in html:
        html = html.replace("<head>", "<head>\n" + link, 1)
    open(index, "w", encoding="utf-8").write(html)
    return f"fonts applied to {index} (generic rules rewritten: {n1 + n2})"


if __name__ == "__main__":
    if len(sys.argv) != 4:
        raise SystemExit(__doc__)
    print(apply(sys.argv[1], sys.argv[2], sys.argv[3]))
