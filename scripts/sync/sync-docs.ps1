$source = "C:\Users\User\kintone-workspace\docs\human"
$dest = "K:\"

robocopy $source $dest *.md /MIR /FFT /R:2 /W:2 /XD .git node_modules

$code = $LASTEXITCODE

if ($code -le 7) {
  exit 0
} else {
  exit $code
}