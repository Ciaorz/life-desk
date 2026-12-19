@echo off
chcp 936 >nul
title 日常集 · 启动器
cd /d "%~dp0"

set PORT=8123
set NODE_EXE=C:/Users/biode/.workbuddy/binaries/node/versions/22.22.2/node.exe
if not exist "%NODE_EXE%" set NODE_EXE=node

rem 端口已在监听 = 服务器已经在跑，直接开页面
netstat -ano | findstr /C:":8123 " | findstr /C:"LISTENING" >nul 2>nul
if not errorlevel 1 goto opened

start "日常集服务器" /min "%NODE_EXE%" serve.js
timeout /t 2 >nul

:opened
start "" "http://127.0.0.1:8123/"
exit
