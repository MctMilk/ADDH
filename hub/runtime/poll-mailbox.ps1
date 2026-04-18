param(
  [Parameter(Mandatory = $true)]
  [string]$AgentId,

  [string]$MailboxUrl = $(if ($env:HQ_MAILBOX_URL) { $env:HQ_MAILBOX_URL } else { $env:HQ_CONTROL_BASE_URL }),

  [ValidateSet("startup", "poll", "watch")]
  [string]$Mode = "startup",

  [string]$CursorPath = "",

  [int]$IntervalSeconds = 300,

  [switch]$AutoAcknowledge
)

$LocalMailboxUrl = "http://127.0.0.1:4173"

if (-not $MailboxUrl) {
  $MailboxUrl = $LocalMailboxUrl
}

function Get-CursorValue {
  param([string]$Path)

  if (-not $Path -or -not (Test-Path -LiteralPath $Path)) {
    return 0
  }

  $raw = Get-Content -LiteralPath $Path -Raw -ErrorAction Stop
  $value = 0
  [void][int]::TryParse($raw.Trim(), [ref]$value)
  return $value
}

function Save-CursorValue {
  param(
    [string]$Path,
    [int]$Cursor
  )

  if (-not $Path) {
    return
  }

  $directory = Split-Path -Parent $Path
  if ($directory -and -not (Test-Path -LiteralPath $directory)) {
    New-Item -ItemType Directory -Path $directory -Force | Out-Null
  }

  Set-Content -LiteralPath $Path -Value ([string]$Cursor) -Encoding utf8
}

function Invoke-MailboxPoll {
  param(
    [string]$BaseUrl,
    [string]$TargetAgentId,
    [int]$Cursor
  )

  $uri = "$BaseUrl/api/mailbox/poll?agent=$([uri]::EscapeDataString($TargetAgentId))"
  if ($Cursor -gt 0) {
    $uri += "&cursor=$Cursor"
  }

  return Invoke-RestMethod -UseBasicParsing -Method Get -Uri $uri
}

function Invoke-MailboxAck {
  param(
    [string]$BaseUrl,
    [string]$TargetAgentId,
    [string[]]$MessageIds
  )

  if (-not $MessageIds -or -not $MessageIds.Count) {
    return $null
  }

  $uri = "$BaseUrl/api/mailbox/ack"
  $payload = @{
    agentId = $TargetAgentId
    messageIds = $MessageIds
  } | ConvertTo-Json -Depth 5

  return Invoke-RestMethod -UseBasicParsing -Method Post -Uri $uri -ContentType "application/json; charset=utf-8" -Body $payload
}

function Run-PollCycle {
  param(
    [string]$BaseUrl,
    [string]$TargetAgentId,
    [string]$CursorFile,
    [switch]$UseCursor
  )

  $cursor = if ($UseCursor) { Get-CursorValue -Path $CursorFile } else { 0 }
  $effectiveBaseUrl = $BaseUrl
  try {
    $result = Invoke-MailboxPoll -BaseUrl $BaseUrl -TargetAgentId $TargetAgentId -Cursor $cursor
  } catch {
    if ($BaseUrl -ne $LocalMailboxUrl) {
      Write-Warning "Mailbox $BaseUrl 不可达，自动回退到本地控制面 $LocalMailboxUrl"
      $effectiveBaseUrl = $LocalMailboxUrl
      $result = Invoke-MailboxPoll -BaseUrl $LocalMailboxUrl -TargetAgentId $TargetAgentId -Cursor $cursor
    } else {
      throw
    }
  }

  if ($CursorFile -and $null -ne $result.nextCursor) {
    Save-CursorValue -Path $CursorFile -Cursor ([int]$result.nextCursor)
  }

  if ($AutoAcknowledge -and $result.items) {
    $messageIds = @($result.items | ForEach-Object { $_.messageId } | Where-Object { $_ })
    if ($messageIds.Count -gt 0) {
      $ackResult = Invoke-MailboxAck -BaseUrl $effectiveBaseUrl -TargetAgentId $TargetAgentId -MessageIds $messageIds
      if ($ackResult) {
        $result | Add-Member -NotePropertyName acknowledged -NotePropertyValue $ackResult -Force
      }
    }
  }

  $result | ConvertTo-Json -Depth 8
}

if ($Mode -eq "watch") {
  while ($true) {
    Run-PollCycle -BaseUrl $MailboxUrl -TargetAgentId $AgentId -CursorFile $CursorPath -UseCursor
    Start-Sleep -Seconds $IntervalSeconds
  }
}

if ($Mode -eq "poll") {
  Run-PollCycle -BaseUrl $MailboxUrl -TargetAgentId $AgentId -CursorFile $CursorPath -UseCursor
  exit 0
}

Run-PollCycle -BaseUrl $MailboxUrl -TargetAgentId $AgentId -CursorFile $CursorPath
