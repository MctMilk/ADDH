function Invoke-HubWriteback {
    param(
        [Parameter(Mandatory = $true)]
        [string]$HubRoot,

        [Parameter(Mandatory = $true)]
        [hashtable]$Payload
    )

    $helperPath = Join-Path $HubRoot "runtime\update-hub-state.js"
    if (-not (Test-Path $helperPath)) {
        throw "Hub writeback helper not found: $helperPath"
    }

    $Payload["hubRoot"] = $HubRoot
    $json = $Payload | ConvertTo-Json -Depth 10 -Compress
    $b64 = [Convert]::ToBase64String([System.Text.Encoding]::UTF8.GetBytes($json))

    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = "node"
    $psi.Arguments = "`"$helperPath`" --payload-b64 $b64"
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError = $true
    $psi.UseShellExecute = $false
    $psi.CreateNoWindow = $true
    $psi.StandardOutputEncoding = [System.Text.Encoding]::UTF8
    $psi.StandardErrorEncoding = [System.Text.Encoding]::UTF8

    $proc = [System.Diagnostics.Process]::Start($psi)
    $stdout = $proc.StandardOutput.ReadToEnd()
    $stderr = $proc.StandardError.ReadToEnd()
    $proc.WaitForExit()

    if ($proc.ExitCode -ne 0) {
        $detail = ($stderr.Trim(), $stdout.Trim() | Where-Object { $_ }) -join " "
        throw "Hub writeback failed: $detail"
    }
}
