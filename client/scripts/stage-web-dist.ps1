$ErrorActionPreference = "Stop"
$root = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$dest = Join-Path $PSScriptRoot "..\web-dist"
New-Item -ItemType Directory -Force -Path $dest | Out-Null
Copy-Item -LiteralPath (Join-Path $root "index.html") -Destination (Join-Path $dest "index.html") -Force
Copy-Item -LiteralPath (Join-Path $root "frontend-bridge.js") -Destination (Join-Path $dest "frontend-bridge.js") -Force
Copy-Item -LiteralPath (Join-Path $root "prompt-plaza.js") -Destination (Join-Path $dest "prompt-plaza.js") -Force
Copy-Item -LiteralPath (Join-Path $root "prompt-plaza.css") -Destination (Join-Path $dest "prompt-plaza.css") -Force
Copy-Item -LiteralPath (Join-Path $root "mode-controls.js") -Destination (Join-Path $dest "mode-controls.js") -Force
Copy-Item -LiteralPath (Join-Path $root "mode-controls.css") -Destination (Join-Path $dest "mode-controls.css") -Force
Copy-Item -LiteralPath (Join-Path $root "parameter-controls.js") -Destination (Join-Path $dest "parameter-controls.js") -Force
Copy-Item -LiteralPath (Join-Path $root "parameter-controls.css") -Destination (Join-Path $dest "parameter-controls.css") -Force
if (Test-Path (Join-Path $root "agent-console.css")) {
  Copy-Item -LiteralPath (Join-Path $root "agent-console.css") -Destination (Join-Path $dest "agent-console.css") -Force
}
function Copy-TreeWithoutDeleting($source, $target) {
  New-Item -ItemType Directory -Force -Path $target | Out-Null
  Get-ChildItem -LiteralPath $source -Force | ForEach-Object {
    $targetItem = Join-Path $target $_.Name
    if ($_.PSIsContainer) {
      Copy-TreeWithoutDeleting $_.FullName $targetItem
    } else {
      Copy-Item -LiteralPath $_.FullName -Destination $targetItem -Force
    }
  }
}
Copy-TreeWithoutDeleting (Join-Path $root "assets") (Join-Path $dest "assets")
Copy-TreeWithoutDeleting (Join-Path $root "logos") (Join-Path $dest "logos")

npm run build:floating-dock
if ($LASTEXITCODE -ne 0) { throw "Floating dock build failed" }

npm run build:agent-runtime
if ($LASTEXITCODE -ne 0) { throw "Agent runtime build failed" }

npm run build:editor-workspace
if ($LASTEXITCODE -ne 0) { throw "Split editor build failed" }

node (Join-Path $PSScriptRoot "patch-tauri-bridge.mjs")
if ($LASTEXITCODE -ne 0) { throw "Tauri bridge patch failed" }

node (Join-Path $PSScriptRoot "patch-filetree-context-hook.mjs")
if ($LASTEXITCODE -ne 0) { throw "File tree context hook patch failed" }

node (Join-Path $PSScriptRoot "patch-filetree-default-collapse.mjs")
if ($LASTEXITCODE -ne 0) { throw "File tree default collapse patch failed" }

node (Join-Path $PSScriptRoot "patch-filetree-sort.mjs")
if ($LASTEXITCODE -ne 0) { throw "File tree numeric sort patch failed" }

node (Join-Path $PSScriptRoot "patch-model-picker-icons.mjs")
if ($LASTEXITCODE -ne 0) { throw "Model picker icon patch failed" }

node (Join-Path $PSScriptRoot "patch-auth-modal.mjs")
if ($LASTEXITCODE -ne 0) { throw "Auth modal patch failed" }

# The current recovered bundle is already the latest compiled frontend. The
# remaining patch scripts target older bundle markers and would overwrite or
# reject current source changes, so staging stops after the bridge injection.
