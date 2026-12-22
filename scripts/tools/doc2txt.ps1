# Windows：用 Word 把 .doc／.docx 存成 UTF-8 純文字（讀備課用書、課本用）
# 用法：powershell -ExecutionPolicy Bypass -File doc2txt.ps1 <檔案.doc> <輸出.txt>
param([string]$In, [string]$Out)
$w = New-Object -ComObject Word.Application
$w.Visible = $false
try {
  $d = $w.Documents.Open((Resolve-Path $In).Path, $false, $true)
  $d.SaveAs2([ref]([IO.Path]::GetFullPath($Out)), [ref]7, [ref]$false, [ref]'', [ref]$false, [ref]'', [ref]$false, [ref]$false, [ref]$false, [ref]$false, [ref]$false, [ref]65001)
  $d.Close([ref]0)
  Write-Output "ok $Out"
} finally { $w.Quit() }
