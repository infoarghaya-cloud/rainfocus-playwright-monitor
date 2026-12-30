$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
if (-not (Test-Path '.venv\Scripts\python.exe')) { throw 'Run .\install-windows.ps1 first.' }
if (-not (Test-Path '.env')) {
  Copy-Item '.env.template' '.env'
  Write-Warning 'Created .env. Add your AI API key and start this script again.'
  notepad .env
  exit 1
}
if ((Get-Content '.env' -Raw) -match 'PASTE_YOUR_PROVIDER_API_KEY_HERE') {
  Write-Warning 'Add your AI API key to .env before starting the chatbot.'
  notepad .env
  exit 1
}
$env:PYTHONUNBUFFERED = '1'
Start-Job -ScriptBlock { Start-Sleep -Seconds 3; Start-Process 'http://127.0.0.1:8788' } | Out-Null
& .\.venv\Scripts\python.exe .\chat_server.py