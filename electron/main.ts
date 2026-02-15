import { app, BrowserWindow, ipcMain } from 'electron';
import path from 'path';
import http from 'http';
import { exec } from 'child_process';
import fs from 'fs';

let mainWindow: BrowserWindow;

// Disable GPU cache to prevent access denied errors
app.commandLine.appendSwitch('disable-gpu-cache');
app.commandLine.appendSwitch('disable-gpu');
app.commandLine.appendSwitch('no-sandbox');

// --- IPC Handlers for Machine Sync ---
ipcMain.handle('check-device-connection', async (_event, ip) => {
  return new Promise((resolve) => {
    exec(`ping -n 1 ${ip}`, (error) => {
      resolve(!error);
    });
  });
});

ipcMain.handle('sync-machine-data', async (_event, employeeIds: string[]) => {
  return new Promise((resolve, reject) => {
    // Targeted database path
    const specificDir = 'C:\\Program Files (x86)\\essl\\eTimeTrackLite';
    const specificFile = path.join(specificDir, 'eTimeTrackLite1.mdb');
    const projectDir = 'D:\\Code\\HR_TEST';
    const projectFile = path.join(projectDir, 'eTimeTrackLite1.mdb');
    
    let dbPath = '';
    
    if (fs.existsSync(specificFile)) {
      dbPath = specificFile;
    } else if (fs.existsSync(projectFile)) {
      dbPath = projectFile;
    } else {
      return reject(new Error(`Database file not found. Checked: ${specificFile} and ${projectFile}`));
    }

    console.log(`[Main] Targeting database: ${dbPath}`);

    // Write PowerShell script to a temporary file to avoid command line length issues
    const scriptPath = path.join(app.getPath('temp'), `sync_script_${Date.now()}.ps1`);
    const psScript = `
      $ErrorActionPreference = "Stop"
      $dbPath = "${dbPath.replace(/\\/g, '\\\\')}"
      $empIds = @(${employeeIds ? employeeIds.map(id => `"${id}"`).join(',') : ''})
      
      $result = @{
        logs = @()
        devices = @()
        error = $null
        debug = @()
      }

      try {
          # Try ACE providers first (64-bit compatible), then Jet (32-bit only)
          $providers = @("Microsoft.ACE.OLEDB.12.0", "Microsoft.ACE.OLEDB.16.0", "Microsoft.Jet.OLEDB.4.0")
          $conn = $null
          $lastError = ""
          
          foreach ($provider in $providers) {
              try {
                  $connString = "Provider=$($provider);Data Source=$($dbPath);"
                  $conn = New-Object System.Data.OleDb.OleDbConnection($connString)
                  $conn.Open()
                  $result.debug += "Connected using $($provider)"
                  break
              } catch {
                  $lastError = $_.Exception.Message
                  $result.debug += "Failed $($provider): $($lastError)"
                  $conn = $null
              }
          }

          if ($null -eq $conn) {
              throw "No OLEDB provider found. Checked: $($providers -join ', '). Last error: $($lastError)"
          }

          $tables = $conn.GetSchema("Tables")
          $allTableNames = $tables.Rows | Select-Object -ExpandProperty TABLE_NAME
          
          # Find DeviceLogs tables
          $logTables = $allTableNames | Where-Object { $_ -like "DeviceLogs_*" }
          
          if ($logTables.Count -eq 0) {
              # Fallback to check if there are ANY tables at all
              $result.debug += "No DeviceLogs_* tables found. Available tables: $($allTableNames -join ', ')"
          }

          foreach ($tableName in $logTables) {
              try {
                  $cmd = $conn.CreateCommand()
                  # Fetch all logs from the table - filtering will be done in the UI
                  $sql = "SELECT * FROM [$($tableName)]"
                  
                  $cmd.CommandText = $sql
                  $adapter = New-Object System.Data.OleDb.OleDbDataAdapter($cmd)
                  $dt = New-Object System.Data.DataTable
                  $adapter.Fill($dt) | Out-Null
                  
                  foreach ($row in $dt.Rows) {
                      $obj = [ordered]@{}
                      foreach ($col in $dt.Columns) {
                          $val = $row[$($col.ColumnName)]
                          if ($val -is [DateTime]) { 
                              $val = $val.ToString("yyyy-MM-dd HH:mm:ss") 
                          } elseif ($val -eq [DBNull]::Value) {
                              $val = $null
                          } else {
                              $val = $val.ToString()
                          }
                          $obj[$($col.ColumnName)] = $val
                      }
                      $result.logs += New-Object PSObject -Property $obj
                  }
                  $result.debug += "Successfully read $($dt.Rows.Count) rows from $($tableName)"
              } catch {
                  $result.debug += "Error reading table $($tableName): $($_.Exception.Message)"
              }
          }

          # Devices table
          if ($allTableNames -contains "Devices") {
              try {
                  $cmd = $conn.CreateCommand()
                  $cmd.CommandText = "SELECT * FROM [Devices]"
                  $adapter = New-Object System.Data.OleDb.OleDbDataAdapter($cmd)
                  $dt = New-Object System.Data.DataTable
                  $adapter.Fill($dt) | Out-Null
                  foreach ($row in $dt.Rows) {
                      $obj = [ordered]@{}
                      foreach ($col in $dt.Columns) {
                          $val = $row[$col.ColumnName]
                          if ($val -is [DateTime]) { $val = $val.ToString("yyyy-MM-dd HH:mm:ss") }
                          $obj[$col.ColumnName] = $val
                      }
                      $result.devices += New-Object PSObject -Property $obj
                  }
              } catch {
                  $result.debug += "Error reading Devices table: $($_.Exception.Message)"
              }
          }
      } catch {
          $result.error = $_.Exception.Message
      } finally {
          if ($null -ne $conn) { $conn.Close() }
      }

      $result | ConvertTo-Json -Depth 5
      # Ensure output is flushed
      [Console]::Out.Flush()
    `;

    fs.writeFileSync(scriptPath, psScript, 'utf8');

    exec(`powershell -ExecutionPolicy Bypass -File "${scriptPath}"`, { maxBuffer: 1024 * 1024 * 10 }, (error, stdout, stderr) => {
      // Clean up the temp file
      try { fs.unlinkSync(scriptPath); } catch (e) {}

      if (error) {
        console.error('PowerShell Process Error:', stderr || error.message);
        return reject(new Error(`System Error: ${stderr || error.message}`));
      }
      
      const output = stdout.trim();
      console.log(`[Main] PowerShell Output Length: ${output.length}`);
      
      if (!output) {
        if (stderr) {
          console.error('[Main] PowerShell Stderr:', stderr);
          return reject(new Error(`PowerShell Stderr: ${stderr}`));
        }
        return reject(new Error('No output from database script. This usually means the database engine failed to initialize or the script crashed.'));
      }

      try {
        const data = JSON.parse(output);
        if (data.error) {
          return reject(new Error(`Database Error: ${data.error}`));
        }
        
        const logs = Array.isArray(data.logs) ? data.logs : (data.logs ? [data.logs] : []);
        const devices = Array.isArray(data.devices) ? data.devices : (data.devices ? [data.devices] : []);
        
        console.log(`[Main] Successfully fetched ${logs.length} logs from machine.`);
        resolve({ logs, devices });
      } catch (parseError) {
        console.error('JSON parse error. Raw Output:', output);
        reject(new Error(`Data Format Error: Could not read machine data. Please ensure Microsoft Access Database Engine (64-bit) is installed.`));
      }
    });
  });
});

