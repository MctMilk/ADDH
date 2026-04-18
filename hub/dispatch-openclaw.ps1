<#
.SYNOPSIS
    Hub → 绝味小龙虾 (OpenClaw Research) 任务调度脚本

.DESCRIPTION
    通过 SSH (Tailscale) 向宿主机 OpenClaw Agent 发送任务消息，
    并返回 JSON 格式的 Agent 响应。

.PARAMETER Message
    发给 Agent 的消息内容（自然语言或结构化任务描述）。

.PARAMETER TaskId
    任务 ID，用于审计日志追踪。

.PARAMETER TimeoutSec
    等待 Agent 响应的超时秒数（默认 120）。

.EXAMPLE
    .\dispatch-openclaw.ps1 -Message "研究一下 React Server Components 的最佳实践" -TaskId "task-001"

.EXAMPLE
    .\dispatch-openclaw.ps1 -Message "分析这个 API 设计的优劣：GET /users/{id}/orders" -TaskId "task-002"
#>

param(
    [Parameter(Mandatory=$true)]
    [string]$Message,

    [Parameter(Mandatory=$false)]
    [string]$TaskId = ("dispatch-" + (Get-Date -Format "yyyyMMdd-HHmmss")),

    [Parameter(Mandatory=$false)]
    [int]$TimeoutSec = 120
)

$ErrorActionPreference = "Stop"

# ── 配置 ──────────────────────────────────────────────────────────────
$SSH_KEY    = "E:\UserData\Milk\Downloads\ForCopilot.pem"
$SSH_USER   = "ubuntu"
$SSH_HOST   = "100.67.156.27"          # Tailscale IP of vm-0-7-ubuntu
$AGENT_ID   = "main"
$HUB_ROOT   = $PSScriptRoot
. "$PSScriptRoot\runtime\hub-writeback.ps1"

# ── 将消息和完整 bash 脚本双重 base64 编码 ───────────────────────────
# 方案：把"整个 bash 脚本"编码为 base64，远端用 echo B64 | base64 -d | bash 执行
# SSH 命令行只含纯 base64（无特殊字符），彻底绕过所有 shell 引号问题
$MsgB64    = [Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes($Message))
# 用 PS 单引号字符串拼接脚本，避免 PS 展开 bash 变量语法
$BashScript  = 'MSG=$(echo ' + $MsgB64 + ' | base64 -d)' + "`n"
$BashScript += 'openclaw agent --agent ' + $AGENT_ID + ' --message "$MSG" --json 2>&1'
$ScriptB64 = [Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes($BashScript))
$RemoteCmd = "echo $ScriptB64 | base64 -d | sudo -i bash"

Write-Host "[$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')] 🦞 发送任务 [$TaskId] 到绝味..." -ForegroundColor Cyan
Write-Host "    消息: $Message" -ForegroundColor Gray

try {
    Invoke-HubWriteback -HubRoot $HUB_ROOT -Payload @{
        action = "start"
        timestamp = (Get-Date -Format "yyyy-MM-dd HH:mm:ss")
        taskId = $TaskId
        agentId = "openclaw-research"
        agentLabel = "绝味 🦞"
        agentDisplayName = "绝味 🦞（OpenClaw Research）"
        target = "hub"
        channel = "ssh"
        status = "running"
        message = $Message
    }
} catch {
    Write-Warning $_.Exception.Message
}

