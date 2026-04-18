<#
.SYNOPSIS  Hub -> Hermes Agent Task Dispatch (via SSH + docker exec)
.PARAMETER Message  Task message
.PARAMETER TaskId   Audit ID
.PARAMETER TimeoutSec  Timeout (default 180)
#>
param(
    [Parameter(Mandatory=$true)]  [string]$Message,
    [Parameter(Mandatory=$false)] [string]$TaskId = ("dispatch-" + (Get-Date -Format "yyyyMMdd-HHmmss")),
    [Parameter(Mandatory=$false)] [int]$TimeoutSec = 180
)
$ErrorActionPreference = "Stop"

$SSH_KEY   = "E:\UserData\Milk\Downloads\CIDC-U-1c2f08d68aa9401eab5122908d990a80_longxialongxia.pem"
$SSH_USER  = "root"
$SSH_HOST  = "100.90.39.63"
$HUB_ROOT  = $PSScriptRoot
. "$PSScriptRoot\runtime\hub-writeback.ps1"

# Double-base64 encode message, then run hermes -q inside container
$MsgB64    = [Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes($Message))
$BashScript  = 'MSG=$(echo ' + $MsgB64 + ' | base64 -d)' + "`n"
$BashScript += 'docker exec hermes-gateway bash -c "cd /opt/hermes && python3 cli.py -q \"$MSG\" 2>&1 | tail -30"'
$ScriptB64 = [Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes($BashScript))
$RemoteCmd = "echo $ScriptB64 | base64 -d | bash"

Write-Host "[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] Sending task [$TaskId] to Hermes..." -ForegroundColor Magenta
Write-Host "    Message: $Message" -ForegroundColor Gray

try {
    Invoke-HubWriteback -HubRoot $HUB_ROOT -Payload @{
        action = "start"
        timestamp = (Get-Date -Format "yyyy-MM-dd HH:mm:ss")
        taskId = $TaskId
            agentId = "hermes-agent"
            agentLabel = "黑马 🐎"
            agentDisplayName = "黑马 🐎（Hermes Agent）"
            target = "hub"
            channel = "ssh"
            status = "running"
            message = $Message
    }
} catch {
    Write-Warning $_.Exception.Message
}

try {
    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName               = "ssh"
    $psi.Arguments              = "-i `"$SSH_KEY`" -o StrictHostKeyChecking=no -o ConnectTimeout=10 ${SSH_USER}@${SSH_HOST} `"$RemoteCmd`""
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError  = $true
    $psi.UseShellExecute        = $false
    $psi.CreateNoWindow         = $true
    $psi.StandardOutputEncoding = [System.Text.Encoding]::UTF8
    $psi.StandardErrorEncoding  = [System.Text.Encoding]::UTF8

    $proc     = [System.Diagnostics.Process]::Start($psi)
    $stdout   = $proc.StandardOutput.ReadToEnd()
    $stderr   = $proc.StandardError.ReadToEnd()
    $finished = $proc.WaitForExit($TimeoutSec * 1000)

    if (-not $finished) { $proc.Kill(); throw "Timeout (${TimeoutSec}s)" }

    $rawOutput = $stdout.Trim()
    if ([string]::IsNullOrWhiteSpace($rawOutput) -and -not [string]::IsNullOrWhiteSpace($stderr)) {
        $rawOutput = $stderr.Trim()
    }
    if ([string]::IsNullOrWhiteSpace($rawOutput)) { throw "Empty response from Hermes" }

    # Check for known error conditions
    if ($rawOutput -match "免费额度已用完") {
        throw "Hermes API quota exhausted (HTTP 403) - please recharge the MiniMax cloud account or switch provider"
    }
    if ($rawOutput -match "HTTP 404|Error code: 404") {
        throw "Hermes model endpoint returned 404 - check config.yaml model name"
    }

    $completedAt = (Get-Date -Format "yyyy-MM-dd HH:mm:ss")
    $result = @{
        taskId    = $TaskId; timestamp = $completedAt
        agent     = "hermes-agent"; status = "success"
        response  = $rawOutput; raw = $rawOutput
    }

    $logLine = @{
        timestamp = $completedAt; taskId = $TaskId
        agent = "黑马 🐎（Hermes Agent）"; action = "dispatch"; status = "success"
        message = $Message
        summary = $rawOutput.Substring(0, [Math]::Min(200, $rawOutput.Length))
    }

    try {
        Invoke-HubWriteback -HubRoot $HUB_ROOT -Payload @{
            action = "finish"
            timestamp = $completedAt
            taskId = $TaskId
            agentId = "hermes-agent"
            agentLabel = "黑马 🐎"
            agentDisplayName = "黑马 🐎（Hermes Agent）"
            target = "hub"
            channel = "ssh"
            status = "success"
            message = $Message
            summary = $logLine.summary
        }
    } catch {
        Write-Warning $_.Exception.Message
    }

    Write-Host "[$completedAt] Task [$TaskId] complete" -ForegroundColor Green
    Write-Host ""
    Write-Host "-- Hermes Reply --------------------------------------------" -ForegroundColor Magenta
    Write-Output $rawOutput
    Write-Host "------------------------------------------------------------" -ForegroundColor Magenta
    return $result

} catch {
    $failedAt = (Get-Date -Format "yyyy-MM-dd HH:mm:ss")

    try {
        Invoke-HubWriteback -HubRoot $HUB_ROOT -Payload @{
            action = "finish"
            timestamp = $failedAt
            taskId = $TaskId
            agentId = "hermes-agent"
            agentLabel = "黑马 🐎"
            agentDisplayName = "黑马 🐎（Hermes Agent）"
            target = "hub"
            channel = "ssh"
            status = "error"
            message = $Message
            error = $_.Exception.Message
            summary = $_.Exception.Message
        }
    } catch {
        Write-Warning $_.Exception.Message
    }

    Write-Host "[$failedAt] FAILED [$TaskId]: $($_.Exception.Message)" -ForegroundColor Red
    throw
}
