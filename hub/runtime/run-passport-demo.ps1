param(
    [string]$TaskId = ("passport-demo-" + (Get-Date -Format "yyyyMMdd-HHmmss")),
    [string]$DashboardBaseUrl = "http://127.0.0.1:4173"
)

$ErrorActionPreference = "Stop"

$HubRoot = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$RepoRoot = (Resolve-Path (Join-Path $HubRoot "..")).Path

. "$PSScriptRoot\hub-writeback.ps1"

$passportEntries = New-Object System.Collections.Generic.List[string]

function Normalize-PassportLine {
    param([string]$Text)

    if ([string]::IsNullOrWhiteSpace($Text)) {
        throw "Agent returned empty text"
    }

    $clean = $Text -replace "`r", ""
    $clean = $clean -replace "(?s)^```[a-zA-Z0-9_-]*\s*", ""
    $clean = $clean -replace "(?s)\s*```$", ""

    $line = $clean.Split("`n") |
        ForEach-Object { $_.Trim() } |
        Where-Object { $_ } |
        Select-Object -First 1

    if (-not $line) {
        throw "Agent returned no usable line"
    }

    $line = $line -replace '^[>\-\*\d\.\)\s]+', ""
    $line = $line.Trim("`"", "'", " ")

    if ($line.Length -gt 60) {
        $match = [regex]::Match($line, '^.{1,60}?[。！？!?\.]')
        if ($match.Success) {
            $line = $match.Value.Trim()
        } else {
            $line = $line.Substring(0, 60).Trim()
        }
    }

    return $line
}

function Add-PassportEntry {
    param(
        [string]$AgentLabel,
        [string]$Text,
        [string]$ExpectedText = ""
    )

    $line = if ($ExpectedText -and $Text -match [regex]::Escape($ExpectedText)) {
        $ExpectedText
    } else {
        Normalize-PassportLine -Text $Text
    }
    $passportEntries.Add("[$AgentLabel] $line") | Out-Null
    return $line
}

function Get-PassportText {
    $body = $passportEntries -join "`n"
    return @(
        "通关文牒：四 Agent 协作演示"
        "任务ID：$TaskId"
        ""
        $body
    ) -join "`n"
}

function Send-VscMailbox {
    param(
        [string]$Subject,
        [string]$Body
    )

    $payload = @{
        from = "CoC 🤖（CoC）"
        to = "vsc"
        priority = "P1"
        subject = $Subject
        body = $Body
        kind = "note"
        source = "passport-demo"
    } | ConvertTo-Json -Depth 6

    Invoke-RestMethod -UseBasicParsing -Method Post -Uri "$DashboardBaseUrl/api/mailbox/messages" -ContentType "application/json; charset=utf-8" -Body $payload | Out-Null
}

function Invoke-ClaudeSentence {
    param([string]$Prompt)

    [Console]::InputEncoding = [System.Text.Encoding]::UTF8
    [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
    $OutputEncoding = [System.Text.Encoding]::UTF8

    $stdout = $Prompt | & claude -p --disable-slash-commands --add-dir $RepoRoot 2>&1 | Out-String
    if ($LASTEXITCODE -ne 0) {
        throw "Claude Code failed: $stdout"
    }

    return $stdout
}

function Write-AgentStart {
    param(
        [string]$AgentId,
        [string]$AgentLabel,
        [string]$AgentDisplayName,
        [string]$Message
    )

    Invoke-HubWriteback -HubRoot $HubRoot -Payload @{
        action = "start"
        timestamp = (Get-Date -Format "yyyy-MM-dd HH:mm:ss")
        taskId = $TaskId
        agentId = $AgentId
        agentLabel = $AgentLabel
        agentDisplayName = $AgentDisplayName
        target = "hub"
        channel = "demo"
        status = "running"
        message = $Message
        title = "四 Agent 通关文牒协作"
    }
}

function Write-AgentFinish {
    param(
        [string]$AgentId,
        [string]$AgentLabel,
        [string]$AgentDisplayName,
        [string]$Message,
        [string]$Summary
    )

    Invoke-HubWriteback -HubRoot $HubRoot -Payload @{
        action = "finish"
        timestamp = (Get-Date -Format "yyyy-MM-dd HH:mm:ss")
        taskId = $TaskId
        agentId = $AgentId
        agentLabel = $AgentLabel
        agentDisplayName = $AgentDisplayName
        target = "hub"
        channel = "demo"
        status = "success"
        message = $Message
        summary = $Summary
        title = "四 Agent 通关文牒协作"
    }
}

function Invoke-CloudStep {
    param(
        [string]$ScriptPath,
        [string]$RolePrompt,
        [hashtable]$ExtraArgs = @{}
    )

    $params = @{
        TaskId = $TaskId
        TimeoutSec = 120
        Message = $RolePrompt
    }
    foreach ($key in $ExtraArgs.Keys) {
        $params[$key] = $ExtraArgs[$key]
    }

    $result = & $ScriptPath @params
    if ($result.reply) {
        return [string]$result.reply
    }
    if ($result.summary) {
        return [string]$result.summary
    }
    if ($result.response -is [string]) {
        return [string]$result.response
    }
    if ($result.raw) {
        return [string]$result.raw
    }
    throw "No usable response from $ScriptPath"
}

try {
    $cocMessage = "发起通关文牒协作并负责总收口。"
    Write-AgentStart -AgentId "copilot-cli" -AgentLabel "CoC 🤖" -AgentDisplayName "CoC 🤖（Copilot CLI）" -Message "启动四 Agent 通关文牒协作"
    $cocLine = Add-PassportEntry -AgentLabel "CoC" -Text $cocMessage
    Write-AgentFinish -AgentId "copilot-cli" -AgentLabel "CoC 🤖" -AgentDisplayName "CoC 🤖（Copilot CLI）" -Message "启动四 Agent 通关文牒协作" -Summary $cocLine

    $claudePrompt = "请只输出这句话：我负责本地实现。"
    Write-AgentStart -AgentId "claude-code" -AgentLabel "ClC 🐘" -AgentDisplayName "ClC 🐘（Claude Code）" -Message "补写通关文牒中的本地实现一句"
    $clcRaw = Invoke-ClaudeSentence -Prompt $claudePrompt
    $clcLine = Add-PassportEntry -AgentLabel "ClC" -Text $clcRaw -ExpectedText "我负责本地实现。"
    Write-AgentFinish -AgentId "claude-code" -AgentLabel "ClC 🐘" -AgentDisplayName "ClC 🐘（Claude Code）" -Message "补写通关文牒中的本地实现一句" -Summary $clcLine

    $jueweiLine = Add-PassportEntry -AgentLabel "绝味" -Text (Invoke-CloudStep -ScriptPath (Join-Path $HubRoot "dispatch-openclaw.ps1") -RolePrompt "请只输出这句话：我负责研究补充。") -ExpectedText "我负责研究补充。"

    $yuntunLine = Add-PassportEntry -AgentLabel "云吞" -Text (Invoke-CloudStep -ScriptPath (Join-Path $HubRoot "dispatch-yuntunxia.ps1") -RolePrompt "请只输出这句话：我负责执行落地。") -ExpectedText "我负责执行落地。"

    $heimaLine = Add-PassportEntry -AgentLabel "黑马" -Text (Invoke-CloudStep -ScriptPath (Join-Path $HubRoot "dispatch-hermes.ps1") -RolePrompt "请只输出这句话：我负责编排交付。") -ExpectedText "我负责编排交付。"

    $passport = Get-PassportText
    Write-AgentStart -AgentId "vscode" -AgentLabel "vsc 💻" -AgentDisplayName "vsc 💻（VS Code）" -Message "接收已完成的通关文牒"
    Send-VscMailbox -Subject $TaskId -Body $passport
    Write-AgentFinish -AgentId "vscode" -AgentLabel "vsc 💻" -AgentDisplayName "vsc 💻（VS Code）" -Message "接收已完成的通关文牒" -Summary "通关文牒已送达 vsc"
} catch {
    $failedAt = (Get-Date -Format "yyyy-MM-dd HH:mm:ss")
    Invoke-HubWriteback -HubRoot $HubRoot -Payload @{
        action = "finish"
        timestamp = $failedAt
        taskId = $TaskId
        agentId = "copilot-cli"
        agentLabel = "CoC 🤖"
        agentDisplayName = "CoC 🤖（Copilot CLI）"
        target = "hub"
        channel = "demo"
        status = "error"
        message = "四 Agent 通关文牒协作失败"
        summary = $_.Exception.Message
        error = $_.Exception.Message
        title = "四 Agent 通关文牒协作"
    }
    throw
}
