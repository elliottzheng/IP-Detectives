@echo off
chcp 65001 >nul
set PORT=%1
if "%PORT%"=="" set PORT=8080
set EP=%2
if "%EP%"=="" set EP=ep01
title IP探案社 · 单机游玩 [%EP%]（关闭此窗口即结束游戏）
cd /d "%~dp0"
start "" cmd /c "timeout /t 2 >nul & start http://localhost:%PORT%/"
set NODE=%~dp0runtime\node.exe
if not exist "%NODE%" set NODE=node
"%NODE%" server.js %PORT% %EP% --solo
echo.
echo 游戏已停止。如果上面提示端口被占用，请换端口重试：启动游戏.bat 8081 %EP%
pause
