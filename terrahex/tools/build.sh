#!/bin/sh
# Builds the standalone page (index.html) from app.html, the artifact source.
# app.html holds the page body only; the artifact host adds the document skeleton.
cd "$(dirname "$0")/.." || exit 1
{
  printf '<!doctype html>\n<html lang="he" dir="rtl">\n<head>\n<meta charset="utf-8">\n'
  printf '<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n'
  printf '</head>\n<body>\n'
  cat app.html
  printf '\n</body>\n</html>\n'
} > index.html
echo "built index.html"
