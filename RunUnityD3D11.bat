@echo off
setlocal
set "UNITY=%~1"
if "%UNITY%"=="" set "UNITY=D:\Unity\Hub\Editor\6000.0.85f1\Editor\Unity.exe"
if not exist "%UNITY%" (
  echo Unity Editor not found: %UNITY%
  echo Usage: RunUnityD3D11.bat "C:\Path\To\Unity.exe"
  exit /b 1
)
start "" "%UNITY%" -force-d3d11 -projectPath "%~dp0unity\TCMYinYang"
