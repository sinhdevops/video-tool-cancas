param(
    [Parameter(Mandatory = $true)][string]$ComfyDirectory,
    [Parameter(Mandatory = $true)][string]$PythonExe
)
$ErrorActionPreference = 'Stop'
$comfyRoot = (Resolve-Path -LiteralPath $ComfyDirectory).Path
$python = (Resolve-Path -LiteralPath $PythonExe).Path
if (-not (Test-Path -LiteralPath (Join-Path $comfyRoot 'main.py'))) { throw 'ComfyDirectory must contain ComfyUI/main.py.' }
$modelsRoot = Join-Path $PSScriptRoot 'models'
New-Item -ItemType Directory -Force -Path $modelsRoot | Out-Null
$pathsFile = Join-Path $PSScriptRoot 'comfy-paths.json'
# JSON is valid YAML and safely preserves Windows paths containing spaces.
@{ infinite_canvas = @{ base_path = $modelsRoot; checkpoints = 'checkpoints' } } | ConvertTo-Json | Set-Content -LiteralPath $pathsFile -Encoding UTF8
Push-Location -LiteralPath $comfyRoot
try {
    & $python main.py --listen 127.0.0.1 --port 8188 --extra-model-paths-config $pathsFile --disable-api-nodes
    if ($LASTEXITCODE -ne 0) { throw 'ComfyUI stopped with an error.' }
} finally { Pop-Location }
