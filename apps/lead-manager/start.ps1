param(
  [string]$ApiKey = ""
)

$ErrorActionPreference = "Stop"

$projectRoot = Resolve-Path (Join-Path $PSScriptRoot "..\..")
$bundledNode = Join-Path $env:USERPROFILE ".cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe"

if (-not $ApiKey) {
  $ApiKey = Read-Host "Enter Google Maps API key"
}

if (-not $ApiKey) {
  Write-Error "Google Maps API key is empty."
  exit 1
}

if (Test-Path $bundledNode) {
  $nodePath = $bundledNode
} else {
  $nodePath = "node"
}

$env:GOOGLE_MAPS_API_KEY = $ApiKey
Set-Location $projectRoot

Write-Host "Starting Lead Manager: http://localhost:4273/"
Write-Host "Press Ctrl + C to stop."
& $nodePath "apps\lead-manager\server.mjs"
