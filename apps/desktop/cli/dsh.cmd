@echo off
setlocal DisableDelayedExpansion
set "ELECTRON_RUN_AS_NODE=1"
rem zhitong increment: isolate CLI home/agents under %USERPROFILE%\.ztsgai (avoid parenthesized blocks so paths containing ")" work under cmd.exe).
set "DSH_HOME=%USERPROFILE%\.ztsgai"
if defined ZTSGAI_HOME set "DSH_HOME=%ZTSGAI_HOME%"
set "DSH_AGENTS_HOME=%DSH_HOME%\agents"
if defined ZTSGAI_AGENTS_HOME set "DSH_AGENTS_HOME=%ZTSGAI_AGENTS_HOME%"
set "ZTSGAI_HOME=%DSH_HOME%"
set "ZTSGAI_AGENTS_HOME=%DSH_AGENTS_HOME%"
rem zhitong increment: win.executableName is ztsgai (ASCII, independent of the console code page).
"%~dp0..\..\..\..\ztsgai.exe" --expose-internals "%~dp0..\..\..\app.asar\dsh\node_modules\@deepseek-ai\dsh-desktop-host\lib\cli.js" %*
exit /b %errorlevel%
