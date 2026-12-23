$ErrorActionPreference = "Stop"

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "  AiWriter Desktop Release Build Pipeline " -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan

$clientDir = Resolve-Path (Join-Path $PSScriptRoot "..")
Set-Location $clientDir

# 1. Build the exact frontend artifacts that will be checked and embedded.
Write-Host "`n[1/4] Staging web distribution assets..." -ForegroundColor Yellow
npm run stage:web
if ($LASTEXITCODE -ne 0) { throw "Web staging failed" }

# 2. Run frontend contract and bridge checks.
Write-Host "`n[2/4] Running bridge and contract tests..." -ForegroundColor Yellow
npm run typecheck
if ($LASTEXITCODE -ne 0) { throw "TypeScript check failed" }

npm run test:editor-workspace
if ($LASTEXITCODE -ne 0) { throw "Split editor workspace test failed" }

npm run test:filetree-sort
if ($LASTEXITCODE -ne 0) { throw "File tree numeric sort test failed" }

npm run test:bridge
if ($LASTEXITCODE -ne 0) { throw "Bridge contract test failed" }

npm run test:local-edition
if ($LASTEXITCODE -ne 0) { throw "Local archive and preview tests failed" }

npm run test:writing-eval
if ($LASTEXITCODE -ne 0) { throw "Writing evaluation workflow tests failed" }

npm run check:user-frontend
if ($LASTEXITCODE -ne 0) { throw "User frontend check failed" }

# 3. Build release bundle with Tauri 2
Write-Host "`n[3/4] Compiling Rust host and generating NSIS installer..." -ForegroundColor Yellow
npx tauri build
if ($LASTEXITCODE -ne 0) { throw "Tauri release build failed" }

# 4. Locate output and calculate SHA256 checksum
Write-Host "`n[4/4] Finalizing release artifacts..." -ForegroundColor Yellow
$bundleDir = Join-Path $clientDir "src-tauri\target\release\bundle\nsis"
$installers = Get-ChildItem -Path $bundleDir -Filter "*setup.exe" -ErrorAction SilentlyContinue

$releaseOutDir = Join-Path $clientDir "release"
New-Item -ItemType Directory -Force -Path $releaseOutDir | Out-Null

$standaloneExe = Join-Path $clientDir "src-tauri\target\release\aiwriter-client.exe"
if (!(Test-Path -LiteralPath $standaloneExe)) { throw "Standalone executable is missing: $standaloneExe" }
$primaryStandalone = Join-Path $releaseOutDir "AiWriter.exe"
foreach ($standaloneDest in @($primaryStandalone, (Join-Path $clientDir "AiWriter.exe"))) {
    try {
        Copy-Item -LiteralPath $standaloneExe -Destination $standaloneDest -Force
    } catch {
        if ($standaloneDest -eq $primaryStandalone) { throw }
        Write-Host "The running client was kept. New standalone executable: $primaryStandalone" -ForegroundColor Yellow
        continue
    }
    $standaloneHashStream = [System.IO.File]::OpenRead($standaloneDest)
    $standaloneHashAlgorithm = [System.Security.Cryptography.SHA256]::Create()
    try {
        $standaloneHash = [System.BitConverter]::ToString($standaloneHashAlgorithm.ComputeHash($standaloneHashStream)).Replace("-", "")
    } finally {
        $standaloneHashStream.Dispose()
        $standaloneHashAlgorithm.Dispose()
    }
    "$standaloneHash  AiWriter.exe" | Out-File -FilePath "$standaloneDest.sha256" -Encoding utf8
}

if ($installers) {
    foreach ($installer in $installers) {
        $destPath = Join-Path $releaseOutDir $installer.Name
        Copy-Item -LiteralPath $installer.FullName -Destination $destPath -Force
        
        # Calculate SHA256
        $hashStream = [System.IO.File]::OpenRead($destPath)
        $hashAlgorithm = [System.Security.Cryptography.SHA256]::Create()
        try {
            $hashString = [System.BitConverter]::ToString($hashAlgorithm.ComputeHash($hashStream)).Replace("-", "")
        } finally {
            $hashStream.Dispose()
            $hashAlgorithm.Dispose()
        }
        $hashFile = "$destPath.sha256"
        "$hashString  $($installer.Name)" | Out-File -FilePath $hashFile -Encoding utf8
        
        Write-Host "`n--------------------------------------------------" -ForegroundColor Green
        Write-Host " Release installer created successfully!" -ForegroundColor Green
        Write-Host " Location: $destPath" -ForegroundColor White
        Write-Host " Size:     $( [math]::Round($installer.Length / 1MB, 2) ) MB" -ForegroundColor White
        Write-Host " SHA256:   $hashString" -ForegroundColor White
        Write-Host " Checksum: $hashFile" -ForegroundColor White
        Write-Host "--------------------------------------------------" -ForegroundColor Green
    }
} else {
    Write-Host "Installer not found in $bundleDir, checking standalone binary..." -ForegroundColor Yellow
    $exePath = Join-Path $clientDir "src-tauri\target\release\aiwriter-client.exe"
    if (Test-Path $exePath) {
        Copy-Item -LiteralPath $exePath -Destination (Join-Path $releaseOutDir "AiWriter.exe") -Force
        Write-Host "Copied standalone executable to: $releaseOutDir\AiWriter.exe" -ForegroundColor Green
    }
}
