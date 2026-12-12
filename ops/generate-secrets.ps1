$ErrorActionPreference = "Stop"
$scriptPath = Join-Path $PSScriptRoot "generate-secrets.mjs"
node $scriptPath
if ($LASTEXITCODE -ne 0) {
    Write-Error "Failed to generate production secrets."
    exit 1
}
