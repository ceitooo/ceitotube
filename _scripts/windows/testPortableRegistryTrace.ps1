$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

. (Join-Path $PSScriptRoot 'portableRegistryTrace.ps1')

foreach ($key in @(
  'HKEY_CURRENT_USER\Software\CeitoTube',
  '\REGISTRY\USER\S-1-5-21-1-2-3-1000\Software\CeitoTube\Settings',
  'HKEY_CURRENT_USER\Software\Classes\ceitotube\shell\open\command',
  'HKEY_CURRENT_USER\Software\Classes\AppUserModelId\electron.app.CeitoTube',
  'HKEY_CURRENT_USER\Software\Classes\AppUserModelId\io.ceitotube.ceitotube'
)) {
  if (-not (Test-CeitoTubeRegistryPath -Path $key)) {
    throw "Application registry key was ignored: $key"
  }
  foreach ($field in @('KeyName', 'ResolvedKeyName')) {
    $eventData = @{ Status = '0x0'; Disposition = '1'; InfoClass = '0' }
    $eventData[$field] = $key
    foreach ($eventId in @(
      $registryEventId.CreateKey, $registryEventId.SetValue,
      $registryEventId.DeleteValue, $registryEventId.DeleteKey,
      $registryEventId.Flush, $registryEventId.SetSecurity,
      $registryEventId.SetInformation
    )) {
      if (-not (Test-PortableHostRegistryMutation -EventId $eventId -EventData $eventData)) {
        throw "Application registry mutation was ignored: $eventId, $field, $key"
      }
    }
    $eventData.Status = '0xC0000022'
    if (Test-PortableHostRegistryMutation -EventId $registryEventId.SetValue -EventData $eventData) {
      throw 'A failed write was counted as a mutation'
    }
    $eventData.Status = '0x0'
    $eventData.Disposition = '2'
    if (Test-PortableHostRegistryMutation -EventId $registryEventId.CreateKey -EventData $eventData) {
      throw 'Opening an existing key was counted as a mutation'
    }
    $eventData.InfoClass = '1'
    if (Test-PortableHostRegistryMutation -EventId $registryEventId.SetInformation -EventData $eventData) {
      throw 'Runtime handle configuration was counted as a mutation'
    }
  }
}

foreach ($key in @(
  'HKEY_LOCAL_MACHINE\Software\Microsoft\SystemCertificates',
  'HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Internet Settings',
  '\REGISTRY\MACHINE\SYSTEM\CurrentControlSet\Services\bam\State\UserSettings\S-1-5-21-1-2-3-1000',
  'HKEY_CURRENT_USER\Software\Classes\Local Settings\Software\Microsoft\Windows\Shell\MuiCache',
  'HKEY_CURRENT_USER\Software\CeitoTubeOther',
  '\REGISTRY\A\private-hive\View64\USER\Software\CeitoTube',
  'HKEY_CURRENT_USER\Software\OtherCeitoTube'
)) {
  $eventData = @{
    Status = '0x0'
    KeyName = $key
    ValueName = 'C:\Portable\CeitoTube.exe.FriendlyAppName'
    CapturedData = 'CeitoTube'
  }
  if (Test-PortableHostRegistryMutation -EventId $registryEventId.SetValue -EventData $eventData) {
    throw "System registry activity was counted as application state: $key"
  }
}

$state = @(ConvertTo-MatchingRegistryState -Lines @(
  '',
  'HKEY_CURRENT_USER\Software\CeitoTube',
  '    Setting    REG_SZ    CeitoTube',
  'End of search: 1 match(es) found.'
) -Search 'CeitoTube')
if ($state.Count -ne 2 -or
    $state[0] -ne 'HKEY_CURRENT_USER\Software\CeitoTube' -or
    $state[1] -ne 'HKEY_CURRENT_USER\Software\CeitoTube: Setting    REG_SZ    CeitoTube') {
  throw 'Registry snapshot keys or values did not retain their paths'
}

Write-Output 'Windows portable registry trace policy tests passed.'
