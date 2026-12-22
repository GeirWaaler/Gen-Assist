"""Build Genesis.html from src/ (one self-contained file to open in Edge or Chrome).

Run:  python3 build.py
"""
import html
import base64
import json
import os
import re

VERSION = "0.8"
VERSION_DATE = "2026-12-22"
ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, "src")
SCRIPTS = ["util.js", "vault.js", "gedcom.js", "tree.js", "rel.js", "sync.js", "backup.js", "ai.js", "life.js", "guide.js", "pages.js", "dna.js", "about.js", "app.js"]   # in this order


def md_inline(t):
    t = html.escape(t, quote=False)
    t = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", t)
    t = re.sub(r"`(.+?)`", r"<code>\1</code>", t)
    t = re.sub(r"(?<![\w*])\*([^*]+?)\*(?![\w*])", r"<i>\1</i>", t)
    t = re.sub(r"\[(.+?)\]\((.+?)\)", r"\1", t)
    return t


def roadmap_html():
    """The section 'Where Genesis is going' of docs/roadmap.md, as HTML for About › Roadmap."""
    md = open(os.path.join(ROOT, "docs", "roadmap.md"), encoding="utf-8").read()
    part = md.split("## Where Genesis is going", 1)[1]
    out, lst = [], None
    for line in part.splitlines():
        s = line.rstrip()
        kind = "ul" if re.match(r"^- ", s) else "ol" if re.match(r"^\d+\. ", s) else None
        if lst and kind != lst:
            out.append(f"</{lst}>"); lst = None
        if not s.strip():
            continue
        if s.startswith("### "):
            out.append(f"<h3>{md_inline(s[4:])}</h3>")
        elif kind:
            if not lst:
                out.append(f"<{kind}>"); lst = kind
            out.append(f"<li>{md_inline(re.sub(r'^(- |\d+\. )', '', s))}</li>")
        else:
            out.append(f"<p>{md_inline(s)}</p>")
    if lst:
        out.append(f"</{lst}>")
    return "\n".join(out)


TRY_RE = re.compile(r"^- \[ \] (.*?)(?:\s*<!--\s*show:\s*([^;>]+?)\s*(?:;\s*tab:\s*([a-z]+)\s*)?-->)?\s*$")


def try_releases():
    """The **Try:** steps of each version in CHANGELOG.md, for Settings > Test this release (0.8)."""
    md = open(os.path.join(ROOT, "CHANGELOG.md"), encoding="utf-8").read()
    out, cur = [], None
    for line in md.splitlines():
        head = re.match(r"^### Genesis ([\d.]+) [–-] (.*?)(?: · .*)?$", line.strip())
        if head:
            cur = {"version": head.group(1), "title": head.group(2), "steps": []}
            out.append(cur); intry = False
            continue
        if cur is None:
            continue
        if line.strip() == "**Try:**":
            intry = True; continue
        m = TRY_RE.match(line.strip()) if line.strip().startswith("- [ ] ") else None
        if m and intry:
            cur["steps"].append({"html": md_inline(m.group(1)), "show": (m.group(2) or "").strip(), "tab": (m.group(3) or "").strip()})
        elif line.strip() and not line.strip().startswith("- [ ] "):
            intry = False
    out = [r for r in out if r["steps"]]
    return json.dumps(out, ensure_ascii=False).replace("<", "\\u003c")


def build():
    shell = open(os.path.join(SRC, "shell.html"), encoding="utf-8").read()
    js = "\n".join(f"/* ===== {name} ===== */\n" + open(os.path.join(SRC, name), encoding="utf-8").read() for name in SCRIPTS)
    if "</script" in js.lower():
        raise SystemExit("A script contains </script> – that would end the page's script early.")
    logo = open(os.path.join(SRC, "logo.svg"), encoding="utf-8").read().strip()
    icon = "data:image/svg+xml;base64," + base64.b64encode(logo.encode("utf-8")).decode("ascii")
    shell = shell.replace("__TRY__", try_releases()).replace("__ICON__", icon).replace("__LOGO__", logo)
    out = shell.replace("__ROADMAP__", roadmap_html()).replace("__SCRIPTS__", js).replace("__VERSION__", VERSION).replace("__DATE__", VERSION_DATE)
    with open(os.path.join(ROOT, "Genesis.html"), "w", encoding="utf-8", newline="\n") as f:
        f.write(out)
    print(f"Genesis.html built – version {VERSION}, {len(out) // 1024} KB")


if __name__ == "__main__":
    build()
