$ErrorActionPreference = "Stop"
$root = Split-Path $PSScriptRoot -Parent
$pptx = Join-Path $root "TazaAua-presentation.pptx"
$pdf = Join-Path $root "TazaAua-presentation.pdf"
$svg = Join-Path $PSScriptRoot "logo-ppt.svg"
$shots = Join-Path $PSScriptRoot "render"
New-Item -ItemType Directory -Force $shots | Out-Null
Get-ChildItem $shots -Filter *.png | Remove-Item -Force
$spots = Get-Content (Join-Path $PSScriptRoot "logo_spots.json") -Raw -Encoding UTF8 | ConvertFrom-Json

$app = New-Object -ComObject PowerPoint.Application
try {
  $pres = $app.Presentations.Open($pptx, 0, 0, 0)
  foreach ($s in $spots) {
    $slide = $pres.Slides.Item([int]$s.slide)
    $pic = $slide.Shapes.AddPicture($svg, 0, -1, [single]($s.x * 72), [single]($s.y * 72), [single]($s.d * 72), [single]($s.d * 72))
    $pic.Name = "TazaAua logo"
    $pic.AlternativeText = "TazaAua logo"
  }
  $pres.Save()
  $pres.SaveAs($pdf, 32)
  for ($i = 1; $i -le $pres.Slides.Count; $i++) {
    $pres.Slides.Item($i).Export((Join-Path $shots ("slide-{0:D2}.png" -f $i)), "PNG", 1600, 900)
  }
  $pres.Close()
  "done: $($spots.Count) logos, $((Get-ChildItem $shots -Filter *.png).Count) images"
} finally {
  $app.Quit()
  [System.Runtime.InteropServices.Marshal]::ReleaseComObject($app) | Out-Null
}
