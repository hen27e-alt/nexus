; NEXUS custom NSIS script
; Included by electron-builder during Windows installer generation

!macro customHeader
  RequestExecutionLevel admin
!macroend

!macro customInstall
  ; Create ProgramData directory for database and logs
  CreateDirectory "$APPDATA\..\Local\Programs\NEXUS"
  CreateDirectory "C:\ProgramData\NEXUS"
  CreateDirectory "C:\ProgramData\NEXUS\logs"
  CreateDirectory "C:\ProgramData\NEXUS\results"

  ; Write install path to registry for services to find
  WriteRegStr HKLM "Software\NEXUS" "InstallDir" "$INSTDIR"
  WriteRegStr HKLM "Software\NEXUS" "Version" "${VERSION}"

  ; Add NEXUS to Windows Firewall (allow local connections only)
  nsExec::ExecToLog 'netsh advfirewall firewall add rule name="NEXUS Server" dir=in action=allow protocol=TCP localport=7700 profile=private remoteip=127.0.0.1'
!macroend

!macro customUnInstall
  ; Remove firewall rule
  nsExec::ExecToLog 'netsh advfirewall firewall delete rule name="NEXUS Server"'

  ; Remove registry entries
  DeleteRegKey HKLM "Software\NEXUS"

  ; Note: data directory C:\ProgramData\NEXUS is preserved on uninstall
  ;       Users must manually delete it to remove all data
!macroend
