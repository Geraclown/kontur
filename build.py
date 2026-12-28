"""Build the standalone Kontur editor and its GitHub Pages version."""
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
DOCS = ROOT / "docs"
SCRIPTS = ("model.js", "curves.js", "floors.js", "materials.js", "notes.js", "markup.js", "ink.js", "polygons.js", "selection.js", "overlays.js", "render.js", "hex.js", "shortcuts.js", "input.js", "transform.js", "archive.js", "export.js")


def read(path):
    return path.read_text(encoding="utf-8")


def build():
    DOCS.mkdir(exist_ok=True)
    page = read(SRC / "page.html")
    scripts = "\n".join(read(SRC / name) for name in SCRIPTS)
    css = read(SRC / "style.css") + "\n" + read(SRC / "controls.css")
    editor = page.replace("/*CSS*/", css).replace("/*JS*/", scripts)
    assert editor.count("<!--DOWNLOAD-->") == 1
    link = ('<p><a style="color:var(--accent)" href="Kontur-Portable.zip" download>'
            'Скачать редактор и инструкции для работы офлайн (ZIP)</a></p>')
    online = editor.replace("<!--DOWNLOAD-->", link)
    offline = editor.replace("<!--DOWNLOAD-->", "")
    (DOCS / "index.html").write_bytes(online.encode("utf-8"))
    (DOCS / ".nojekyll").write_bytes(b"")

    with ZipFile(DOCS / "Kontur-Portable.zip", "w") as archive:
        files = {"Kontur.html": offline}
        for name in ("START.txt", "Foundry-AI.txt"):
            files[name] = read(ROOT / "guide" / name)
        for name, content in files.items():
            entry = ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, content.encode("utf-8"), compress_type=ZIP_DEFLATED)


if __name__ == "__main__":
    build()
