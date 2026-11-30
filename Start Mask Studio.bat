@echo off
setlocal
rem Starts Mask Studio's local server and opens the page in your default browser.
rem Works in any browser, including Firefox. You can also drag a dataset folder onto this file.
rem
rem Optional, for SAM 3.1: put your Fizgig folder (the one that holds fizgig.py) between the quotes below.
set "FIZGIG="

set "FOLDER=%~1"
if not defined FOLDER set /p "FOLDER=Dataset folder (paste its path, or press Enter to choose it in the page): "
rem Tidy a pasted path: drop quotes and a trailing backslash. Skipped entirely when nothing was entered.
if not defined FOLDER goto folder_done
set "FOLDER=%FOLDER:"=%"
if not defined FOLDER goto folder_done
if "%FOLDER:~-1%"=="\" set "FOLDER=%FOLDER:~0,-1%"
:folder_done
echo.
echo The page opens in your default browser. If no tab appears, go to http://127.0.0.1:8765/ yourself.
echo.

set "SCRIPT=%~dp0mask_studio_server.py"
if not defined FIZGIG goto plain
if not exist "%FIZGIG%\venv\Scripts\python.exe" goto nofizgig
if defined FOLDER goto fizgig_folder
"%FIZGIG%\venv\Scripts\python.exe" "%SCRIPT%" --open --fizgig "%FIZGIG%"
goto done
:fizgig_folder
"%FIZGIG%\venv\Scripts\python.exe" "%SCRIPT%" --open --fizgig "%FIZGIG%" --folder "%FOLDER%"
goto done

:nofizgig
echo Fizgig's Python was not found at "%FIZGIG%\venv\Scripts\python.exe".
echo Starting without SAM. Check the FIZGIG line in this file.
echo.

:plain
set "PY="
where py >nul 2>nul && set "PY=py -3"
if not defined PY where python >nul 2>nul && set "PY=python"
if not defined PY goto nopython
if defined FOLDER goto plain_folder
%PY% "%SCRIPT%" --open
goto done
:plain_folder
%PY% "%SCRIPT%" --open --folder "%FOLDER%"
goto done

:nopython
echo Python was not found. Install it from https://www.python.org/downloads/ (tick "Add python.exe to PATH"),
echo or set the FIZGIG line in this file to use Fizgig's Python.

:done
pause
