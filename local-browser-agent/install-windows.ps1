param([string]$Model = "qwen2.5:7b")
$ErrorActionPreference = "Stop"

$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node) { throw "Node.js 22 or newer is required. Install it from https://nodejs.org/ and rerun this script." }
$versionText = node -p "process.versions.node"
$major = [int]($versionText.Split('.')[0])
if ($major -lt 20) { throw "Node.js 20+ is required. Current version: $versionText" }

Set-Location $PSScriptRoot
if (-not (Test-Path ".env")) { Copy-Item ".env.example" ".env" }
Write-Host "Installing Node dependencies..." -ForegroundColor Cyan
npm install
Write-Host "Installing Playwright Chromium..." -ForegroundColor Cyan
npx playwright install chromium

$ollama = Get-Command ollama -ErrorAction SilentlyContinue
if ($ollama) {
  Write-Host "Downloading local model $Model..." -ForegroundColor Cyan
  ollama pull $Model
} else {
  Write-Warning "Ollama was not found. Install it from https://ollama.com/download, open Ollama, then run: ollama pull $Model"
}

Write-Host "Installation complete." -ForegroundColor Green
Write-Host "Start the app with: .\start-windows.ps1"