function createWindow() {
  const isDev = process.env.VITE_DEV_SERVER_URL;
  // In development, the preload script is in electron/preload.ts which is compiled to dist-electron/preload.cjs
  // Let's use a more robust path detection
  const preloadPath = path.join(__dirname, 'preload.cjs');
  
  console.log('[Main] Preload Path:', preloadPath);
  console.log('[Main] Preload exists:', fs.existsSync(preloadPath));

  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    webPreferences: {
      preload: preloadPath,
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false, // Set to false to allow access to local database
    },
  });

  if (isDev) {
    mainWindow.loadURL(isDev);
  } else {
    // Probe common Vite dev ports (5173..5183) when starting in dev mode so Electron
    // doesn't exit if Vite picks a non-default port. Fall back to the built file.
    const checkPort = (port: number) => new Promise<boolean>((resolve) => {
      const req = http.request({ method: 'HEAD', host: 'localhost', port, path: '/', timeout: 1000 }, (res) => {
        resolve(Boolean(res.statusCode && res.statusCode < 400));
      });
      req.on('error', () => resolve(false));
      req.on('timeout', () => { req.destroy(); resolve(false); });
      req.end();
    });

    (async () => {
      for (let port = 5173; port <= 5183; port++) {
        const ok = await checkPort(port);
        if (ok) {
          await mainWindow.loadURL(`http://localhost:${port}/`);
          return;
        }
      }
      // Fallback to production build if no dev server found
      const indexPath = path.join(__dirname, '..', 'dist', 'index.html');
      mainWindow.loadFile(indexPath);
    })();
  }

  // Open DevTools automatically
  mainWindow.webContents.openDevTools();
}

app.on('ready', createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  if (mainWindow === null) {
    createWindow();
  }
});
