param([switch]$AndroidOnly)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$repo = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$assets = Join-Path $repo 'apps/mobile/assets'
$resources = Join-Path $repo 'apps/mobile/android/app/src/main/res'
$transparent = [System.Drawing.Color]::Transparent
$white = [System.Drawing.Color]::White

function Save-SquareAsset($source, [int]$size, [double]$fill, $background, [string]$path) {
    $image = [System.Drawing.Bitmap]::new($size, $size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $graphics = [System.Drawing.Graphics]::FromImage($image)
    $attributes = [System.Drawing.Imaging.ImageAttributes]::new()
    try {
        $graphics.Clear($background)
        $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
        $attributes.SetWrapMode([System.Drawing.Drawing2D.WrapMode]::TileFlipXY)
        $scale = $size * $fill / [Math]::Max($source.Width, $source.Height)
        $width = [int][Math]::Round($source.Width * $scale)
        $height = [int][Math]::Round($source.Height * $scale)
        $target = [System.Drawing.Rectangle]::new([int](($size - $width) / 2), [int](($size - $height) / 2), $width, $height)
        $graphics.DrawImage($source, $target, 0, 0, $source.Width, $source.Height, [System.Drawing.GraphicsUnit]::Pixel, $attributes)
        $image.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
    } finally {
        $attributes.Dispose()
        $graphics.Dispose()
        $image.Dispose()
    }
}

function Save-MapBrand($symbol) {
    $wordmark = [System.Drawing.Image]::FromFile((Join-Path $repo 'Logo/POLIGRAM_wordmark_transparent_native.png'))
    $image = [System.Drawing.Bitmap]::new(1197, 400, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $graphics = [System.Drawing.Graphics]::FromImage($image)
    try {
        $graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
        $symbolWidth = [int][Math]::Round(334 * $symbol.Width / $symbol.Height)
        $wordmarkHeight = [int][Math]::Round(780 * $wordmark.Height / $wordmark.Width)
        $graphics.DrawImage($symbol, 33, 33, $symbolWidth, 334)
        $graphics.DrawImage($wordmark, 389, [int]((400 - $wordmarkHeight) / 2), 780, $wordmarkHeight)
        $image.Save((Join-Path $assets 'poligram_logo_lockup_transparent.png'), [System.Drawing.Imaging.ImageFormat]::Png)
    } finally {
        $graphics.Dispose()
        $image.Dispose()
        $wordmark.Dispose()
    }
}

if (!$AndroidOnly) {
    $symbol = [System.Drawing.Image]::FromFile((Join-Path $repo 'Logo/POLIGRAM_symbol_transparent_native.png'))
    try {
        Save-SquareAsset $symbol 1024 0.80 $white (Join-Path $assets 'icon.png')
        Save-SquareAsset $symbol 1024 0.54 $transparent (Join-Path $assets 'adaptive-icon.png')
        Save-SquareAsset $symbol 512 0.62 $transparent (Join-Path $assets 'splash-icon.png')
        Save-SquareAsset $symbol 48 0.94 $transparent (Join-Path $assets 'favicon.png')
        Save-MapBrand $symbol
    } finally {
        $symbol.Dispose()
    }
}

if (!(Test-Path -LiteralPath $resources -PathType Container)) { return }

$icon = [System.Drawing.Image]::FromFile((Join-Path $assets 'icon.png'))
$foreground = [System.Drawing.Image]::FromFile((Join-Path $assets 'adaptive-icon.png'))
$splash = [System.Drawing.Image]::FromFile((Join-Path $assets 'splash-icon.png'))
$densities = [ordered]@{ mdpi = 1; hdpi = 1.5; xhdpi = 2; xxhdpi = 3; xxxhdpi = 4 }
try {
    foreach ($density in $densities.Keys) {
        $scale = $densities[$density]
        $mipmap = Join-Path $resources "mipmap-$density"
        $drawable = Join-Path $resources "drawable-$density"
        foreach ($name in 'ic_launcher', 'ic_launcher_round', 'ic_launcher_foreground') {
            $retired = Join-Path $mipmap "$name.webp"
            if (Test-Path -LiteralPath $retired -PathType Leaf) { Remove-Item -LiteralPath $retired }
        }
        Save-SquareAsset $icon (48 * $scale) 1 $white (Join-Path $mipmap 'ic_launcher.png')
        Save-SquareAsset $icon (48 * $scale) 1 $white (Join-Path $mipmap 'ic_launcher_round.png')
        Save-SquareAsset $foreground (108 * $scale) 1 $transparent (Join-Path $mipmap 'ic_launcher_foreground.png')
        Save-SquareAsset $splash (288 * $scale) 1 $transparent (Join-Path $drawable 'splashscreen_logo.png')
    }
} finally {
    $icon.Dispose()
    $foreground.Dispose()
    $splash.Dispose()
}
