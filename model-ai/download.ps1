param([string]$Model = 'sdxl-lightning-4step')
$ErrorActionPreference = 'Stop'
$python = Join-Path $PSScriptRoot '.venv/Scripts/python.exe'
if (-not (Test-Path -LiteralPath $python)) { throw 'Run model-ai/setup.ps1 first.' }
& $python (Join-Path $PSScriptRoot 'download.py') $Model
if ($LASTEXITCODE -ne 0) { throw 'Model download or verification failed.' }
