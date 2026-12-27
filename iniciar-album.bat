@echo off
title JOSEPH ARTS - Album Virtual Holografico 360
echo ============================================================
echo   JOSEPH ARTS - Album Virtual Holografico 360
echo   Iniciando servidor local en http://localhost:5520 ...
echo   Cierra esta ventana cuando termines de usar el album.
echo ============================================================
start "" "http://localhost:5520"
python -m http.server 5520 --directory "%~dp0"
pause
