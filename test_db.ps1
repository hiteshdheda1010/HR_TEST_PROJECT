
$dbPath = "C:\Program Files (x86)\essl\eTimeTrackLite\eTimeTrackLite1.mdb"
Write-Host "Checking file: $dbPath"
if (Test-Path $dbPath) {
    Write-Host "File exists."
    try {
        $file = [System.IO.File]::Open($dbPath, 'Open', 'Read', 'ReadWrite')
        Write-Host "File is readable and not locked exclusively."
        $file.Close()
    } catch {
        Write-Host "File is LOCKED or access denied: $($_.Exception.Message)"
    }
} else {
    Write-Host "File NOT found."
}
