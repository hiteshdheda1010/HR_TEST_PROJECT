import { contextBridge, ipcRenderer } from 'electron';

console.log('[Preload] Script starting...');

try {
  contextBridge.exposeInMainWorld('electronAPI', {
    checkDeviceConnection: (ip: string) => ipcRenderer.invoke('check-device-connection', ip),
    syncMachineData: (employeeIds: string[]) => ipcRenderer.invoke('sync-machine-data', employeeIds),
  });

  contextBridge.exposeInMainWorld('electron', {
    ipcRenderer,
  });
  console.log('[Preload] API exposed successfully');
} catch (err) {
  console.error('[Preload] Error exposing API:', err);
}
