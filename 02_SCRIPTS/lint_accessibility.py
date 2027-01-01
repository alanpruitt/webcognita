#!/usr/bin/env python3
"""
Pre-build accessibility linter for Markdown proposal files.

Checks:
1. Heading hierarchy: forbids H1 (#), requires starting at H2 (##),
   and disallows skipped heading levels (e.g., H2 -> H4).
2. Descriptive link text: flags generic anchor text ("click here", "here",
   "read more", "link", etc.), raw URLs used as link text, and bare URLs.
3. Image alt text: flags Markdown images (![](src)) and HTML <img> tags
   with missing, empty, or generic alt text.

Usage:
    python3 02_SCRIPTS/lint_accessibility.py
    python3 02_SCRIPTS/lint_accessibility.py 00_BOILERPLATE 01_BIDS/2027-01_access-living-ai
"""

from __future__ import annotations

import argparse
import re
import sys
from dataclasses import dataclass
from pathlib import Path

HEADING_RE = re.compile(r"^(#{1,6})\s+(.*)$")
MD_IMAGE_RE = re.compile(r"!\[([^\]]*)\]\(([^)]+)\)")
MD_LINK_RE = re.compile(r"(?<!!)\[([^\]]*)\]\(([^)]+)\)")
HTML_IMG_RE = re.compile(r"<img\b([^>]*)>", re.IGNORECASE)
HTML_ALT_RE = re.compile(r'\balt\s*=\s*(["\'])(.*?)\1', re.IGNORECASE)
BARE_URL_RE = re.compile(r"(?<!\()(?<!\")(https?://\S+)")
FENCE_RE = re.compile(r"^(`{3,}|~{3,})")

GENERIC_LINK_TEXT = {
    "here",
    "click here",
    "click",
    "link",
    "this link",
    "read more",
    "learn more",
    "more",
    "more info",
    "website",
    "url",
    "source",
}

GENERIC_ALT_TEXT = {
    "image",
    "img",
    "picture",
    "photo",
    "graphic",
    "icon",
    "logo",
    "screenshot",
}


@dataclass
class Issue:
    path: Path
    line: int
    rule: str
    message: str


def is_raw_url(text: str) -> bool:
    cleaned = text.strip().lower()
    return cleaned.startswith("http://") or cleaned.startswith("https://") or cleaned.startswith("www.")


def strip_inline_code(line: str) -> str:
    """Remove backtick-wrapped inline code so code examples don't false-positive."""
    return re.sub(r"`[^`]*`", "", line)


