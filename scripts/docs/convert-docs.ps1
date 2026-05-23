$source = "C:\Users\User\kintone-workspace\docs\human"
$output = "C:\Users\User\kintone-workspace\docs\export"

$pandoc = "C:\Program Files\Pandoc\pandoc.exe"

if (!(Test-Path $output)) {
  New-Item -ItemType Directory -Force -Path $output | Out-Null
}

Get-ChildItem $source -Filter *.md | ForEach-Object {

  $name = $_.BaseName
  $inFile = $_.FullName
  $outFile = Join-Path $output "$name.docx"

  & $pandoc $inFile -o $outFile

  Write-Host "converted: $name"
}