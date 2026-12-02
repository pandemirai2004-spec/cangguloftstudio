@echo off
REM Menyalakan website + admin Canggu Loft Studio di komputer sendiri.
REM Syarat: Laragon sudah "Start All" (MySQL menyala).
REM PHP Laragon dicari otomatis, jadi tidak perlu diubah walau Laragon ada di D:\ atau folder lain.
setlocal
cd /d "%~dp0"

set "PHP="
REM 1) Laragon tempat proyek ini berada (...\laragon\www\cangguloftstudio -> ...\laragon)
for %%R in ("%~dp0..\..") do set "ROOT=%%~fR"
call :cari "%ROOT%"
REM 2) Lokasi Laragon yang umum
if not defined PHP call :cari "D:\Sistem\laragon"
if not defined PHP call :cari "C:\laragon"
if not defined PHP call :cari "D:\laragon"
REM 3) php yang sudah ada di PATH
if not defined PHP for /f "delims=" %%P in ('where php 2^>nul') do if not defined PHP set "PHP=%%P"

if not defined PHP (
  echo PHP Laragon tidak ditemukan.
  echo Dicari di: %ROOT%\bin\php, D:\Sistem\laragon, C:\laragon, D:\laragon
  echo Pastikan Laragon sudah terpasang, atau taruh proyek di folder laragon\www.
  pause
  exit /b 1
)

echo Memakai PHP: %PHP%
start "CLS - Server PHP (jangan ditutup)" cmd /k ""%PHP%" -S localhost:8000 api/dev-server.php"
start "CLS - Website (jangan ditutup)" cmd /k "cd /d frontend && npm run dev"

timeout /t 5 /nobreak >nul
start "" http://localhost:5173/admin
exit /b 0

:cari
REM pakai versi PHP 8 paling baru di <laragon>\bin\php
if not exist "%~1\bin\php\" exit /b 0
for /f "delims=" %%D in ('dir /b /ad /o:n "%~1\bin\php\php-8*" 2^>nul') do (
  if exist "%~1\bin\php\%%D\php.exe" set "PHP=%~1\bin\php\%%D\php.exe"
)
exit /b 0