def lint_file(path: Path) -> list[Issue]:
    issues: list[Issue] = []
    text = path.read_text(encoding="utf-8")
    lines = text.splitlines()

    in_fence = False
    fence_marker = ""
    last_heading_level: int | None = None
    first_heading_checked = False

    for idx, raw_line in enumerate(lines, start=1):
        stripped = raw_line.strip()

        fence_match = FENCE_RE.match(stripped)
        if fence_match:
            marker = fence_match.group(1)[0]
            if not in_fence:
                in_fence = True
                fence_marker = marker
            elif marker == fence_marker:
                in_fence = False
                fence_marker = ""
            continue

        if in_fence:
            continue

        heading_match = HEADING_RE.match(stripped)
        if heading_match:
            level = len(heading_match.group(1))
            if level == 1:
                issues.append(
                    Issue(
                        path,
                        idx,
                        "heading-no-h1",
                        "H1 (#) is reserved for the document/page title; start at H2 (##).",
                    )
                )
            elif not first_heading_checked:
                first_heading_checked = True
                if level != 2:
                    issues.append(
                        Issue(
                            path,
                            idx,
                            "heading-start-h2",
                            f"First heading must be H2 (##), found H{level}.",
                        )
                    )
            elif last_heading_level is not None and level > last_heading_level + 1:
                issues.append(
                    Issue(
                        path,
                        idx,
                        "heading-skip",
                        f"Skipped heading level: H{last_heading_level} -> H{level}.",
                    )
                )
            last_heading_level = level
            continue

        scannable = strip_inline_code(raw_line)

        for img_match in MD_IMAGE_RE.finditer(scannable):
            alt_text = img_match.group(1).strip()
            src = img_match.group(2).strip()
            if not alt_text:
                issues.append(
                    Issue(path, idx, "img-missing-alt", f"Missing alt text for image: {src}")
                )
            elif alt_text.lower() in GENERIC_ALT_TEXT:
                issues.append(
                    Issue(
                        path,
                        idx,
                        "img-generic-alt",
                        f"Non-descriptive alt text '{alt_text}' for image: {src}",
                    )
                )

        for html_img in HTML_IMG_RE.finditer(scannable):
            attrs = html_img.group(1)
            alt_match = HTML_ALT_RE.search(attrs)
            if not alt_match or not alt_match.group(2).strip():
                issues.append(
                    Issue(path, idx, "img-missing-alt", "HTML <img> tag is missing non-empty alt text.")
                )
            elif alt_match.group(2).strip().lower() in GENERIC_ALT_TEXT:
                issues.append(
                    Issue(
                        path,
                        idx,
                        "img-generic-alt",
                        f"Non-descriptive alt text '{alt_match.group(2).strip()}' in HTML <img>.",
                    )
                )

        link_spans: list[tuple[int, int]] = []
        for link_match in MD_LINK_RE.finditer(scannable):
            link_spans.append(link_match.span())
            anchor = link_match.group(1).strip()
            href = link_match.group(2).strip()
            if not anchor:
                issues.append(
                    Issue(path, idx, "link-empty-text", f"Empty link text for URL: {href}")
                )
            elif anchor.lower() in GENERIC_LINK_TEXT:
                issues.append(
                    Issue(
                        path,
                        idx,
                        "link-generic-text",
                        f"Generic link text '{anchor}'; use descriptive anchor text for {href}.",
                    )
                )
            elif is_raw_url(anchor):
                issues.append(
                    Issue(
                        path,
                        idx,
                        "link-raw-url-text",
                        f"Raw URL used as link text ('{anchor}'); replace with descriptive text.",
                    )
                )

        for url_match in BARE_URL_RE.finditer(scannable):
            start, end = url_match.span()
            inside_md_link = any(ls <= start and end <= le for ls, le in link_spans)
            if not inside_md_link:
                issues.append(
                    Issue(
                        path,
                        idx,
                        "link-bare-url",
                        f"Bare URL found ({url_match.group(0)}); wrap in descriptive Markdown link text.",
                    )
                )

    return issues


def collect_markdown_files(targets: list[str]) -> list[Path]:
    files: list[Path] = []
    for target in targets:
        p = Path(target)
        if p.is_file() and p.suffix.lower() == ".md":
            files.append(p)
        elif p.is_dir():
            files.extend(sorted(p.rglob("*.md")))
    return files


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Lint Markdown proposal files for basic WCAG 2.2 AA accessibility issues."
    )
    parser.add_argument(
        "targets",
        nargs="*",
        default=["00_BOILERPLATE", "01_BIDS"],
        help="Files or directories to scan (default: 00_BOILERPLATE 01_BIDS).",
    )
    args = parser.parse_args()

    md_files = collect_markdown_files(args.targets)
    if not md_files:
        print("No Markdown files found for the specified targets.")
        return 0

    all_issues: list[Issue] = []
    for md_file in md_files:
        all_issues.extend(lint_file(md_file))

    if not all_issues:
        print(f"PASS: Checked {len(md_files)} Markdown file(s). 0 accessibility issues found.")
        return 0

    print(f"FAIL: Found {len(all_issues)} issue(s) across {len(md_files)} Markdown file(s):\n")
    for issue in all_issues:
        print(f"  {issue.path}:{issue.line} [{issue.rule}] {issue.message}")
    return 1


if __name__ == "__main__":
    sys.exit(main())
