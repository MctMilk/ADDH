param(
    [string]$RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path,
    [string]$ResearchHost = "100.67.156.27",
    [string]$ResearchUser = "ubuntu",
    [string]$ResearchKey = "E:\UserData\Milk\Downloads\ForCopilot.pem",
    [string]$ResearchDir = "/home/ubuntu/ai-dev-hq",
    [string]$OpsHost = "100.90.39.63",
    [string]$OpsUser = "root",
    [string]$OpsKey = "E:\UserData\Milk\Downloads\CIDC-U-1c2f08d68aa9401eab5122908d990a80_longxialongxia.pem",
    [string]$OpsBackupDir = "/opt/addh-backups/hub",
    [int]$Port = 8848,
    [string]$ControlBaseUrl = "http://100.67.156.27:8848"
)

$ErrorActionPreference = "Stop"

function Invoke-Ssh {
    param(
        [string]$KeyPath,
        [string]$User,
        [string]$RemoteHost,
        [string]$Command
    )

    & ssh -i $KeyPath -o StrictHostKeyChecking=no "$User@$RemoteHost" $Command
    if ($LASTEXITCODE -ne 0) {
        throw "SSH failed: $Command"
    }
}

function Invoke-ScpFile {
    param(
        [string]$KeyPath,
        [string]$SourcePath,
        [string]$User,
        [string]$RemoteHost,
        [string]$TargetPath
    )

    & scp -i $KeyPath -o StrictHostKeyChecking=no -r $SourcePath "${User}@${RemoteHost}:$TargetPath"
    if ($LASTEXITCODE -ne 0) {
        throw "SCP failed: $SourcePath -> $TargetPath"
    }
}

$itemsToCopy = @(
    "dashboard",
    "hub",
    "library",
    "Dockerfile",
    "docker-compose.cloud.yml",
    ".env.cloud.example",
    "README.md"
)

Write-Host "Preparing remote directories..." -ForegroundColor Cyan
Invoke-Ssh -KeyPath $ResearchKey -User $ResearchUser -RemoteHost $ResearchHost -Command "mkdir -p '$ResearchDir' '$ResearchDir/secrets'"
Invoke-Ssh -KeyPath $OpsKey -User $OpsUser -RemoteHost $OpsHost -Command "mkdir -p '$OpsBackupDir'"

Write-Host "Syncing project files to OpenClaw Research..." -ForegroundColor Cyan
foreach ($item in $itemsToCopy) {
    $source = Join-Path $RepoRoot $item
    Invoke-ScpFile -KeyPath $ResearchKey -SourcePath $source -User $ResearchUser -RemoteHost $ResearchHost -TargetPath $ResearchDir
}

$remoteEnv = @"
HQ_DASHBOARD_HOST=0.0.0.0
HQ_DASHBOARD_PORT=$Port
HQ_CONTROL_BASE_URL=$ControlBaseUrl
HQ_MAILBOX_URL=$ControlBaseUrl
HQ_BACKUP_ENABLED=true
HQ_BACKUP_DIR=/app/hub/_backups
HQ_BACKUP_RETENTION=288
HQ_BACKUP_REMOTE_HOST=$OpsHost
HQ_BACKUP_REMOTE_USER=$OpsUser
HQ_BACKUP_REMOTE_PORT=22
HQ_BACKUP_REMOTE_DIR=$OpsBackupDir
HQ_BACKUP_SSH_KEY=/run/addh-secrets/yuntun-backup.pem
"@

$tempEnv = Join-Path $env:TEMP "addh-cloud.env"
Set-Content -LiteralPath $tempEnv -Value $remoteEnv -Encoding utf8

Write-Host "Uploading cloud env and backup key..." -ForegroundColor Cyan
Invoke-ScpFile -KeyPath $ResearchKey -SourcePath $tempEnv -User $ResearchUser -RemoteHost $ResearchHost -TargetPath "$ResearchDir/.env.cloud"
Invoke-ScpFile -KeyPath $ResearchKey -SourcePath $OpsKey -User $ResearchUser -RemoteHost $ResearchHost -TargetPath "$ResearchDir/secrets/yuntun-backup.pem"
Invoke-Ssh -KeyPath $ResearchKey -User $ResearchUser -RemoteHost $ResearchHost -Command "chmod 600 '$ResearchDir/secrets/yuntun-backup.pem' '$ResearchDir/.env.cloud'"

Write-Host "Starting container on OpenClaw Research..." -ForegroundColor Cyan
$remoteStart = "if sudo docker compose version >/dev/null 2>&1; then cd '$ResearchDir' && sudo docker compose -f docker-compose.cloud.yml --env-file .env.cloud up -d --build; else sudo docker rm -f addh-dashboard >/dev/null 2>&1 || true; sudo docker build -t addh-dashboard '$ResearchDir' && sudo docker run -d --name addh-dashboard --restart unless-stopped --env-file '$ResearchDir/.env.cloud' -p ${Port}:${Port} -v '$ResearchDir/dashboard:/app/dashboard' -v '$ResearchDir/hub:/app/hub' -v '$ResearchDir/library:/app/library' -v '$ResearchDir/README.md:/app/README.md:ro' -v '$ResearchDir/secrets:/run/addh-secrets:ro' addh-dashboard; fi"
Invoke-Ssh -KeyPath $ResearchKey -User $ResearchUser -RemoteHost $ResearchHost -Command $remoteStart

Write-Host "Cloud dashboard deployed at $ControlBaseUrl" -ForegroundColor Green
