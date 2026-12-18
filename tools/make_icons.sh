#!/bin/sh
# Draws the SQ5 icon (dark panel, teal outline, three faders) and writes every size the web app
# the Windows build and the Android app need. Requires ImageMagick 7 and the DejaVu Sans Bold font.
set -eu
cd "$(dirname "$0")/.."
OUT=sqsurface/web/icons
mkdir -p "$OUT" packaging/windows
MASTER=$(mktemp --suffix=.png)
trap 'rm -f "$MASTER"' EXIT
magick -size 1024x1024 xc:'#101418' \
  -fill none -stroke '#1fa3a3' -strokewidth 20 -draw 'roundrectangle 52,52 972,972 140,140' \
  -stroke none -fill white -font DejaVu-Sans-Bold -pointsize 300 -gravity north -annotate +0+110 'SQ5' -gravity northwest \
  -fill '#05070a' -stroke '#3a444d' -strokewidth 6 \
  -draw 'roundrectangle 284,500 316,880 16,16' -draw 'roundrectangle 496,500 528,880 16,16' -draw 'roundrectangle 708,500 740,880 16,16' \
  -stroke none \
  -fill '#e6eaee' -draw 'roundrectangle 216,704 384,796 18,18' -fill '#20262c' -draw 'rectangle 216,744 384,756' \
  -fill '#ffd60a' -draw 'roundrectangle 428,556 596,648 18,18' -fill '#20262c' -draw 'rectangle 428,596 596,608' \
  -fill '#e6eaee' -draw 'roundrectangle 640,636 808,728 18,18' -fill '#20262c' -draw 'rectangle 640,676 808,688' \
  "$MASTER"
for n in 512 192; do magick "$MASTER" -resize ${n}x${n} -alpha off -depth 8 "PNG24:$OUT/icon-$n.png"; done
magick "$MASTER" -resize 180x180 -alpha off -depth 8 "PNG24:$OUT/apple-touch-icon.png"
magick "$MASTER" -resize 32x32 -alpha off -depth 8 "PNG24:$OUT/favicon-32.png"
magick "$MASTER" -define icon:auto-resize=256,64,48,32,24,16 packaging/windows/sq5.ico
# Android launcher icon, one per screen density.
for pair in mdpi:48 hdpi:72 xhdpi:96 xxhdpi:144 xxxhdpi:192; do
  d=android/app/src/main/res/mipmap-${pair%%:*}
  mkdir -p "$d"
  magick "$MASTER" -resize ${pair##*:}x${pair##*:} -alpha off -depth 8 "PNG24:$d/ic_launcher.png"
done
