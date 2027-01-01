#!/usr/bin/env python3
import re
from pathlib import Path

root = Path(".")
bid = root / "01_BIDS/2027-01_access-living-ai"
manifest = (bid / "build-manifest.yaml").read_text(encoding="utf-8")

# Parse core_sections list without needing PyYAML
sections = re.findall(r'^\s*-\s*"([^"]+\.md)"', manifest, re.M)
core = [s for s in sections if not s.startswith("attachments/")]

inc_re = re.compile(r"^\*\(Include\s+`([^`]+)`\s+here during build\.\)\*$", re.M)

def expand(text):
    def repl(m):
        p = root / m.group(1)
        if not p.exists():
            raise FileNotFoundError(f"Missing boilerplate: {p}")
        return p.read_text(encoding="utf-8").strip()
    return inc_re.sub(repl, text)

parts = [expand((bid / name).read_text(encoding="utf-8")).strip() for name in core]
out = bid / "dist/access-living-core-proposal.md"
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text("\n\n---\n\n".join(parts) + "\n", encoding="utf-8")
print(f"Built {out} ({len(parts)} core sections)")
