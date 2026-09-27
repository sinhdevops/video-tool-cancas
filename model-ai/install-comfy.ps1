param([Parameter(Mandatory = $true)][string]$TorchIndexUrl)
$ErrorActionPreference = 'Stop'
# Select the CUDA wheel index matching your driver at https://pytorch.org/get-started/locally/.
if ($TorchIndexUrl -notmatch '^https://download\.pytorch\.org/whl/cu[0-9]+/?$') { throw 'Use an official PyTorch CUDA wheel index URL.' }
$python = Join-Path $PSScriptRoot '.venv/Scripts/python.exe'
if (-not (Test-Path -LiteralPath $python)) { throw 'Run setup.ps1 first.' }
$comfyRoot = Join-Path $PSScriptRoot 'ComfyUI'
if (-not (Test-Path -LiteralPath $comfyRoot)) {
    $release = Invoke-RestMethod -Uri 'https://api.github.com/repos/Comfy-Org/ComfyUI/releases/latest'
    git clone --depth 1 --branch $release.tag_name https://github.com/Comfy-Org/ComfyUI.git $comfyRoot
    if ($LASTEXITCODE -ne 0) { throw 'ComfyUI clone failed.' }
} else {
    if (-not (Test-Path -LiteralPath (Join-Path $comfyRoot 'main.py'))) { throw 'Existing ComfyUI folder is incomplete. Inspect it before continuing.' }
    Write-Host 'Using existing ComfyUI checkout without resetting or updating it.'
}
& $python -m pip install torch torchvision torchaudio --index-url $TorchIndexUrl
if ($LASTEXITCODE -ne 0) { throw 'PyTorch installation failed.' }
& $python -m pip install -r (Join-Path $comfyRoot 'requirements.txt')
if ($LASTEXITCODE -ne 0) { throw 'ComfyUI dependency installation failed.' }
Write-Host 'ComfyUI installed. Start it with start-comfy.ps1; see README.md.'
