$ErrorActionPreference = "Stop"

$agentRoot = [System.IO.Path]::GetFullPath($PSScriptRoot)
$venvPath = [System.IO.Path]::GetFullPath((Join-Path $agentRoot ".venv"))
$windowsPython = Join-Path $venvPath "Scripts\python.exe"
$linuxPython = Join-Path $venvPath "bin\python"

if ((Test-Path -LiteralPath $linuxPython) -and !(Test-Path -LiteralPath $windowsPython)) {
    Write-Warning "Found a Linux virtual environment at $venvPath. Windows cannot use a WSL-created venv."
    $answer = Read-Host "Remove only this detected .venv folder and create a Windows venv? [y/N]"
    if ($answer -notin @("y", "Y", "yes", "YES")) {
        throw "Setup stopped. Remove the old Flowboard venv yourself, then run this script again."
    }

    $agentPrefix = $agentRoot.TrimEnd([System.IO.Path]::DirectorySeparatorChar) + [System.IO.Path]::DirectorySeparatorChar
    if (!$venvPath.StartsWith($agentPrefix, [System.StringComparison]::OrdinalIgnoreCase)) {
        throw "Refusing to remove a venv outside the Flowboard Agent directory."
    }
    $venvItem = Get-Item -Force -LiteralPath $venvPath
    if ($venvItem.Attributes -band [System.IO.FileAttributes]::ReparsePoint) {
        throw "Refusing to recursively remove a linked or reparse-point venv directory. Inspect $venvPath manually."
    }
    Remove-Item -LiteralPath $venvPath -Recurse -Force
}
elseif ((Test-Path -LiteralPath $venvPath) -and !(Test-Path -LiteralPath $windowsPython)) {
    throw "The existing .venv is not a recognized Windows or WSL environment. Inspect $venvPath before removing it."
}

if (!(Test-Path -LiteralPath $windowsPython)) {
    if (Get-Command py -ErrorAction SilentlyContinue) {
        & py -3 -m venv $venvPath
    }
    elseif (Get-Command python -ErrorAction SilentlyContinue) {
        & python -m venv $venvPath
    }
    else {
        throw "Python 3.10 or newer was not found. Install Python for Windows, then run setup again."
    }
    if ($LASTEXITCODE -ne 0) {
        throw "Creating the Windows Python virtual environment failed with exit code $LASTEXITCODE."
    }
}

& $windowsPython -c "import sys; print(sys.version); raise SystemExit(0 if sys.version_info >= (3, 10) else 'Python 3.10 or newer is required.')"
if ($LASTEXITCODE -ne 0) {
    throw "The Flowboard Agent requires Python 3.10 or newer."
}

& $windowsPython -m pip install --upgrade pip
if ($LASTEXITCODE -ne 0) {
    throw "Upgrading pip failed with exit code $LASTEXITCODE."
}

& $windowsPython -m pip install -r (Join-Path $agentRoot "requirements.txt")
if ($LASTEXITCODE -ne 0) {
    throw "Installing Flowboard Agent requirements failed with exit code $LASTEXITCODE."
}

$flowboardRoot = Split-Path $agentRoot -Parent
$envPath = Join-Path $flowboardRoot ".env"
$envExamplePath = Join-Path $flowboardRoot ".env.example"
if (!(Test-Path -LiteralPath $envPath)) {
    Copy-Item -LiteralPath $envExamplePath -Destination $envPath
}

Write-Host "Flowboard Agent environment is ready. Edit $envPath, then run .\flowboard\agent\start-windows.ps1 from the repository root."
