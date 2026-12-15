<#
.SYNOPSIS
  Install / uninstall dsh-machine-tools for one DeepSeek Harness profile.

.EXAMPLE
  .\scripts\install.ps1 -Profile desktop
  .\scripts\install.ps1 -Profile desktop -Mode bundle
  .\scripts\install.ps1 -Profile desktop -Uninstall

.DESCRIPTION
  There are two ways a DSH profile can carry this plugin, and they are mutually
  exclusive: listing the package in `dsh.profile.bundles` applies the bundle's
  OWN cordis.patch.yml, while a row inserted into the profile's patch layer
  provides the same id by hand. Doing both duplicates the id, and — worse — the
  plugin manager then refuses to uninstall the package with "other configuration
  still uses this bundle's components", because the row it is trying to stop is
  contributed by the patch layer it does not own.

  `-Mode auto` (the default) picks the mode from how the package already
  arrives:

    * the profile already lists it in `dependencies` (a `pnpm add link:…`,
      `file:…`, or a registry version) -> bundle mode: select it in
      `dsh.profile.bundles` and remove any patch-layer block left by an earlier
      install of this script;
    * otherwise -> patch mode: copy the built package into the profile's
      node_modules and add the marked block to `cordis.patch.yml`.

  `-Mode bundle` and `-Mode patch` force one mode. Bundle mode requires the
  dependency to be present already; patch mode de-selects the bundle first.

  Why a copy in patch mode instead of `pnpm add link:`: Node resolves a
  symlinked package to its real path, which leaves the profile's node_modules
  tree, so the package could no longer resolve `@deepseek-ai/*` (those live in
  `$DSH_HOME/profiles/node_modules`, a parent of the profile directory). A real
  directory under the profile keeps resolution inside that tree.

  The profile layer is added as a marked block so uninstall can remove exactly
  what install wrote, even if the user has other patch entries around it.
#>
param(
  [string]$Profile = 'desktop',
  [switch]$Uninstall,
  [switch]$SkipBuild,
  [ValidateSet('auto', 'bundle', 'patch')]
  [string]$Mode = 'auto'
)

$ErrorActionPreference = 'Stop'
$packageRoot = Split-Path -Parent $PSScriptRoot
$packageName = 'dsh-machine-tools'
$pluginId = 'machine-tools'
# Plain ASCII markers without shell metacharacters: Windows PowerShell 5.1
# parses a `>>>` inside a quoted string as a redirection token in some contexts,
# and the file is read as ANSI when it has no BOM.
$markerStart = '# dsh-machine-tools: begin'
$markerEnd = '# dsh-machine-tools: end'

$dshHome = if ($env:DSH_HOME) { $env:DSH_HOME } else { Join-Path $HOME '.dsh' }
$profileDir = Join-Path $dshHome "profiles\$Profile"
$target = Join-Path $profileDir "node_modules\$packageName"
$patchFile = Join-Path $profileDir 'cordis.patch.yml'
$manifestPath = Join-Path $profileDir 'package.json'

if (-not (Test-Path $profileDir)) {
  throw "profile directory not found: $profileDir"
}

# Read/write UTF-8 without a BOM: a BOM in a YAML patch file is a parse error
# for the loader, and Windows PowerShell 5's `-Encoding utf8` writes one.
function Read-Text([string]$path) {
  if (-not (Test-Path $path)) { return '' }
  return [IO.File]::ReadAllText($path, [Text.UTF8Encoding]::new($false))
}
function Write-Text([string]$path, [string]$text) {
  [IO.File]::WriteAllText($path, $text, [Text.UTF8Encoding]::new($false))
}

# A junction is a reparse point whose target is someone's real directory (this
# plugin's checkout, when the user installed it with `link:`). Removing it with
# `Remove-Item -Recurse` deletes THROUGH the link in some PowerShell versions,
# which would destroy the source tree. Delete the link itself instead.
function Test-IsLink([string]$path) {
  if (-not (Test-Path $path)) { return $false }
  $item = Get-Item $path -Force -ErrorAction SilentlyContinue
  if ($null -eq $item) { return $false }
  return ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0
}
function Remove-InstalledCopy([string]$path) {
  if (-not (Test-Path $path)) { return }
  if (Test-IsLink $path) {
    # `$false` = not recursive: only the reparse point goes, its target stays.
    [IO.Directory]::Delete($path, $false)
    Write-Host "removed the link at $path (its target was left alone)"
    return
  }
  Remove-Item $path -Recurse -Force
  Write-Host "removed $path"
}

