@echo off
rem Starts Mask Studio's SAM 3.1 helper with Fizgig's Python.
rem Set the line below to your Fizgig folder (the one that holds fizgig.py), then double-click this file.
set "FIZGIG=C:\path\to\Fizgig"

if not exist "%FIZGIG%\venv\Scripts\python.exe" (
    echo Fizgig's Python was not found at "%FIZGIG%\venv\Scripts\python.exe".
    echo Open this file in Notepad and set FIZGIG to your Fizgig folder.
    pause
    exit /b 1
)
"%FIZGIG%\venv\Scripts\python.exe" "%~dp0mask_studio_sam_server.py" --fizgig "%FIZGIG%" %*
pause
