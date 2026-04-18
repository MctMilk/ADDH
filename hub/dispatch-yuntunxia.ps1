<#
.SYNOPSIS  Hub -> YunTunXia (OpenClaw Ops) Task Dispatch
.PARAMETER Message  Task message
.PARAMETER TaskId   Audit ID
.PARAMETER TimeoutSec  Timeout (default 120)
#>
param(
    [Parameter(Mandatory=$true)]  [string]$Message,
    [Parameter(Mandatory=$false)] [string]$TaskId = ("dispatch-" + (Get-Date -Format "yyyyMMdd-HHmmss")),
    [Parameter(Mandatory=$false)] [string]$AgentId = "main",
    [Parameter(Mandatory=$false)] [int]$TimeoutSec = 120
)
$ErrorActionPreference = "Stop"

$SSH_KEY   = "E:\UserData\Milk\Downloads\CIDC-U-1c2f08d68aa9401eab5122908d990a80_longxialongxia.pem"
$SSH_USER  = "root"
$SSH_HOST  = "100.90.39.63"
$AGENT_ID  = $AgentId
$HUB_ROOT  = $PSScriptRoot
. "$PSScriptRoot\runtime\hub-writeback.ps1"

# Double-base64: avoids ALL quoting issues through SSH boundary
$MsgB64    = [Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes($Message))
$BashScript  = 'MSG=$(echo ' + $MsgB64 + ' | base64 -d)' + "`n"
$BashScript += 'openclaw agent --agent ' + $AGENT_ID + ' --message "$MSG" --json 2>&1'
$ScriptB64 = [Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes($BashScript))
$RemoteCmd = "echo $ScriptB64 | base64 -d | bash"

Write-Host "[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] Sending task [$TaskId] to YunTunXia..." -ForegroundColor Cyan
Write-Host "    Message: $Message" -ForegroundColor Gray

try {
    Invoke-HubWriteback -HubRoot $HUB_ROOT -Payload @{
        action = "start"
        timestamp = (Get-Date -Format "yyyy-MM-dd HH:mm:ss")
        taskId = $TaskId
            agentId = "openclaw-ops"
            agentLabel = "云吞 🦐"
            agentDisplayName = "云吞 🦐（OpenClaw Ops）"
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
    # psi.Arguments works in PS5.1 (unlike ArgumentList which needs .NET5+)
    # Outer double-quotes around RemoteCmd so | is treated as remote pipeline, not local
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
    if ([string]::IsNullOrWhiteSpace($rawOutput)) { throw "Empty response from agent" }

    # Extract JSON block (skip SSH banner lines before first '{')
    $completedAt = (Get-Date -Format "yyyy-MM-dd HH:mm:ss")
    $result = @{
        taskId    = $TaskId; timestamp = $completedAt
        agent     = "openclaw-ops (YunTunXia)"; status = "success-raw"
        response  = $rawOutput; raw = $rawOutput
    }

    $jsonStart = $rawOutput.IndexOf('{')
    if ($jsonStart -ge 0) {
        $depth = 0; $jsonEnd = -1
        for ($i = $jsonStart; $i -lt $rawOutput.Length; $i++) {
            if ($rawOutput[$i] -eq '{') { $depth++ }
            elseif ($rawOutput[$i] -eq '}') { $depth--; if ($depth -eq 0) { $jsonEnd = $i; break } }
        }
        if ($jsonEnd -ge 0) {
            try {
                $parsed    = $rawOutput.Substring($jsonStart, $jsonEnd - $jsonStart + 1) | ConvertFrom-Json
                $replyText = if ($parsed.result -and $parsed.result.payloads) { $parsed.result.payloads[0].text } else { $parsed.payloads[0].text }
                if ($replyText) {
                    $result.status   = "success"
                    $result.response = $parsed
                    $result["reply"] = $replyText
                }
            } catch {}
        }
    }

    $logLine = @{
        timestamp = $completedAt; taskId = $TaskId
        agent = "云吞 🦐（OpenClaw Ops）"; action = "dispatch"
        status = $result.status; message = $Message
        summary = if ($result["reply"]) { $result["reply"].Substring(0, [Math]::Min(200, $result["reply"].Length)) }
                  elseif ($result.response -is [string]) { $result.response.Substring(0, [Math]::Min(200, $result.response.Length)) }
                  else { "JSON response" }
    }

    try {
        Invoke-HubWriteback -HubRoot $HUB_ROOT -Payload @{
            action = "finish"
            timestamp = $completedAt
            taskId = $TaskId
            agentId = "openclaw-ops"
            agentLabel = "云吞 🦐"
            agentDisplayName = "云吞 🦐（OpenClaw Ops）"
            target = "hub"
            channel = "ssh"
            status = $result.status
            message = $Message
            summary = $logLine.summary
        }
    } catch {
        Write-Warning $_.Exception.Message
    }

    Write-Host "[$completedAt] Task [$TaskId] complete" -ForegroundColor Green
    Write-Host ""
    Write-Host "-- YunTunXia Reply -----------------------------------------" -ForegroundColor Yellow
    if ($result["reply"]) { Write-Host $result["reply"] -ForegroundColor White }
    else { Write-Output $rawOutput }
    Write-Host "------------------------------------------------------------" -ForegroundColor Yellow
    return $result

} catch {
    $failedAt = (Get-Date -Format "yyyy-MM-dd HH:mm:ss")

    try {
        Invoke-HubWriteback -HubRoot $HUB_ROOT -Payload @{
            action = "finish"
            timestamp = $failedAt
            taskId = $TaskId
            agentId = "openclaw-ops"
            agentLabel = "云吞 🦐"
            agentDisplayName = "云吞 🦐（OpenClaw Ops）"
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
