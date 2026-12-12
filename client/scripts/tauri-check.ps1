$ErrorActionPreference = "Stop"
$env:RUSTUP_TOOLCHAIN = "1.99.1-x86_64-pc-windows-msvc"
& npx tauri build --debug --no-bundle
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
