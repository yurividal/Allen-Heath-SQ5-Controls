# Builds the SQ5 Windows installer. Run in PowerShell from anywhere:
#     powershell -ExecutionPolicy Bypass -File packaging\windows\build.ps1
# Needs: Python 3.11+ on PATH, and Inno Setup 6 (https://jrsoftware.org/isdl.php) for the installer step.
# Result: dist\SQ5\SQ5.exe (portable folder) and dist\SQ5-Setup-<version>.exe (installer).
$ErrorActionPreference = "Stop"
$root = Resolve-Path (Join-Path $PSScriptRoot "..\..")
Set-Location $root

python -m venv .venv-build
$py = Join-Path $root ".venv-build\Scripts\python.exe"
& $py -m pip install --upgrade pip
& $py -m pip install ".[tray]" pyinstaller
if ($LASTEXITCODE -ne 0) { throw "pip install failed" }

& $py -m PyInstaller --noconfirm --clean packaging\windows\SQ5.spec
if ($LASTEXITCODE -ne 0) { throw "PyInstaller failed" }

$iscc = @(
    (Get-Command ISCC.exe -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Source),
    "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe",
    "$env:ProgramFiles\Inno Setup 6\ISCC.exe"
) | Where-Object { $_ -and (Test-Path $_) } | Select-Object -First 1
if (-not $iscc) {
    Write-Warning "Inno Setup 6 not found: built dist\SQ5 only. Install it from https://jrsoftware.org/isdl.php and run this script again for the installer."
    exit 0
}
& $iscc packaging\windows\SQ5.iss
if ($LASTEXITCODE -ne 0) { throw "Inno Setup failed" }
Write-Host "Done: $(Get-ChildItem dist\SQ5-Setup-*.exe | Select-Object -ExpandProperty FullName)"
