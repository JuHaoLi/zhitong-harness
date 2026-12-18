; Electron user data and updater downloads leave with the application; the Harness home is never touched.
!include FileFunc.nsh
Var UnTarget
Var UnHome

; The helper refuses unsafe roots, the installation and the Harness home, and never descends into reparse points;
; a locked file leaves residue and never fails the uninstall. customCheckAppRunning extracts window-frame.dll first.
Function un.RemoveData
  System::Call '$PLUGINSDIR\window-frame.dll::UninstallRemoveData(w "$UnTarget", w "$INSTDIR", w "$UnHome") ?c'
FunctionEnd

Function un.CleanData
  ${If} ${isUpdated}
    Return
  ${EndIf}
  ; The installer runs an older uninstaller with /KEEP_APP_DATA when replacing it from another directory.
  ${GetParameters} $R0
  ClearErrors
  ${GetOptions} $R0 "/KEEP_APP_DATA" $R1
  ${IfNot} ${Errors}
    Return
  ${EndIf}
  !ifdef DSH_USER_DATA_NAME
    ; zhitong increment: protect 智通数工AI's own home (ZTSGAI_HOME or %USERPROFILE%\.ztsgai) and only clean
    ; 智通数工AI's isolated Electron userData (${DSH_USER_DATA_NAME}), never upstream @deepseek-ai\dsh-desktop.
    ReadEnvStr $UnHome ZTSGAI_HOME
    ClearErrors
    ${If} $UnHome == ""
      StrCpy $UnHome "$PROFILE\.ztsgai"
    ${EndIf}
    StrCpy $UnTarget "$APPDATA\${PRODUCT_FILENAME}"
    Call un.RemoveData
    StrCpy $UnTarget "$APPDATA\${DSH_USER_DATA_NAME}"
    Call un.RemoveData
  !else
    ; Only a DSH_HOME published as a Windows environment variable is visible here (used by synthetic installer tests).
    ReadEnvStr $UnHome DSH_HOME
    ClearErrors
    StrCpy $UnTarget "$APPDATA\${PRODUCT_FILENAME}"
    Call un.RemoveData
    !ifdef APP_PACKAGE_NAME
      ; Electron derives user data from the package name; a scoped name nests it one directory deeper.
      StrCpy $UnTarget "$APPDATA\${APP_PACKAGE_NAME}"
      Call un.RemoveData
      System::Call '$PLUGINSDIR\window-frame.dll::UninstallRemoveEmptyParents(w "$UnTarget", w "$APPDATA") ?c'
    !endif
  !endif
  StrCpy $UnTarget "$LOCALAPPDATA\${DSH_UPDATER_CACHE_NAME}"
  Call un.RemoveData
FunctionEnd
