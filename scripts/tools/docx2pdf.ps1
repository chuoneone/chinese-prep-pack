# Windows：用 Word 把 docx 轉成 PDF（檢查版面用）
# 用法：powershell -ExecutionPolicy Bypass -File docx2pdf.ps1 a.docx b.docx ...
$w = New-Object -ComObject Word.Application
$w.Visible = $false
try {
  foreach ($f in $args) {
    $full = (Resolve-Path $f).Path
    $d = $w.Documents.Open($full, $false, $true)
    $pdf = [IO.Path]::ChangeExtension($full, '.pdf')
    $d.SaveAs([ref]$pdf, [ref]17)
    $d.Close([ref]0)
    Write-Output "ok $pdf"
  }
} finally { $w.Quit() }
