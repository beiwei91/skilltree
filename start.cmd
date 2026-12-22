@echo off
chcp 65001 >nul
setlocal
pushd "%~dp0" || exit /b 1
where node >nul 2>&1 || goto nodeerror
where npm.cmd >nul 2>&1 || goto nodeerror
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||a===22&&b>=12?0:1)" || goto nodeerror
if not exist "node_modules\.bin\vite.cmd" call install.cmd auto
if errorlevel 1 goto failed
if not exist "dist\index.html" call npm.cmd run build
if errorlevel 1 goto failed
node scripts/server.mjs %1
if errorlevel 1 goto failed
popd
exit /b 0
:nodeerror
echo 请安装 Node.js 22.12 或更高版本及 npm，再重新启动。
pause
exit /b 1
:failed
echo 操作失败，请检查上方错误、网络连接、目录写入权限及磁盘空间。
pause
exit /b 1
