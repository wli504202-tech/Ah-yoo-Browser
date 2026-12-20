; Ah yoo~ Browser V3 custom NSIS hooks
; electron-builder assisted installer already provides:
;   per-machine / per-user choice, install location picker, progress,
;   finish page with run-after-finish + desktop/start-menu shortcuts, /S silent.
; This hook adds the existing-install choice: update keeping data, or
; delete everything (including userData) and reinstall clean.
!macro customInit
  ${ifNot} ${isUpdated}
    ReadRegStr $R0 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\com.ahyoo.browser.v3" "UninstallString"
    ${if} $R0 != ""
      MessageBox MB_YESNOCANCEL|MB_ICONQUESTION "偵測到已安裝的 Ah yoo~ Browser（第3版）。$\n$\n按「是」：更新並保留資料（書籤、擴充功能、設定）$\n按「否」：刪除全部資料並重新安裝$\n按「取消」：取消安裝" IDYES keepData IDNO wipeData
      Abort
      wipeData:
        RMDir /r "$APPDATA\Ah Yoo Browser V3"
        RMDir /r "$APPDATA\ah-yoo-browser-v3"
      keepData:
    ${endIf}
  ${endIf}
!macroend

!macro customInstall
  CreateShortCut "$DESKTOP\Ah yoo~ Browser（第3版）.lnk" "$INSTDIR\Ah Yoo Browser V3.exe" "" "$INSTDIR\Ah Yoo Browser V3.exe" 0
!macroend
