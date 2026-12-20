; Ah yoo~ Browser V3 Windows installer (custom NSIS, built on Linux with makensis)
Unicode True
!include "MUI2.nsh"
!include "nsDialogs.nsh"
!include "LogicLib.nsh"

!define APPNAME "Ah yoo~ Browser（第3版）"
!define APPVERSION "0.3.3"
!define EXENAME "Ah Yoo Browser V3.exe"
!define UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\com.ahyoo.browser.v3"

Name "${APPNAME} ${APPVERSION}"
OutFile "..\dist\Ah-yoo-Browser-V3-Setup-0.3.3.exe"
InstallDir "$LOCALAPPDATA\Programs\Ah Yoo Browser V3"
RequestExecutionLevel admin
SetCompressor /SOLID lzma
BrandingText "AHYOO GAMER"

!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXENAME}"
!define MUI_FINISHPAGE_RUN_TEXT "完成後開啟 Ah yoo~ Browser"
!define MUI_ABORTWARNING

Var PerMachine
Var RadioAll
Var RadioMe

Page custom ScopePage ScopePageLeave
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "TradChinese"

Function .onInit
  StrCpy $PerMachine "0"
  ${IfNot} ${Silent}
    ReadRegStr $R0 HKCU "${UNINSTKEY}" "UninstallString"
    ${If} $R0 == ""
      ReadRegStr $R0 HKLM "${UNINSTKEY}" "UninstallString"
    ${EndIf}
    ${If} $R0 != ""
      MessageBox MB_YESNOCANCEL|MB_ICONQUESTION "偵測到已安裝的 Ah yoo~ Browser（第3版）。$\n$\n按「是」：更新並保留資料（書籤、擴充功能、設定）$\n按「否」：刪除全部資料並重新安裝$\n按「取消」：取消安裝" IDYES keepData IDNO wipeData
      Abort
      wipeData:
        RMDir /r "$APPDATA\Ah Yoo Browser V3"
        RMDir /r "$APPDATA\ah-yoo-browser-v3"
      keepData:
    ${EndIf}
  ${EndIf}
FunctionEnd

Function ScopePage
  ${If} ${Silent}
    Abort
  ${EndIf}
  nsDialogs::Create 1018
  Pop $0
  ${NSD_CreateLabel} 0 0 100% 36u "請選擇安裝範圍："
  Pop $0
  ${NSD_CreateRadioButton} 10u 40u 90% 14u "僅為我安裝（不需要系統管理員權限）"
  Pop $RadioMe
  ${NSD_CreateRadioButton} 10u 62u 90% 14u "為所有使用者安裝"
  Pop $RadioAll
  ${NSD_Check} $RadioMe
  nsDialogs::Show
FunctionEnd

Function ScopePageLeave
  ${NSD_GetState} $RadioAll $0
  ${If} $0 == ${BST_CHECKED}
    StrCpy $PerMachine "1"
    SetShellVarContext all
    StrCpy $INSTDIR "$PROGRAMFILES64\Ah Yoo Browser V3"
  ${Else}
    StrCpy $PerMachine "0"
    SetShellVarContext current
    StrCpy $INSTDIR "$LOCALAPPDATA\Programs\Ah Yoo Browser V3"
  ${EndIf}
FunctionEnd

Section "Install"
  SetOutPath "$INSTDIR"
  File /r "..\dist\win-unpacked\*.*"
  CreateShortCut "$DESKTOP\${APPNAME}.lnk" "$INSTDIR\${EXENAME}" "" "$INSTDIR\${EXENAME}" 0
  CreateDirectory "$SMPROGRAMS\${APPNAME}"
  CreateShortCut "$SMPROGRAMS\${APPNAME}\${APPNAME}.lnk" "$INSTDIR\${EXENAME}" "" "$INSTDIR\${EXENAME}" 0
  WriteUninstaller "$INSTDIR\Uninstall.exe"
  ${If} $PerMachine == "1"
    WriteRegStr HKLM "${UNINSTKEY}" "DisplayName" "${APPNAME} ${APPVERSION}"
    WriteRegStr HKLM "${UNINSTKEY}" "UninstallString" "$INSTDIR\Uninstall.exe"
    WriteRegStr HKLM "${UNINSTKEY}" "DisplayIcon" "$INSTDIR\${EXENAME}"
    WriteRegStr HKLM "${UNINSTKEY}" "DisplayVersion" "${APPVERSION}"
    WriteRegStr HKLM "${UNINSTKEY}" "Publisher" "AHYOO GAMER"
  ${Else}
    WriteRegStr HKCU "${UNINSTKEY}" "DisplayName" "${APPNAME} ${APPVERSION}"
    WriteRegStr HKCU "${UNINSTKEY}" "UninstallString" "$INSTDIR\Uninstall.exe"
    WriteRegStr HKCU "${UNINSTKEY}" "DisplayIcon" "$INSTDIR\${EXENAME}"
    WriteRegStr HKCU "${UNINSTKEY}" "DisplayVersion" "${APPVERSION}"
    WriteRegStr HKCU "${UNINSTKEY}" "Publisher" "AHYOO GAMER"
  ${EndIf}
SectionEnd

Section "Uninstall"
  RMDir /r "$INSTDIR"
  Delete "$DESKTOP\${APPNAME}.lnk"
  RMDir /r "$SMPROGRAMS\${APPNAME}"
  DeleteRegKey HKCU "${UNINSTKEY}"
  DeleteRegKey HKLM "${UNINSTKEY}"
  MessageBox MB_YESNO|MB_ICONQUESTION "要同時刪除使用者資料（書籤、擴充功能、設定）嗎？" IDNO done
  RMDir /r "$APPDATA\Ah Yoo Browser V3"
  RMDir /r "$APPDATA\ah-yoo-browser-v3"
  done:
SectionEnd
