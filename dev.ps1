# Поднимает Postgres, backend, frontend и агент, затем завершается.
$ErrorActionPreference = "Stop"
$Root = $PSScriptRoot
Set-Location $Root

$Logs = Join-Path $Root "logs"
New-Item -ItemType Directory -Force -Path $Logs | Out-Null

function Test-PortListening([int]$Port) {
    $null -ne (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)
}

function Start-DevProcess([string]$Name, [string]$WorkDir, [string]$Command, [int]$Port) {
    if (Test-PortListening $Port) {
        Write-Host "$Name уже слушает порт $Port, второй экземпляр не запускаю"
        return
    }

    $log = Join-Path $Logs "$Name.log"
    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = "cmd.exe"
    $psi.Arguments = "/c $Command > `"$log`" 2>&1"
    $psi.WorkingDirectory = $WorkDir
    $psi.UseShellExecute = $false
    $psi.CreateNoWindow = $true
    [void][System.Diagnostics.Process]::Start($psi)
    Write-Host "$Name запущен, лог: logs\$Name.log"
}

Write-Host "Postgres: docker compose up -d"
docker compose up -d
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

Start-DevProcess "backend" (Join-Path $Root "backend") "npm run start:dev" 3001
# nuxt.config слушает 127.0.0.1; CORS API разрешает только http://localhost:3000
Start-DevProcess "frontend" (Join-Path $Root "frontend") "npm run dev -- --host localhost --port 3000" 3000
Start-DevProcess "agent" $Root "python -m agent" 8000

Write-Host ""
Write-Host "Фронт  http://localhost:3000/auth/login"
Write-Host "API    http://localhost:3001"
Write-Host "Агент  http://127.0.0.1:8000/health"
