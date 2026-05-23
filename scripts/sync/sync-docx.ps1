$source = "C:\Users\User\kintone-workspace\docs\export"
$baseDest = $env:DOCS_DEST
$dest = Join-Path $baseDest "docx"

if (!(Test-Path $dest)) {
  New-Item -ItemType Directory -Force -Path $dest | Out-Null
}

robocopy $source $dest *.docx /MIR /FFT /R:2 /W:2

$code = $LASTEXITCODE
if ($code -le 7) { exit 0 } else { exit $code }