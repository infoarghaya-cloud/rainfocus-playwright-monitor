$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$python = Get-Command py -ErrorAction SilentlyContinue
if (-not $python) { $python = Get-Command python -ErrorAction SilentlyContinue }
if (-not $python) { throw 'Python 3.10+ is required. Install it from https://www.python.org/downloads/ and enable Add Python to PATH.' }
$version = & $python.Source --version
Write-Host "Using $version" -ForegroundColor Cyan
& $python.Source -m venv .venv
& .\.venv\Scripts\python.exe -m pip install --upgrade pip
& .\.venv\Scripts\python.exe -m pip install -r requirements.txt
& .\.venv\Scripts\python.exe -m playwright install chromium
Write-Host 'Installation complete. Run .\start-windows.ps1' -ForegroundColor Green