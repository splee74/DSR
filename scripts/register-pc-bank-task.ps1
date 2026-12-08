# 은행 대출금리(주담대·전세) PC 자동 수집을 Windows 작업 스케줄러에 등록 (한 번만 실행)
#   pwsh -ExecutionPolicy Bypass -File scripts\register-pc-bank-task.ps1
# 평일 10:40 · 13:40 · 16:40 실행. PC가 꺼져 있었으면 켜진 뒤 바로 한 번 실행.
# 해제: Unregister-ScheduledTask -TaskName 'DSR 은행 대출금리 수집' -Confirm:$false
$script = Join-Path $PSScriptRoot 'pc-bank-update.mjs'
$node = (Get-Command node).Source
$action = New-ScheduledTaskAction -Execute 'conhost.exe' -Argument "--headless `"$node`" `"$script`""
$days = 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'
$triggers = '10:40', '13:40', '16:40' | ForEach-Object { New-ScheduledTaskTrigger -Weekly -DaysOfWeek $days -At $_ }
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -ExecutionTimeLimit (New-TimeSpan -Minutes 20) -MultipleInstances IgnoreNew
Register-ScheduledTask -TaskName 'DSR 은행 대출금리 수집' -Action $action -Trigger $triggers -Settings $settings `
  -Description 'findsr.kr 금리표에서 6대 은행 주담대·전세 금리를 가져와 rates.json 에 반영해 GitHub에 올림 (scripts\pc-bank-update.mjs)' -Force | Out-Null
Write-Host "등록 완료. 기록: $env:LOCALAPPDATA\dsr-bank-bot.log"
