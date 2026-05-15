@echo off
setlocal
cd /d "%~dp0"

where node >nul 2>nul
if %errorlevel%==0 (
  where npm >nul 2>nul
  if %errorlevel%==0 goto node_ready
)

set NODE_VERSION=v22.22.2
set NODE_DIR=.runtime\node-%NODE_VERSION%-win-x64
set NODE_ZIP=.runtime\node-%NODE_VERSION%-win-x64.zip
set NODE_URL=https://nodejs.org/dist/%NODE_VERSION%/node-%NODE_VERSION%-win-x64.zip

if not exist "%NODE_DIR%\node.exe" (
  echo 未检测到 Node.js，正在下载本地运行时...
  if not exist ".runtime" mkdir ".runtime"
  powershell -NoProfile -ExecutionPolicy Bypass -Command "Invoke-WebRequest -Uri '%NODE_URL%' -OutFile '%NODE_ZIP%'"
  powershell -NoProfile -ExecutionPolicy Bypass -Command "Expand-Archive -Path '%NODE_ZIP%' -DestinationPath '.runtime' -Force"
)

set PATH=%CD%\%NODE_DIR%;%CD%\%NODE_DIR%\node_modules\npm\bin;%PATH%

:node_ready
node -v

echo 正在检查依赖...
call npm install

start "" "http://localhost:5173"
call npm run dev
