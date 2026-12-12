param(
  [string]$OutputDir = "./backups",
  [int]$Keep = 14
)
$ErrorActionPreference = "Stop"
New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null
$stamp = Get-Date -Format "yyyyMMdd-HHmmss"
$file = Join-Path $OutputDir "aiwriter-$stamp.dump"
$container = $env:AIWRITER_POSTGRES_CONTAINER
if ([string]::IsNullOrWhiteSpace($container)) { $container = "aiwriter-postgres" }
$containerFile = "/tmp/aiwriter-$stamp.dump"
docker exec $container pg_dump -U aiwriter -d aiwriter -Fc -f $containerFile
if ($LASTEXITCODE -ne 0) { throw "pg_dump failed" }
docker cp "$container`:$containerFile" $file
if ($LASTEXITCODE -ne 0) { throw "docker cp failed" }
docker exec $container rm -f $containerFile
if ($LASTEXITCODE -ne 0) { throw "temporary dump cleanup failed" }
Get-ChildItem $OutputDir -Filter "*.dump" | Sort-Object LastWriteTime -Descending | Select-Object -Skip $Keep | Remove-Item -Force
Write-Output "Created $file"
