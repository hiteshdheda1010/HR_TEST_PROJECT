
$dbPath = 'C:\Program Files (x86)\essl\eTimeTrackLite\eTimeTrackLite1.mdb'
if (-not (Test-Path $dbPath)) {
    Write-Host "ERROR: File not found at $dbPath"
    exit
}

# Try ACE provider first (newer), then fallback to Jet
$providers = @("Microsoft.ACE.OLEDB.12.0", "Microsoft.ACE.OLEDB.16.0", "Microsoft.Jet.OLEDB.4.0")
$conn = $null

foreach ($provider in $providers) {
    try {
        $connString = "Provider=$provider;Data Source=$dbPath;"
        $conn = New-Object System.Data.OleDb.OleDbConnection($connString)
        $conn.Open()
        Write-Host "Connected successfully using $provider"
        break
    } catch {
        $conn = $null
    }
}

if ($null -eq $conn) {
    Write-Host "ERROR: No suitable OLEDB provider found (Jet or ACE). Please install Microsoft Access Database Engine."
    exit
}

try {
    $cmd = $conn.CreateCommand()
    
    Write-Host "`n--- Searching for ALL Tables in Database ---"
    $tables = $conn.GetSchema("Tables")
    $tables.Rows | Select-Object TABLE_NAME | Format-Table

    Write-Host "`n--- DeviceLogs (General Table) ---"
    try {
        $cmd.CommandText = "SELECT COUNT(*) FROM DeviceLogs"
        $count = $cmd.ExecuteScalar()
        Write-Host "DeviceLogs Total: $count rows"
        if ($count -gt 0) {
            $cmd.CommandText = "SELECT TOP 5 * FROM DeviceLogs ORDER BY LogDate DESC"
            $adapter = New-Object System.Data.OleDb.OleDbDataAdapter($cmd)
            $dt = New-Object System.Data.DataTable
            $adapter.Fill($dt) | Out-Null
            $dt | Format-Table
        }
    } catch { Write-Host "DeviceLogs table not found or error." }

    Write-Host "`n--- Checking for monthly tables again (exact match) ---"
    $monthlyTables = $tables.Rows | Where-Object { $_.TABLE_NAME -like "DeviceLogs_*" } | Select-Object -ExpandProperty TABLE_NAME
    if ($monthlyTables) {
        foreach ($tn in $monthlyTables) {
            $cmd.CommandText = "SELECT COUNT(*) FROM [$tn]"
            $c = $cmd.ExecuteScalar()
            Write-Host "Table $tn : $c rows"
        }
    } else {
        Write-Host "No DeviceLogs_XX_XXXX tables found."
    }

} catch {
    Write-Host "ERROR: $($_.Exception.Message)"
} finally {
    if ($null -ne $conn) { $conn.Close() }
}
