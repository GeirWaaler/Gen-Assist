"""Build GenAssist.html from src/ (one self-contained file to open in Edge or Chrome).

Run:  python3 build.py
"""
import os

VERSION = "0.5"
VERSION_DATE = "2026-11-30"
ROOT = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ROOT, "src")
SCRIPTS = ["util.js", "vault.js", "gedcom.js", "tree.js", "rel.js", "sync.js", "backup.js", "ai.js", "life.js", "pages.js", "app.js"]   # in this order


def build():
    shell = open(os.path.join(SRC, "shell.html"), encoding="utf-8").read()
    js = "\n".join(f"/* ===== {name} ===== */\n" + open(os.path.join(SRC, name), encoding="utf-8").read() for name in SCRIPTS)
    if "</script" in js.lower():
        raise SystemExit("A script contains </script> – that would end the page's script early.")
    out = shell.replace("__SCRIPTS__", js).replace("__VERSION__", VERSION).replace("__DATE__", VERSION_DATE)
    with open(os.path.join(ROOT, "GenAssist.html"), "w", encoding="utf-8", newline="\n") as f:
        f.write(out)
    print(f"GenAssist.html built – version {VERSION}, {len(out) // 1024} KB")


if __name__ == "__main__":
    build()
