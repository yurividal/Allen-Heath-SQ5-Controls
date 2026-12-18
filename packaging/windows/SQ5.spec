# PyInstaller spec for the Windows tray build. Run from the repository root:
#     pyinstaller --noconfirm --clean packaging/windows/SQ5.spec
# Output: dist/SQ5/SQ5.exe (a folder build: starts faster than one-file and is what the installer packs).
from pathlib import Path

ROOT = Path(SPECPATH).parent.parent

a = Analysis(
    [str(ROOT / "packaging" / "windows" / "sq5_tray.py")],
    pathex=[str(ROOT)],
    datas=[(str(ROOT / "sqsurface" / "web"), "sqsurface/web")],
    hiddenimports=["pystray._win32"],
)
pyz = PYZ(a.pure)
exe = EXE(
    pyz,
    a.scripts,
    exclude_binaries=True,
    name="SQ5",
    console=False,
    icon=str(ROOT / "packaging" / "windows" / "sq5.ico"),
)
coll = COLLECT(exe, a.binaries, a.datas, name="SQ5")
