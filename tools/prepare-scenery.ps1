param([string]$SourceDirectory="$env:USERPROFILE/Downloads")
$ErrorActionPreference='Stop'
Push-Location (Split-Path $PSScriptRoot -Parent)
try {
 node tools/prepare-scenery.mjs $SourceDirectory --extract
 if($LASTEXITCODE -ne 0){throw 'Asset extraction failed'}
 Add-Type -AssemblyName System.Drawing
 $assetWork=Join-Path $env:TEMP 'northline-scenery'
 Get-ChildItem -LiteralPath $assetWork -Filter '*.source' | ForEach-Object {
  $img=[System.Drawing.Image]::FromFile($_.FullName)
  $cap=if($_.Name -like 'alpine-mountain*'){1024}else{512}
  $ratio=[Math]::Min(1.0,([double]$cap/[Math]::Max($img.Width,$img.Height)))
  $bitmap=[System.Drawing.Bitmap]::new([Math]::Max(1,[int]($img.Width*$ratio)),[Math]::Max(1,[int]($img.Height*$ratio)))
  $graphics=[System.Drawing.Graphics]::FromImage($bitmap)
  try {$graphics.InterpolationMode=[System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic;$graphics.DrawImage($img,0,0,$bitmap.Width,$bitmap.Height);$bitmap.Save((Join-Path $assetWork ($_.BaseName+'.png')),[System.Drawing.Imaging.ImageFormat]::Png)} finally {$graphics.Dispose();$bitmap.Dispose();$img.Dispose()}
 }
 node tools/prepare-scenery.mjs $SourceDirectory
 if($LASTEXITCODE -ne 0){throw 'Asset preparation failed'}
} finally {Pop-Location}
