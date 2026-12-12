param(
  [Parameter(Mandatory=$true)][string]$File,
  [string]$Database = "aiwriter",
  [string]$Username = "aiwriter"
)
$ErrorActionPreference = "Stop"
if (!(Test-Path -LiteralPath $File)) { throw "Backup file not found: $File" }
$container = $env:AIWRITER_POSTGRES_CONTAINER
if ([string]::IsNullOrWhiteSpace($container)) { $container = "aiwriter-postgres" }
$containerFile = "/tmp/aiwriter-restore-$([guid]::NewGuid().ToString('N')).dump"
docker cp (Resolve-Path -LiteralPath $File) "$container`:$containerFile"
if ($LASTEXITCODE -ne 0) { throw "docker cp failed" }
docker exec $container pg_restore -U $Username -d $Database --clean --if-exists $containerFile
$restoreCode = $LASTEXITCODE
docker exec $container rm -f $containerFile
if ($restoreCode -ne 0) { throw "pg_restore failed" }
Write-Output "Restored $File"
