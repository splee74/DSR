# 금융채 금리 PC 자동 수집을 Windows 작업 스케줄러에 등록 (한 번만 실행)
#   pwsh -ExecutionPolicy Bypass -File scripts\register-pc-bond-task.ps1
# 매일 09:10 · 11:10 · 19:10 · 23:10 실행. PC가 꺼져 있었으면 켜진 뒤 바로 한 번 실행.
# 해제: Unregister-ScheduledTask -TaskName 'DSR 금융채 금리 수집' -Confirm:$false
$script = Join-Path $PSScriptRoot 'pc-bond-update.mjs'
$node = (Get-Command node).Source
$action = New-ScheduledTaskAction -Execute 'conhost.exe' -Argument "--headless `"$node`" `"$script`""
$triggers = '09:10', '11:10', '19:10', '23:10' | ForEach-Object { New-ScheduledTaskTrigger -Daily -At $_ }
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -ExecutionTimeLimit (New-TimeSpan -Minutes 20) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName 'DSR 금융채 금리 수집' -Action $action -Trigger $triggers -Settings $settings `
  -Description 'KOFIA가 해외(GitHub) 접속을 막아 PC에서 금융채 금리를 수집해 GitHub에 올림 (scripts\pc-bond-update.mjs)' -Force | Out-Null
Write-Host "등록 완료. 기록: $env:LOCALAPPDATA\dsr-rates-bot.log"
