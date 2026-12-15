@echo off
chcp 65001 >nul
set PORT=%1
if "%PORT%"=="" set PORT=8080
set EP=%2
if "%EP%"=="" set EP=ep01
title IP探案社课堂服务器 [%EP%]（关闭此窗口即结束课堂）
cd /d "%~dp0"
start "" cmd /c "timeout /t 2 >nul & start http://localhost:%PORT%/stage"
set NODE=%~dp0runtime\node.exe
if not exist "%NODE%" set NODE=node
"%NODE%" server.js %PORT% %EP%
echo.
echo 服务器已停止。如果上面提示端口被占用，请换端口重试：启动课堂.bat 8081 %EP%
pause
