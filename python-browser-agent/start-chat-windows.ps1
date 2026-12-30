$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
if (-not (Test-Path '.venv\Scripts\python.exe')) { throw 'Run .\install-windows.ps1 first.' }
if (-not (Test-Path '.env')) {
  Copy-Item '.env.template' '.env'
  Write-Warning 'Created .env. Edit it and add your AI API key, then start this script again.'
  notepad .env
  exit 1
}
$env:PYTHONUNBUFFERED = '1'
Start-Process 'http://127.0.0.1:8788'
& .\.venv\Scripts\python.exe .\chat_server.py