try {
    # ArgumentList 逐项传参 + 脚本 b64 管道，双重保证无引号污染
    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = "ssh"
    $psi.ArgumentList.Add("-i");              $psi.ArgumentList.Add($SSH_KEY)
    $psi.ArgumentList.Add("-o");              $psi.ArgumentList.Add("StrictHostKeyChecking=no")
    $psi.ArgumentList.Add("-o");              $psi.ArgumentList.Add("ConnectTimeout=10")
    $psi.ArgumentList.Add("${SSH_USER}@${SSH_HOST}")
    $psi.ArgumentList.Add($RemoteCmd)
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError  = $true
    $psi.UseShellExecute        = $false
    $psi.CreateNoWindow         = $true
    $psi.StandardOutputEncoding = [System.Text.Encoding]::UTF8
    $psi.StandardErrorEncoding  = [System.Text.Encoding]::UTF8

    $proc = [System.Diagnostics.Process]::Start($psi)
    $stdout = $proc.StandardOutput.ReadToEnd()
    $stderr = $proc.StandardError.ReadToEnd()
    $finished = $proc.WaitForExit($TimeoutSec * 1000)

    if (-not $finished) {
        $proc.Kill()
        throw "Agent 响应超时（${TimeoutSec}s）"
    }

    $rawOutput = $stdout.Trim()
    if ([string]::IsNullOrWhiteSpace($rawOutput) -and -not [string]::IsNullOrWhiteSpace($stderr)) {
        $rawOutput = $stderr.Trim()
    }

    if ([string]::IsNullOrWhiteSpace($rawOutput)) {
        throw "Agent 返回空响应"
    }

    # ── 尝试解析 JSON ─────────────────────────────────────────────────
    $completedAt = (Get-Date -Format "yyyy-MM-dd HH:mm:ss")
    $jsonStr = $rawOutput -replace '(?s)^.*?```json\s*', '' -replace '\s*```.*$', ''
    if ($jsonStr -match '^\s*\{') {
        try {
            $parsed = $jsonStr | ConvertFrom-Json
            $summaryText = ""
            if ($parsed.result -and $parsed.result.payloads) {
                $summaryText = (($parsed.result.payloads | ForEach-Object { $_.text }) -join " ").Trim()
            } elseif ($parsed.payloads) {
                $summaryText = (($parsed.payloads | ForEach-Object { $_.text }) -join " ").Trim()
            } elseif ($parsed.summary) {
                $summaryText = [string]$parsed.summary
            }
            $result = @{
                taskId    = $TaskId
                timestamp = $completedAt
                agent     = "openclaw-research"
                status    = "success"
                response  = $parsed
                raw       = $rawOutput
                summary   = $summaryText
            }
        } catch {
            # JSON 解析失败，保留原始文本
            $result = @{
                taskId    = $TaskId
                timestamp = $completedAt
                agent     = "openclaw-research"
                status    = "success-raw"
                response  = $rawOutput
                raw       = $rawOutput
            }
        }
    } else {
        $result = @{
            taskId    = $TaskId
            timestamp = $completedAt
            agent     = "openclaw-research"
            status    = "success-raw"
            response  = $rawOutput
            raw       = $rawOutput
        }
    }

    $logEntry = @{
        timestamp = $completedAt
        taskId    = $TaskId
        agent     = "绝味 🦞（OpenClaw Research）"
        action    = "dispatch"
        status    = $result.status
        message   = $Message
        summary   = if ($result.summary) { $result.summary.Substring(0, [Math]::Min(200, $result.summary.Length)) } elseif ($result.response -is [string]) { $result.response.Substring(0, [Math]::Min(200, $result.response.Length)) } else { "JSON response" }
    }

    try {
        Invoke-HubWriteback -HubRoot $HUB_ROOT -Payload @{
            action = "finish"
            timestamp = $completedAt
            taskId = $TaskId
            agentId = "openclaw-research"
            agentLabel = "绝味 🦞"
            agentDisplayName = "绝味 🦞（OpenClaw Research）"
            target = "hub"
            channel = "ssh"
            status = $result.status
            message = $Message
            summary = $logEntry.summary
        }
    } catch {
        Write-Warning $_.Exception.Message
    }

    Write-Host "[$completedAt] ✅ 任务 [$TaskId] 完成" -ForegroundColor Green
    Write-Host ""
    Write-Host "── Agent 响应 ──────────────────────────────────────────" -ForegroundColor Yellow
    Write-Output $rawOutput
    Write-Host "────────────────────────────────────────────────────────" -ForegroundColor Yellow

    return $result

} catch {
    $failedAt = (Get-Date -Format "yyyy-MM-dd HH:mm:ss")

    Write-Host "[$failedAt] ❌ 任务 [$TaskId] 失败: $($_.Exception.Message)" -ForegroundColor Red

    try {
        Invoke-HubWriteback -HubRoot $HUB_ROOT -Payload @{
            action = "finish"
            timestamp = $failedAt
            taskId = $TaskId
            agentId = "openclaw-research"
            agentLabel = "绝味 🦞"
            agentDisplayName = "绝味 🦞（OpenClaw Research）"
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

    throw
}
