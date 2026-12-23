"""Package the public caption skill from an explicit list of release files."""
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parents[1]
NAME = "trelline-caption-cut"
FILES = (
    "SKILL.md", "LICENSE", "cli.js", "core.js",
    "examples/window-light.srt", "examples/keep.txt",
    "examples/losslesscut.csv", "examples/paper-edit.txt",
)

def build():
    destination = ROOT / "dist"
    destination.mkdir(exist_ok=True)
    archive = destination / (NAME + ".zip")
    with ZipFile(archive, "w", compression=ZIP_DEFLATED) as out:
        for file in FILES:
            source = ROOT / file
            if source.resolve() != source:
                raise ValueError(f"Expected regular source path for {file}")
            item = ZipInfo(f"{NAME}/{file}")
            item.create_system = 3
            item.external_attr = 0o100644 << 16
            out.writestr(item, source.read_bytes(), compress_type=ZIP_DEFLATED)
    print(archive.name)

if __name__ == "__main__":
    build()
