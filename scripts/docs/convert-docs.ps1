$source = "C:\Users\User\kintone-workspace\docs\human"
$output = "C:\Users\User\kintone-workspace\docs\export"

if (!(Test-Path $output)) {
  New-Item -ItemType Directory -Force -Path $output | Out-Null
}

$files = Get-ChildItem -Path $source -Filter "*.md" -File

foreach ($file in $files) {
  $name = $file.BaseName
  $inFile = $file.FullName
  $outFile = Join-Path $output "$name.docx"

  pandoc $inFile -o $outFile

  Write-Host "converted: $name"
}