function Read-Manifest {
  if (-not (Test-Path $manifestPath)) { return $null }
  return (Read-Text $manifestPath) | ConvertFrom-Json
}
function Save-Manifest($manifest) {
  # -Depth covers `dsh.profile.bundles` plus a plugin's nested config.
  $json = $manifest | ConvertTo-Json -Depth 32
  Write-Text $manifestPath $json
  # Round-trip check: ConvertTo-Json collapses a single-element array to a bare
  # string in Windows PowerShell, and a nested array becomes [[...]] — either
  # would silently break `dsh.profile.bundles`. Compare flattened string lists,
  # and reject a nesting that flattening would hide.
  $reread = (Read-Text $manifestPath) | ConvertFrom-Json
  $raw = $reread.dsh.profile.bundles
  $written = @($raw | ForEach-Object { if ($_ -is [array]) { throw "refusing to continue: $manifestPath now holds a nested dsh.profile.bundles array" } else { [string]$_ } })
  $expected = @($manifest.dsh.profile.bundles | ForEach-Object { [string]$_ })
  if (($written -join "`n") -ne ($expected -join "`n")) {
    throw "refusing to continue: rewriting $manifestPath changed dsh.profile.bundles from [$($expected -join ', ')] to [$($written -join ', ')]"
  }
  Write-Host "updated $manifestPath"
}

function Get-DependencySpec($manifest, [string]$name) {
  if ($null -eq $manifest -or $null -eq $manifest.dependencies) { return $null }
  $prop = $manifest.dependencies.PSObject.Properties[$name]
  if ($null -eq $prop) { return $null }
  return [string]$prop.Value
}
function Set-DependencySpec($manifest, [string]$name, [string]$spec) {
  if ($null -eq $manifest.PSObject.Properties['dependencies']) {
    $manifest | Add-Member -MemberType NoteProperty -Name 'dependencies' -Value ([pscustomobject]@{}) -Force
  }
  $manifest.dependencies | Add-Member -MemberType NoteProperty -Name $name -Value $spec -Force
}
function Remove-DependencySpec($manifest, [string]$name) {
  if ($null -eq $manifest -or $null -eq $manifest.dependencies) { return }
  if ($null -ne $manifest.dependencies.PSObject.Properties[$name]) {
    $manifest.dependencies.PSObject.Properties.Remove($name)
  }
}

function Get-Bundles($manifest) {
  if ($null -eq $manifest) { return @() }
  if ($null -eq $manifest.PSObject.Properties['dsh']) { return @() }
  if ($null -eq $manifest.dsh.PSObject.Properties['profile']) { return @() }
  if ($null -eq $manifest.dsh.profile.PSObject.Properties['bundles']) { return @() }
  return @($manifest.dsh.profile.bundles)
}
function Set-Bundles($manifest, $bundles) {
  if ($null -eq $manifest.PSObject.Properties['dsh']) {
    $manifest | Add-Member -MemberType NoteProperty -Name 'dsh' -Value ([pscustomobject]@{}) -Force
  }
  if ($null -eq $manifest.dsh.PSObject.Properties['profile']) {
    $manifest.dsh | Add-Member -MemberType NoteProperty -Name 'profile' -Value ([pscustomobject]@{}) -Force
  }
  # Flatten through the pipeline and re-wrap: the caller may hand over a nested
  # array (a pipeline result, or `@($bundles) + $name`), and ConvertTo-Json then
  # emits [[...]] instead of a string list. An untyped parameter plus this
  # re-wrap keeps a single-element or empty list an array without nesting it.
  $flat = @($bundles | ForEach-Object { $_ } | Where-Object { $null -ne $_ })
  $manifest.dsh.profile | Add-Member -MemberType NoteProperty -Name 'bundles' -Value ([object[]]$flat) -Force
}

# The marked block in the profile patch layer. Returns the file text unchanged
# when no block is present.
function Remove-PatchBlock {
  if (-not (Test-Path $patchFile)) { return $false }
  $text = Read-Text $patchFile
  if ($text.IndexOf($markerStart, [StringComparison]::Ordinal) -lt 0) { return $false }
  $pattern = "(?ms)^\s*" + [regex]::Escape($markerStart) + ".*?" + [regex]::Escape($markerEnd) + "\s*`r?`n?"
  $next = [regex]::Replace($text, $pattern, '')
  if ($next -eq $text) { return $false }
  Write-Text $patchFile $next
  Write-Host "removed the machine-tools block from $patchFile"
  return $true
}
function Add-PatchBlock {
  $text = Read-Text $patchFile
  if ($text.IndexOf($markerStart, [StringComparison]::Ordinal) -ge 0) {
    Write-Host 'patch block already present in cordis.patch.yml'
    return
  }
  $block = @"
$markerStart
- insert:
    - id: $pluginId
      name: $packageName
$markerEnd
"@
  $separator = if ($text -eq '' -or $text.EndsWith("`n")) { '' } else { "`r`n" }
  Write-Text $patchFile ($text + $separator + $block + "`r`n")
  Write-Host "added the machine-tools block to $patchFile"
}

