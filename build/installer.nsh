!include "nsDialogs.nsh"

!ifndef BUILD_UNINSTALLER
Var VcRuntimeCheckbox
Var InstallVcRuntime

!macro customPageAfterChangeDir
  Page custom VcRuntimePage VcRuntimeLeave
!macroend

Function VcRuntimePage
  ; The setup itself is per-user. Windows requests elevation for the Microsoft installer.
  SetRegView 64
  ReadRegDWORD $0 HKLM "SOFTWARE\Microsoft\VisualStudio\14.0\VC\Runtimes\x64" "Installed"
  SetRegView 32
  ${If} $0 == 1
    StrCpy $InstallVcRuntime ${BST_UNCHECKED}
    Abort
  ${EndIf}
  nsDialogs::Create 1018
  Pop $0
  ${If} $0 == error
    Abort
  ${EndIf}
  ${NSD_CreateLabel} 0 0 100% 30u "Piper text-to-speech requires the Microsoft Visual C++ x64 runtime.$\r$\nSetup can download it from Microsoft. Windows may ask for permission."
  Pop $0
  ${NSD_CreateCheckbox} 0 38u 100% 14u "Install Microsoft Visual C++ Redistributable (x64) for TTS"
  Pop $VcRuntimeCheckbox
  ${NSD_Check} $VcRuntimeCheckbox
  nsDialogs::Show
FunctionEnd

Function VcRuntimeLeave
  ${NSD_GetState} $VcRuntimeCheckbox $InstallVcRuntime
FunctionEnd

!macro customInstall
  ${If} $InstallVcRuntime == ${BST_CHECKED}
    InitPluginsDir
    SetOutPath "$PLUGINSDIR"
    File "${BUILD_RESOURCES_DIR}\install-vc-runtime.ps1"
    SetOutPath "$INSTDIR"
    nsExec::ExecToLog '"$SYSDIR\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -ExecutionPolicy Bypass -File "$PLUGINSDIR\install-vc-runtime.ps1"'
    Pop $0
    ${If} $0 == 3010
      SetRebootFlag true
    ${ElseIf} $0 != 0
      MessageBox MB_OK|MB_ICONEXCLAMATION "The Visual C++ runtime could not be installed. Multistream Helper is installed. To use Piper TTS, install the x64 runtime from Microsoft. See the README for the download link."
    ${EndIf}
  ${EndIf}
!macroend
!endif
