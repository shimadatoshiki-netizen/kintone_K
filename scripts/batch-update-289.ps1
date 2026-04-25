$baseUrl = "https://1pp21spr8qng.cybozu.com"
$appId = 289
$token = "qxFMG3lM9WujEcfmcnikcfSwjRXFwz2ltcvolCH0"

$headers = @{
  "X-Cybozu-API-Token" = $token
  "Content-Type" = "application/json"
}

function To-Num($v) {
  if ($null -eq $v) { return 0 }
  if ([string]::IsNullOrWhiteSpace([string]$v)) { return 0 }
  try { return [double]$v } catch { return 0 }
}

function Round-ByMode($value, $mode) {
  switch ($mode) {
    "切り上げ" { return [math]::Ceiling($value) }
    "切り捨て" { return [math]::Floor($value) }
    default { return [math]::Round($value, 0, [System.MidpointRounding]::AwayFromZero) }
  }
}

function Get-AllRecords {
  param(
    [string]$BaseUrl,
    [int]$AppId,
    [hashtable]$Headers
  )

  $allRecords = @()
  $offset = 0
  $limit = 500

  while ($true) {
    $query = "limit $limit offset $offset"
    $url = "$BaseUrl/k/v1/records.json?app=$AppId&query=$([uri]::EscapeDataString($query))"

    Write-Host "取得URL: $url"
    $res = Invoke-RestMethod -Method Get -Uri $url -Headers $Headers

    $records = @($res.records)
    $count = $records.Count
    $allRecords += $records

    Write-Host "取得件数: $count / 累計: $($allRecords.Count)"

    if ($count -lt $limit) {
      break
    }

    $offset += $limit
  }

  return $allRecords
}

function Build-UpdateRecord {
  param($Record)

  $id = [string]$Record.'$id'.value
  $subtotal = To-Num $Record.合計.value

  $roundingMode = [string]$Record.丸め区分_見積用.value
  if ([string]::IsNullOrWhiteSpace($roundingMode)) {
    $roundingMode = "四捨五入"
  }

  $taxType = [string]$Record.税込み_税抜_js.value
  if ([string]::IsNullOrWhiteSpace($taxType)) {
    $taxType = "（税込み）"
  }

  $tax = Round-ByMode ($subtotal * 0.1) $roundingMode
  $totalWithTax = $subtotal + $tax

  if ($taxType -eq "（税抜）") {
    $displayAmount = $subtotal
  } else {
    $displayAmount = $totalWithTax
  }

  if (-not ($displayAmount -is [double] -or $displayAmount -is [int] -or $displayAmount -is [long])) {
    return $null
  }

  $currentValue = To-Num $Record.御見積金額_税込.value
  $nextValue = [double]([math]::Round($displayAmount, 0, [System.MidpointRounding]::AwayFromZero))

  if ($currentValue -eq $nextValue) {
    return $null
  }

  return @{
    id = $id
    record = @{
      "御見積金額_税込" = @{
        value = [string][int64]$nextValue
      }
    }
  }
}

function Split-Array {
  param(
    [array]$Array,
    [int]$Size
  )

  $chunks = @()
  for ($i = 0; $i -lt $Array.Count; $i += $Size) {
    $end = [Math]::Min($i + $Size - 1, $Array.Count - 1)
    $chunk = $Array[$i..$end]
    $chunks += ,@($chunk)
  }
  return $chunks
}

try {
  Write-Host "全件取得開始"
  $allRecords = Get-AllRecords -BaseUrl $baseUrl -AppId $appId -Headers $headers
  Write-Host "総取得件数: $($allRecords.Count)"

  $updateRecords = @()
  foreach ($r in $allRecords) {
    $u = Build-UpdateRecord -Record $r
    if ($null -ne $u) {
      $updateRecords += $u
    }
  }

  Write-Host "更新対象件数: $($updateRecords.Count)"

  if ($updateRecords.Count -eq 0) {
    Write-Host "更新対象なし"
    exit 0
  }

  # まずは5件だけ試す
  $targetUpdates = @($updateRecords | Select-Object -First 5)

  Write-Host "テスト更新件数: $($targetUpdates.Count)"
  $chunks = Split-Array -Array $targetUpdates -Size 100

  foreach ($chunk in $chunks) {
    $body = @{
      app = $appId
      records = @($chunk)
    } | ConvertTo-Json -Depth 10

    Write-Host "更新実行..."
    Write-Host $body

    $res = Invoke-RestMethod `
      -Method Put `
      -Uri "$baseUrl/k/v1/records.json" `
      -Headers $headers `
      -Body $body

    Write-Host "更新成功:"
    $res.records
  }

  Write-Host "5件のテスト更新完了"
}
catch {
  Write-Host "エラー発生"
  Write-Host $_
  throw
}