if ($Uninstall) {
  $manifest = Read-Manifest
  if ($null -ne $manifest) {
    $bundles = Get-Bundles $manifest
    $dependency = Get-DependencySpec $manifest $packageName
    if (($bundles -contains $packageName) -or ($null -ne $dependency)) {
      $remaining = @($bundles | Where-Object { $_ -ne $packageName })
      Set-Bundles $manifest $remaining
      Remove-DependencySpec $manifest $packageName
      Save-Manifest $manifest
      if ($bundles -contains $packageName) { Write-Host "de-selected $packageName in dsh.profile.bundles" }
      if ($null -ne $dependency) { Write-Host "removed dependency $packageName ($dependency)" }
    } else {
      Write-Host "$packageName is not selected or installed in this profile"
    }
  }
  if (-not (Remove-PatchBlock)) {
    Write-Host "no machine-tools block in $patchFile"
  }
  Remove-InstalledCopy $target
  Write-Host 'Restart DeepSeek Harness to unload the plugin.'
  return
}

if (-not $SkipBuild) {
  Push-Location $packageRoot
  try {
    node scripts/build.mjs
    if ($LASTEXITCODE -ne 0) { throw 'build failed' }
  } finally {
    Pop-Location
  }
}

foreach ($required in @('package.json', 'cordis.patch.yml', 'lib\index.js', 'lib\client.js')) {
  if (-not (Test-Path (Join-Path $packageRoot $required))) {
    throw "missing build artifact: $required (run without -SkipBuild)"
  }
}

$manifest = Read-Manifest
if ($null -eq $manifest) {
  throw "cannot read the profile manifest: $manifestPath"
}
$dependency = Get-DependencySpec $manifest $packageName
$bundles = Get-Bundles $manifest

# Resolve the mode. A package the profile already declares as a dependency is
# bundle-managed: its own patch file applies once it is selected, and a second
# hand-written insert would duplicate the id (and block uninstall).
$resolved = $Mode
if ($Mode -eq 'auto') {
  $resolved = if ($null -ne $dependency) { 'bundle' } else { 'patch' }
}

if ($resolved -eq 'bundle') {
  if ($null -eq $dependency) {
    throw @"
bundle mode needs $packageName to be a profile dependency first.
Install it, then re-run:
  dsh plugin --profile $Profile add link:$($packageRoot -replace '\\', '/')
Or run this script without -Mode to use patch mode.
"@
  }
  Write-Host "bundle mode: $packageName is a dependency ($dependency)"
  if ($bundles -notcontains $packageName) {
    Set-Bundles $manifest (@($bundles) + $packageName)
    Save-Manifest $manifest
    Write-Host "selected $packageName in dsh.profile.bundles"
  } else {
    Write-Host "$packageName is already selected in dsh.profile.bundles"
  }
  # A block from an earlier patch-mode install is what makes the plugin manager
  # report "other configuration still uses this bundle's components".
  if (Remove-PatchBlock) {
    Write-Host 'removed the stale patch-layer block so only the bundle provides this row'
  }
} else {
  Write-Host 'patch mode: copying the built package into the profile'
  Remove-InstalledCopy $target
  New-Item -ItemType Directory -Force -Path $target | Out-Null
  foreach ($item in @('package.json', 'cordis.patch.yml', 'README.md', 'LICENSE', 'lib')) {
    $source = Join-Path $packageRoot $item
    if (Test-Path $source) {
      Copy-Item $source -Destination $target -Recurse -Force
    }
  }
  Write-Host "installed $target"
  if ($bundles -contains $packageName) {
    Set-Bundles $manifest (@($bundles | Where-Object { $_ -ne $packageName }))
    Save-Manifest $manifest
    Write-Host "de-selected $packageName in dsh.profile.bundles so the patch layer is the only provider"
  }
  Add-PatchBlock
}

Write-Host 'Restart DeepSeek Harness, then open the "Tool ledger" entry at the bottom of the left sidebar.'
