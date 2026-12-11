@echo off
rem PADEPOKAN PIKSEL: jalankan server lokal lalu buka browser (Brave/Chrome/Edge) layar penuh.
rem Tutup jendela hitam ini untuk menghentikan server.
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0server.ps1" -Open -Fullscreen
