$ErrorActionPreference = "Stop"

$agentRoot = [System.IO.Path]::GetFullPath($PSScriptRoot)
$windowsPython = Join-Path $agentRoot ".venv\Scripts\python.exe"
if (!(Test-Path -LiteralPath $windowsPython)) {
    throw "Windows venv not found. From the repository root, run .\flowboard\agent\setup-windows.ps1 first."
}

Set-Location -LiteralPath $agentRoot
Write-Host "Starting Flowboard Agent at http://127.0.0.1:8434 (Chrome extension socket: 127.0.0.1:8355). Press Ctrl+C to stop."
& $windowsPython -m uvicorn flowboard.main:app --host 127.0.0.1 --port 8434
exit $LASTEXITCODE
