import { useRef, useState, useEffect, Fragment } from 'react';
import { createPortal } from 'react-dom';
import type { AttendanceRecord, Employee } from '../types';
import { getTodayDate, calculateStatus } from '../utils/attendance';
import { exportAttendanceToCSV, parseAttendanceFromXLSX, parseAttendanceFromCSV, exportAttendanceSampleCSV } from '../utils/excel';
import { DateRangePicker } from './DateRangePicker';

const getStatusBadgeClass = (remarks: any): string => {
  const s = String(remarks || '');
  if (s.includes('LV')) return 'status-leave';
  if (s.includes('PH')) return 'status-holiday';
  if (s.includes('S')) return 'status-sunday';
  if (s.includes('Late')) return 'status-late';
  if (s.includes('Half Day')) return 'status-halfday';
  if (s.includes('Absent')) return 'status-absent';
  return 'status-present';
};

const formatDisplayDate = (iso?: any) => {
  if (!iso || typeof iso !== 'string') return String(iso || '');
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return iso; // fallback to original string
};

interface AttendanceProps {
  employees: Employee[];
  attendance: AttendanceRecord[];
  onAddAttendance: (record: AttendanceRecord) => void;
  onUpdateAttendance?: (record: AttendanceRecord) => void;
  onDeleteAttendance?: (employee_id: string, date: string) => void;
  onSyncMachine?: () => void;
  isSyncing?: boolean;
  deviceConfig?: { ip: string };
}

export function Attendance({ 
  employees, 
  attendance, 
  onAddAttendance, 
  onUpdateAttendance, 
  onDeleteAttendance,
  onSyncMachine,
  isSyncing,
}: AttendanceProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  
  // Date range selection
  const [rangeStartDate, setRangeStartDate] = useState(getTodayDate());
  const [rangeEndDate, setRangeEndDate] = useState(getTodayDate());

  // Search state for records
  const [recordsSearch, setRecordsSearch] = useState('');

  // Filter records for the selected date range
  const recordsForView = (attendance || []).filter((r) => r && r.date >= rangeStartDate && r.date <= rangeEndDate);

  const filteredRecords = (recordsForView || []).filter((r) => {
    try {
      if (!r) return false;
      const q = (recordsSearch || '').trim().toLowerCase();
      if (!q) return true;
      
      // Defensive employee lookup
      const emp = (employees || []).find(e => e && e.id === r.employee_id);
      
      // Values for search
      const id = String(r.employee_id || '').toLowerCase();
      const name = String(emp?.name || '').toLowerCase();
      const dept = String(emp?.department || '').toLowerCase();
      const desig = String(emp?.designation || '').toLowerCase();
      const rawDate = String(r.date || '').toLowerCase();
      const displayDate = String(formatDisplayDate(r.date) || '').toLowerCase();
      
      const inTimesStr = (Array.isArray(r.inTimes) ? r.inTimes : []).filter(Boolean).join(' ').toLowerCase();
      const outTimesStr = (Array.isArray(r.outTimes) ? r.outTimes : []).filter(Boolean).join(' ').toLowerCase();
      
      const duration = (String(r.duration || '0') + ' hrs').toLowerCase();
      const status = String(r.remarks || '').toLowerCase();

      return (
        id.includes(q) ||
        name.includes(q) || 
        dept.includes(q) ||
        desig.includes(q) ||
        rawDate.includes(q) ||
        displayDate.includes(q) ||
        inTimesStr.includes(q) ||
        outTimesStr.includes(q) ||
        duration.includes(q) ||
        status.includes(q)
      );
    } catch (err) {
      console.error("Filter error:", err);
      return false;
    }
  });

  // Pagination
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 10;

  // Reset to first page when filters change
  useEffect(() => {
    setPage(1);
  }, [recordsSearch, rangeStartDate, rangeEndDate, attendance]);

  const totalPages = Math.max(1, Math.ceil((filteredRecords || []).length / PAGE_SIZE));
  const paginatedRecords = (filteredRecords || []).slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  // Edit modal state
  const [editingRecord, setEditingRecord] = useState<AttendanceRecord | null>(null);
  const [editInTimes, setEditInTimes] = useState<string[]>(['', '', '']);
  const [editOutTimes, setEditOutTimes] = useState<string[]>(['', '', '']);
  const [editPhotoPreview, setEditPhotoPreview] = useState<string | null>(null);
  const [imageError, setImageError] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isLeaveForce, setIsLeaveForce] = useState(false);
  const [isPHForce, setIsPHForce] = useState(false);
  const [editManualRemarks, setEditManualRemarks] = useState('');

  // Machine Import Modal State
  const [isMachineModalOpen, setIsMachineModalOpen] = useState(false);
  const [isSyncingData, setIsSyncingData] = useState(false);
  const [machineLogs, setMachineLogs] = useState<AttendanceRecord[]>([]);

  const uploadVisibleFor = (status: string) => {
    return /^(Late|Half Day|Absent)$/i.test(status);
  };

  const onEditFileChange = (file?: File) => {
    if (!file) {
      setEditPhotoPreview(null);
      setImageError(false);
      return;
    }
    
    // Check file size (limit to 5MB)
    if (file.size > 5 * 1024 * 1024) {
      alert('File is too large. Please select an image smaller than 5MB.');
      return;
    }

    setImageError(false);

    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      if (result.length < 100) {
        console.error('[Attendance] Data URL too short, likely invalid');
        setImageError(true);
        return;
      }
      setEditPhotoPreview(result);
    };
    reader.onerror = () => {
      console.error('[Attendance] FileReader error');
      setImageError(true);
    };
    reader.readAsDataURL(file);
  };

  // Enable/disable modal mode (blur background and disable interactions)
  const enableModalMode = () => {
    document.body.classList.add('modal-open');
    document.body.style.overflow = 'hidden';
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  };

  const disableModalMode = () => {
    document.body.classList.remove('modal-open');
    document.body.style.overflow = '';
  };

  const getPairDuration = (inTime: string, outTime: string): string => {
    if (!inTime || !outTime) return '0.00';
    try {
      const start = new Date(`2000-01-01T${inTime}`);
      const end = new Date(`2000-01-01T${outTime}`);
      const diffMs = end.getTime() - start.getTime();
      const hours = Math.max(0, diffMs / (1000 * 60 * 60));
      return hours.toFixed(2);
    } catch (e) {
      return '0.00';
    }
  };

  const getTotalEditDuration = (): string => {
    let total = 0;
    for (let i = 0; i < 3; i++) {
      total += parseFloat(getPairDuration(editInTimes[i], editOutTimes[i]));
    }
    return total.toFixed(2);
  };

  const getGapDuration = (outTime: string, nextInTime: string): string => {
    if (!outTime || !nextInTime) return '0.00';
    try {
      const end = new Date(`2000-01-01T${outTime}`);
      const nextStart = new Date(`2000-01-01T${nextInTime}`);
      const diffMs = nextStart.getTime() - end.getTime();
      const hours = Math.max(0, diffMs / (1000 * 60 * 60));
      return hours.toFixed(2);
    } catch (e) {
      return '0.00';
    }
  };

  useEffect(() => {
    return () => {
      disableModalMode();
    };
  }, []);

  const openFilePicker = () => {
    fileInputRef.current?.click();
  };

  const openEdit = (record: AttendanceRecord) => {
    setEditingRecord(record);
    setEditInTimes([...(record.inTimes || []), '', ''].slice(0,3));
    setEditOutTimes([...(record.outTimes || []), '', ''].slice(0,3));
    setEditPhotoPreview((record as any).photo || null);
    setIsLeaveForce(record.remarks === 'LV');
    setIsPHForce(record.remarks === 'PH');
    setEditManualRemarks(record.manualRemarks || '');
    setImageError(false);
    enableModalMode();
  };

  const closeEdit = () => {
    setEditingRecord(null);
    setEditInTimes(['', '', '']);
    setEditOutTimes(['', '', '']);
    setEditPhotoPreview(null);
    setIsLeaveForce(false);
    setIsPHForce(false);
    setEditManualRemarks('');
    setImageError(false);
    disableModalMode();
  };

  const saveEdit = () => {
    if (!editingRecord) return;
    const inTimes = editInTimes.map(t => (t || '').trim()).filter(Boolean);
    const outTimes = editOutTimes.map(t => (t || '').trim()).filter(Boolean);
    
    let calc;
          if (isLeaveForce) {
            calc = { status: "Leave", remarks: "LV", duration: "0" };
          } else if (isPHForce) {
            calc = { status: "Public Holiday", remarks: "PH", duration: "0" };
          } else {
            calc = calculateStatus(inTimes, outTimes, editingRecord.date);
          }

    const updated: AttendanceRecord = {
      ...editingRecord,
      inTimes: isLeaveForce || isPHForce ? [] : inTimes,
      outTimes: isLeaveForce || isPHForce ? [] : outTimes,
      remarks: calc.remarks,
      manualRemarks: editManualRemarks.trim(),
      duration: calc.duration,
      isEdited: true,
    };
    // attach photo only if present
    if (editPhotoPreview) (updated as any).photo = editPhotoPreview;
    if (typeof onUpdateAttendance === 'function') onUpdateAttendance(updated);
    closeEdit();
  };

  const deleteRecord = () => {
    if (!editingRecord) return;
    if (!confirm('Are you sure you want to delete this attendance record?')) return;
    if (typeof onDeleteAttendance === 'function') onDeleteAttendance(editingRecord.employee_id, editingRecord.date);
    closeEdit();
  };

  const handleFileSelected = async (file?: File) => {
    if (!file) return;
    try {
      const isCSV = file.name.toLowerCase().endsWith('.csv');
      const parser = isCSV ? parseAttendanceFromCSV : parseAttendanceFromXLSX;
      const { records, errors } = await parser(file as File);
      if (errors.length > 0) alert(`Import warnings:\n${errors.join('\n')}`);

      const activeIds = new Set(employees.filter(e => e.active !== false).map(e => e.id));

      const accepted = records.filter(r => activeIds.has(r.employee_id));
      const skippedInactive = records.length - accepted.length;

      // Check for duplicates
      const existingKeys = new Set(attendance.map(r => `${r.employee_id}-${r.date}`));
      const toAdd = accepted.filter(r => !existingKeys.has(`${r.employee_id}-${r.date}`));
      const skippedDuplicates = accepted.length - toAdd.length;

      // Add each record that is not a duplicate
      toAdd.forEach(r => onAddAttendance(r));

      // Summarize counts by date
      const countsByDate: Record<string, number> = {};
      toAdd.forEach(r => { countsByDate[r.date] = (countsByDate[r.date] || 0) + 1; });
      const dateKeys = Object.keys(countsByDate);

      let msg = `Imported ${toAdd.length} records`;
      if (dateKeys.length === 1) {
        msg += ` for ${dateKeys[0]}`;
      } else if (dateKeys.length > 1) {
        msg += ` for dates: ${dateKeys.map(d => `${d}(${countsByDate[d]})`).join(', ')}`;
      }

      if (skippedInactive > 0) msg += `, skipped ${skippedInactive} inactive/missing employees`;
      if (skippedDuplicates > 0) msg += `, skipped ${skippedDuplicates} records that already exist`;

      alert(msg);
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : String(err);
      console.error('[Attendance] Import error:', err);
      alert(`Failed to parse attendance file:\n${errorMsg}`);
    }
  };

  const handleExport = () => {
    const filename = `attendance-${rangeStartDate}_to_${rangeEndDate}.csv`;
    exportAttendanceToCSV(filteredRecords, employees, filename);
  };

  const handleDownloadSample = () => {
    exportAttendanceSampleCSV(`attendance-sample.csv`);
  }; 

  const fetchMachineData = async () => {
    const isElectron = /electron/i.test(navigator.userAgent);
    if (!isElectron || typeof (window as any).electronAPI?.syncMachineData !== 'function') {
      const errorMsg = !isElectron 
        ? 'Ye feature sirf Desktop App me chalega. Browser me nahi.'
        : 'Machine API not found. Please restart the app.';
      alert(errorMsg);
      return;
    }

    setIsSyncingData(true);
    setMachineLogs([]);
    try {
      // Fetch all logs without filtering by ID in SQL to be safer
      const data = await (window as any).electronAPI.syncMachineData([]);
      
      if (!data || !data.logs || data.logs.length === 0) {
        let debugInfo = '';
        if (data && data.debug) {
          debugInfo = `\n\nDebug Info:\n${data.debug.join('\n')}`;
        }
        alert('No logs found in eTimeTrackLite.' + debugInfo);
        return;
      }

      console.log(`[Attendance] Raw logs received: ${data.logs.length}`);

      // Group logs by Employee and Date
      const logsByEmpDate: Record<string, { employee_id: string; employee_name: string; date: string; times: string[] }> = {};
      let skippedCount = 0;

      data.logs.forEach((log: any) => {
        let rawUserId = String(log.UserId || log.EmployeeId || '').trim();
        if (!rawUserId) return;

        // Try to find employee by exact ID or normalized ID
        const normalizedUserId = rawUserId.replace(/^0+/, '');
        
        const emp = employees.find(e => 
          String(e.id).trim() === rawUserId || 
          String(e.id).trim().replace(/^0+/, '') === normalizedUserId
        );

        if (!emp) {
          skippedCount++;
          return;
        }

        const logDateFull = String(log.AttendanceDate || log.LogDate || '').trim();
        if (!logDateFull) return;

        let datePart = '';
        let timePart = '';

        // Parsing "DD-MM-YYYY HH:mm:ss AM/PM" or "YYYY-MM-DD HH:mm:ss"
        const parts = logDateFull.split(' ');
        let rawDate = parts[0];
        let rawTime = parts[1] || '';
        let ampm = parts[2] || '';

        if (rawDate.includes('-') || rawDate.includes('/')) {
          const sep = rawDate.includes('-') ? '-' : '/';
          const segments = rawDate.split(sep);
          if (segments[0].length === 4) {
            datePart = `${segments[0]}-${segments[1]}-${segments[2]}`;
          } else {
            datePart = `${segments[2]}-${segments[1]}-${segments[0]}`;
          }
        }

        if (rawTime) {
          let timeSegments = rawTime.split(':');
          let hours = timeSegments[0];
          let minutes = timeSegments[1] || '00';
          let h = parseInt(hours);
          if (ampm.toUpperCase() === 'PM' && h < 12) h += 12;
          if (ampm.toUpperCase() === 'AM' && h === 12) h = 0;
          timePart = `${String(h).padStart(2, '0')}:${minutes.padStart(2, '0')}`;
        }

        if (datePart && timePart) {
          const key = `${emp.id}_${datePart}`;
          if (!logsByEmpDate[key]) {
            logsByEmpDate[key] = { 
              employee_id: emp.id, 
              employee_name: emp.name,
              date: datePart, 
              times: [] 
            };
          }
          if (!logsByEmpDate[key].times.includes(timePart)) {
            logsByEmpDate[key].times.push(timePart);
          }
        }
      });

      console.log(`[Attendance] Grouped logs: ${Object.keys(logsByEmpDate).length}, Skipped (no matching employee): ${skippedCount}`);

      // Convert grouped logs to AttendanceRecord format for preview
      const previewLogs: AttendanceRecord[] = [];
      Object.values(logsByEmpDate).forEach(group => {
        const sortedTimes = group.times.sort();
        
        // Pairing logic: 1-IN, 2-OUT, 3-IN, 4-OUT...
        const inTimes: string[] = [];
        const outTimes: string[] = [];
        
        for (let i = 0; i < sortedTimes.length; i++) {
          if (i % 2 === 0) {
            inTimes.push(sortedTimes[i]);
          } else {
            outTimes.push(sortedTimes[i]);
          }
        }

        const calc = calculateStatus(inTimes, outTimes, group.date);
        
        previewLogs.push({
          employee_id: group.employee_id,
          date: group.date,
          inTimes,
          outTimes,
          remarks: calc.remarks,
          duration: calc.duration
        });
      });

      if (previewLogs.length === 0 && data.logs.length > 0) {
        alert(`Found ${data.logs.length} logs in machine, but none matched your employees. Please check if Employee IDs in software match UserIDs in Machine.`);
      }

      setMachineLogs(previewLogs.sort((a, b) => b.date.localeCompare(a.date)));
    } catch (err: any) {
      console.error('Fetch failed:', err);
      const msg = err.message || 'Failed to fetch data from machine.';
      alert(`Sync Error:\n${msg}`);
    } finally {
      setIsSyncingData(false);
    }
  };

  const handleImportFromMachine = async () => {
    setIsMachineModalOpen(true);
    // Auto-fetch when modal opens if empty
    if (machineLogs.length === 0) {
      fetchMachineData();
    }
  };

  const saveMachineImport = () => {
    if (machineLogs.length === 0) return;
    
    let addedCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;

    machineLogs.forEach(newRecord => {
      // Find existing record
      const existingRecord = attendance.find(
        r => r.employee_id === newRecord.employee_id && r.date === newRecord.date
      );

      // IMPORTANT: If user has manually edited this record, do NOT let machine import overwrite or merge it.
      if (existingRecord && existingRecord.isEdited) {
        skippedCount++;
        return;
      }

      if (existingRecord) {
        // Combine all unique punches from both records
        const allTimesSet = new Set([
          ...(existingRecord.inTimes || []),
          ...(existingRecord.outTimes || []),
          ...(newRecord.inTimes || []),
          ...(newRecord.outTimes || [])
        ].filter(t => t && t.trim() !== ''));

        const sortedTimes = Array.from(allTimesSet).sort();
        
        // Re-pair punches (1-IN, 2-OUT, 3-IN, 4-OUT...)
        const inTimes: string[] = [];
        const outTimes: string[] = [];
        for (let i = 0; i < sortedTimes.length; i++) {
          if (i % 2 === 0) inTimes.push(sortedTimes[i]);
          else outTimes.push(sortedTimes[i]);
        }

        // Check if anything actually changed
        const existingIn = (existingRecord.inTimes || []).sort().join(',');
        const existingOut = (existingRecord.outTimes || []).sort().join(',');
        const newIn = [...inTimes].sort().join(',');
        const newOut = [...outTimes].sort().join(',');

        if (existingIn === newIn && existingOut === newOut) {
          skippedCount++;
          return;
        }

        // Recalculate status and duration
        const calc = calculateStatus(inTimes, outTimes, newRecord.date);
        
        onAddAttendance({
          ...existingRecord,
          inTimes,
          outTimes,
          remarks: calc.remarks,
          duration: calc.duration
        });
        updatedCount++;
      } else {
        // New record
        onAddAttendance(newRecord);
        addedCount++;
      }
    });
    
    let msg = `Machine Import Summary:\n`;
    if (addedCount > 0) msg += `• ${addedCount} new records added\n`;
    if (updatedCount > 0) msg += `• ${updatedCount} existing records updated with new punches\n`;
    if (skippedCount > 0) msg += `• ${skippedCount} records skipped (Already up-to-date or Manually Edited)\n`;
    if (addedCount === 0 && updatedCount === 0) msg = "No new data found to import. All records are already up to date or were manually edited.";

    alert(msg);
    setIsMachineModalOpen(false);
  };

  return (
    <div className="page-section active">
      <div className="glass-card">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px' }}>
          <h2 style={{ margin: 0 }}>Mark Attendance</h2>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <input ref={fileInputRef} type="file" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" style={{ display: 'none' }} onChange={e => handleFileSelected(e.target.files ? e.target.files[0] : undefined)} />
            <button className="action-btn glow-export-btn btn-green" onClick={handleExport}><span className="btn-icon"><i className="fa-solid fa-file-export"></i></span> <span className="btn-label">Export CSV</span></button>
              <button className="action-btn glow-export-btn" onClick={handleDownloadSample}><span className="btn-icon"><i className="fa-solid fa-file-lines"></i></span> <span className="btn-label">Sample (CSV)</span></button>
              <button className="action-btn glow-export-btn btn-blue" onClick={openFilePicker}><span className="btn-icon"><i className="fa-solid fa-file-import"></i></span> <span className="btn-label">Import File</span></button>
              <button 
                className="action-btn glow-export-btn btn-orange" 
                onClick={handleImportFromMachine}
              >
                <span className="btn-icon"><i className="fa-solid fa-microchip"></i></span> <span className="btn-label">Import from Machine</span>
              </button>
             {onSyncMachine && (
               <button 
                 className={`action-btn glow-export-btn ${isSyncing ? 'loading' : ''}`}
                 onClick={onSyncMachine}
                 disabled={isSyncing}
                 style={{ marginLeft: '8px' }}
               >
                 <span className="btn-icon"><i className={`fa-solid fa-${isSyncing ? 'spinner fa-spin' : 'rotate'}`}></i></span> 
                 <span className="btn-label">{isSyncing ? 'Syncing...' : 'Sync Machine'}</span>
               </button>
             )}
          </div>
        </div>
      </div>

      <div className="glass-card">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap', flex: 1 }}>
            <h2 style={{ margin: 0, whiteSpace: 'nowrap' }}>Attendance Report</h2>
            
            <DateRangePicker
              startDate={rangeStartDate}
              endDate={rangeEndDate}
              onStartDateChange={setRangeStartDate}
              onEndDateChange={setRangeEndDate}
            />
          </div>

          <div className="search-container" style={{ minWidth: 250, flex: '0 1 400px' }}>
            <i className="fa-solid fa-magnifying-glass"></i>
            <input
              type="text"
              className="search-input"
              value={recordsSearch}
              onChange={(e) => setRecordsSearch(e.target.value)}
              placeholder="Search Name, Date, Status..."
            />
          </div>
        </div>

        <table className="glass-table">
          <thead>
            <tr>
              <th style={{ width: '48px', textAlign: 'center' }}>#</th>
              <th>ID</th>
              <th>Name</th>
              <th>Date</th>
              <th>In Time</th>
              <th>Out Time</th>
              <th>Duration</th>
              <th>Status</th>
              <th>Remarks</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {paginatedRecords.length === 0 ? (
              <tr>
                <td colSpan={10} style={{ textAlign: 'center', color: '#888', padding: '40px 0' }}>
                  {recordsSearch ? `No records matching "${recordsSearch}"` : 'No attendance records for selected date.'}
                </td>
              </tr>
            ) : (
              paginatedRecords.map((record, index) => {
                if (!record) return null;
                const emp = (employees || []).find((e) => e && e.id === record.employee_id) || { name: 'Unknown' };
                const firstIn = (Array.isArray(record.inTimes) && record.inTimes.find(t => t)) || '';
                const lastOut = (Array.isArray(record.outTimes) && record.outTimes.slice().reverse().find(t => t)) || '';
                const globalIndex = (page - 1) * PAGE_SIZE + index + 1;
                return (
                  <tr key={`${record.employee_id}-${record.date}-${globalIndex}`}>
                    <td style={{ width: '48px', textAlign: 'center' }}>{globalIndex}</td>
                    <td>{record.employee_id || '--'}</td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        {emp.name || 'Unknown'}
                        {record.isEdited && (
                          <span title="Manually Edited" style={{ color: '#ffb700', fontSize: '10px' }}>
                            <i className="fa-solid fa-user-pen"></i>
                          </span>
                        )}
                      </div>
                    </td>
                    <td>{formatDisplayDate(record.date)}</td>
                    <td>{firstIn || '--'}</td>
                    <td>{lastOut || '--'}</td>
                    <td>{record.duration || '0'} hrs</td>
                    <td>
                      <span className={`status-badge ${getStatusBadgeClass(record.remarks)}`}>
                        {record.remarks || '--'}
                      </span>
                    </td>
                    <td style={{ fontSize: '12px', color: '#aaa', maxWidth: '150px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={record.manualRemarks}>
                      {record.manualRemarks || '--'}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button className="action-btn" style={{ background: '#2db2ff', color: '#000', padding: '6px 10px' }} onClick={() => openEdit(record)}>Edit</button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
        {/* Pagination Controls */}
        <div className="pagination-container">
          <button className="page-btn nav-btn" onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}>Previous</button>
          <div style={{ display: 'flex', gap: '8px' }}>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map(pn => (
              <button key={pn} className={`page-btn ${pn === page ? 'active' : ''}`} onClick={() => setPage(pn)}>{pn}</button>
            ))}
          </div>
          <button className="page-btn nav-btn" onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}>Next</button>
        </div>
      </div>

      {editingRecord && createPortal(
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Edit Attendance" style={{ 
          position: 'fixed', 
          inset: 0, 
          background: 'rgba(0,0,0,0.95)', 
          display: 'flex', 
          justifyContent: 'center', 
          alignItems: 'center', 
          zIndex: 9999, 
          pointerEvents: 'auto',
          backdropFilter: 'blur(10px)'
        }}>
          <div style={{ position: 'absolute', inset: 0 }} onClick={closeEdit}></div>
          <div className="modal-dialog" role="document" style={{ 
            background: '#1a1a1a', 
            padding: '24px', 
            borderRadius: '16px', 
            width: '95%',
            maxWidth: '650px', 
            maxHeight: '90vh',
            overflowY: 'auto',
            zIndex: 10000, 
            position: 'relative', 
            border: '1px solid rgba(255,255,255,0.15)', 
            boxShadow: '0 25px 50px -12px rgba(0,0,0,0.7)',
            transform: isPreviewOpen ? 'scale(0.95)' : 'scale(1)',
            opacity: isPreviewOpen ? 0.3 : 1,
            transition: 'all 0.3s ease',
            pointerEvents: isPreviewOpen ? 'none' : 'auto',
            display: 'flex',
            flexDirection: 'column'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', paddingBottom: '10px', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
              <h3 style={{ margin: 0, color: '#fff', fontSize: '20px' }}>Edit Attendance</h3>
              <button onClick={closeEdit} style={{ background: 'none', border: 'none', color: '#888', cursor: 'pointer', fontSize: '20px' }}>×</button>
            </div>
            
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 80px', gap: '12px', marginBottom: '20px', alignItems: 'end' }}>
               {[0, 1, 2].map((i) => (
                 <Fragment key={`edit-row-${i}`}>
                   <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                     <label style={{ fontSize: '12px', color: '#aaa', fontWeight: 500 }}>IN-{i+1}</label>
                     <input 
                       type="time" 
                       value={editInTimes[i] || ''} 
                       onChange={(e) => { const arr = [...editInTimes]; arr[i] = e.target.value; setEditInTimes(arr); }}
                       style={{ padding: '8px', borderRadius: '6px', background: 'rgba(0,0,0,0.3)', color: '#fff', border: '1px solid rgba(255,255,255,0.1)' }}
                     />
                   </div>
                   <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                     <label style={{ fontSize: '12px', color: '#aaa', fontWeight: 500 }}>OUT-{i+1}</label>
                     <input 
                       type="time" 
                       value={editOutTimes[i] || ''} 
                       onChange={(e) => { const arr = [...editOutTimes]; arr[i] = e.target.value; setEditOutTimes(arr); }}
                       style={{ padding: '8px', borderRadius: '6px', background: 'rgba(0,0,0,0.3)', color: '#fff', border: '1px solid rgba(255,255,255,0.1)' }}
                     />
                   </div>
                   <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', paddingBottom: '10px' }}>
                     <span style={{ fontSize: '10px', color: '#888', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Work</span>
                     <span style={{ fontSize: '14px', color: '#2db2ff', fontWeight: 600 }}>{getPairDuration(editInTimes[i], editOutTimes[i])}h</span>
                   </div>

                   {/* Gap Duration between shifts */}
                   {i < 2 && (editOutTimes[i] || editInTimes[i+1]) ? (
                     <div style={{ gridColumn: '1 / span 3', display: 'flex', alignItems: 'center', gap: '10px', padding: '4px 0' }}>
                       <div style={{ flex: 1, height: '1px', background: 'linear-gradient(90deg, transparent, rgba(255,183,0,0.2), transparent)' }}></div>
                       <div style={{ display: 'flex', alignItems: 'center', gap: '6px', background: 'rgba(255,183,0,0.1)', padding: '2px 10px', borderRadius: '10px', border: '1px solid rgba(255,183,0,0.1)' }}>
                         <i className="fa-solid fa-mug-hot" style={{ fontSize: '10px', color: '#ffb700' }}></i>
                         <span style={{ fontSize: '10px', color: '#ffb700', fontWeight: 500 }}>
                           Break: {getGapDuration(editOutTimes[i], editInTimes[i+1])}h
                         </span>
                       </div>
                       <div style={{ flex: 1, height: '1px', background: 'linear-gradient(90deg, transparent, rgba(255,183,0,0.2), transparent)' }}></div>
                     </div>
                   ) : null}
                 </Fragment>
                ))}
              </div>

            <div style={{ marginBottom: '20px', padding: '12px', background: 'rgba(45, 178, 255, 0.1)', borderRadius: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: '1px solid rgba(45, 178, 255, 0.2)' }}>
              <span style={{ color: '#aaa', fontSize: '14px' }}>Total Working Duration:</span>
              <span style={{ color: '#2db2ff', fontSize: '18px', fontWeight: 700 }}>{getTotalEditDuration()} hrs</span>
            </div>

            {/* Status Display (Internal feedback) */}
            <div style={{ marginBottom: '20px', padding: '10px', background: 'rgba(255,255,255,0.03)', borderRadius: '8px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <input 
                    type="checkbox" 
                    id="forceLeave" 
                    checked={isLeaveForce} 
                    onChange={(e) => { setIsLeaveForce(e.target.checked); if(e.target.checked) setIsPHForce(false); }} 
                    style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                  />
                  <label htmlFor="forceLeave" style={{ fontSize: '13px', color: '#fff', cursor: 'pointer' }}>Mark as Leave (LV)</label>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <input 
                    type="checkbox" 
                    id="forcePH" 
                    checked={isPHForce} 
                    onChange={(e) => { setIsPHForce(e.target.checked); if(e.target.checked) setIsLeaveForce(false); }} 
                    style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                  />
                  <label htmlFor="forcePH" style={{ fontSize: '13px', color: '#fff', cursor: 'pointer' }}>Mark as Holiday (PH)</label>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '2px' }}>
                <span style={{ fontSize: '11px', color: '#888' }}>Calculated Status:</span>
                <span className={`status-badge ${getStatusBadgeClass(isLeaveForce ? 'LV' : (isPHForce ? 'PH' : calculateStatus(editInTimes.filter(Boolean), editOutTimes.filter(Boolean), editingRecord.date).remarks))}`} style={{ fontSize: '12px' }}>
                  {isLeaveForce ? 'LV' : (isPHForce ? 'PH' : calculateStatus(editInTimes.filter(Boolean), editOutTimes.filter(Boolean), editingRecord.date).remarks)}
                </span>
              </div>
            </div>

            {/* Photo Upload Section - Visible for Late, Half Day, Absent */}
            {uploadVisibleFor(isLeaveForce ? 'LV' : (isPHForce ? 'PH' : calculateStatus(editInTimes.filter(Boolean), editOutTimes.filter(Boolean), editingRecord.date).remarks)) && (
              <div style={{ marginBottom: '20px', padding: '16px', background: 'rgba(45, 178, 255, 0.05)', borderRadius: '8px', border: '1px dashed rgba(45, 178, 255, 0.2)' }}>
                <label style={{ display: 'block', fontSize: '13px', color: '#2db2ff', marginBottom: '10px', fontWeight: 500 }}>Photo Proof Required ({calculateStatus(editInTimes.filter(Boolean), editOutTimes.filter(Boolean), editingRecord.date).remarks})</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
                  <input 
                    type="file" 
                    accept="image/*" 
                    onChange={(e) => onEditFileChange(e.target.files ? e.target.files[0] : undefined)}
                    style={{ fontSize: '12px', color: '#aaa', flex: 1 }}
                  />
                  {editPhotoPreview && (
                    <button 
                      onClick={() => { setEditPhotoPreview(null); setImageError(false); }}
                      style={{ background: 'rgba(255,107,107,0.15)', color: '#ff6b6b', border: '1px solid rgba(255,107,107,0.3)', padding: '4px 8px', borderRadius: '4px', fontSize: '11px', cursor: 'pointer' }}
                    >
                      Remove
                    </button>
                  )}
                </div>

                {editPhotoPreview && (
                  <div style={{ marginTop: '10px' }}>
                    <div 
                      onClick={() => !imageError && setIsPreviewOpen(true)}
                      style={{ cursor: imageError ? 'default' : 'pointer', position: 'relative', width: '100px', height: '100px', borderRadius: '6px', overflow: 'hidden', border: `1px solid ${imageError ? '#ff6b6b' : 'rgba(255,255,255,0.1)'}`, background: 'rgba(0,0,0,0.2)' }}
                    >
                      {imageError ? (
                        <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: 'rgba(255,107,107,0.05)', color: '#ff6b6b', fontSize: '10px', textAlign: 'center', padding: '4px' }}>
                          <span style={{ fontSize: '20px', marginBottom: '4px' }}>⚠️</span>
                          Load Failed
                        </div>
                      ) : (
                        <>
                          <img 
                            src={editPhotoPreview} 
                            alt="preview" 
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }} 
                            onError={() => setImageError(true)}
                          />
                          <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.3)', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: 0, transition: 'opacity 0.2s' }} onMouseEnter={(e) => e.currentTarget.style.opacity = '1'} onMouseLeave={(e) => e.currentTarget.style.opacity = '0'}>
                            <span style={{ fontSize: '10px', color: '#fff' }}>Click to Preview</span>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Manual Remarks Section */}
            <div style={{ marginBottom: '20px' }}>
              <label style={{ display: 'block', fontSize: '13px', color: '#888', marginBottom: '8px' }}>Manual Remarks (Optional)</label>
              <textarea
                value={editManualRemarks}
                onChange={(e) => setEditManualRemarks(e.target.value)}
                placeholder="Enter any specific notes here..."
                style={{
                  width: '100%',
                  padding: '12px',
                  background: 'rgba(255,255,255,0.05)',
                  border: '1px solid rgba(255,255,255,0.1)',
                  borderRadius: '8px',
                  color: '#fff',
                  fontSize: '14px',
                  minHeight: '80px',
                  resize: 'vertical',
                  outline: 'none',
                  transition: 'border-color 0.2s'
                }}
                onFocus={(e) => e.currentTarget.style.borderColor = '#2db2ff'}
                onBlur={(e) => e.currentTarget.style.borderColor = 'rgba(255,255,255,0.1)'}
              />
            </div>

            <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end', paddingTop: '16px', borderTop: '1px solid rgba(255,255,255,0.05)' }}>
              <button className="action-btn" style={{ background: '#ff4444', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: '6px', cursor: 'pointer' }} onClick={deleteRecord}>Delete</button>
              <button className="action-btn" style={{ background: 'rgba(255,255,255,0.08)', color: '#fff', border: 'none', padding: '8px 16px', borderRadius: '6px', cursor: 'pointer' }} onClick={closeEdit}>Cancel</button>
              <button className="action-btn" style={{ background: '#2db2ff', color: '#000', border: 'none', padding: '8px 20px', borderRadius: '6px', cursor: 'pointer', fontWeight: 600 }} onClick={saveEdit}>Save</button>
            </div>

            {/* Full Image Preview Modal */}
            {isPreviewOpen && editPhotoPreview && !imageError && createPortal(
              <div 
                className="photo-preview-overlay"
                onClick={() => setIsPreviewOpen(false)}
                style={{ 
                  position: 'fixed', 
                  inset: 0, 
                  background: 'rgba(0,0,0,0.98)', 
                  zIndex: 20000, 
                  display: 'flex', 
                  alignItems: 'center', 
                  justifyContent: 'center', 
                  cursor: 'zoom-out',
                  backdropFilter: 'blur(20px)'
                }}
              >
                <img 
                  src={editPhotoPreview} 
                  alt="Preview" 
                  style={{ 
                    maxWidth: '95vw', 
                    maxHeight: '95vh', 
                    objectFit: 'contain', 
                    borderRadius: '8px',
                    boxShadow: '0 0 50px rgba(0,0,0,1)',
                    border: '2px solid rgba(255,255,255,0.1)'
                  }} 
                />
                <button 
                  onClick={() => setIsPreviewOpen(false)}
                  style={{
                    position: 'absolute',
                    top: '30px',
                    right: '30px',
                    background: 'rgba(255,255,255,0.1)',
                    border: 'none',
                    color: 'white',
                    width: '44px',
                    height: '44px',
                    borderRadius: '50%',
                    fontSize: '24px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >×</button>
              </div>,
              document.body
            )}
          </div>
        </div>,
        document.body
      )}


      {/* Machine Import Modal */}
      {isMachineModalOpen && createPortal(
        <div className="modal-backdrop" style={{ 
          position: 'fixed', 
          inset: 0, 
          background: 'rgba(0,0,0,0.9)', 
          display: 'flex', 
          justifyContent: 'center', 
          alignItems: 'center', 
          zIndex: 9999,
          backdropFilter: 'blur(15px)'
        }}>
          <div style={{ position: 'absolute', inset: 0 }} onClick={() => !isSyncingData && setIsMachineModalOpen(false)}></div>
          <div className="modal-dialog" style={{ 
            background: '#111', 
            padding: '24px', 
            borderRadius: '16px', 
            width: '95%',
            maxWidth: '900px', 
            maxHeight: '85vh',
            display: 'flex',
            flexDirection: 'column',
            zIndex: 10000, 
            position: 'relative', 
            border: '1px solid rgba(255,255,255,0.1)', 
            boxShadow: '0 25px 50px -12px rgba(0,0,0,0.8)',
          }}>
            {/* Header with Buttons */}
            <div style={{ 
              display: 'flex', 
              justifyContent: 'space-between', 
              alignItems: 'center', 
              marginBottom: '20px',
              paddingBottom: '15px',
              borderBottom: '1px solid rgba(255,255,255,0.05)'
            }}>
              <h3 style={{ margin: 0, color: '#fff', fontSize: '20px' }}>Machine Import Preview</h3>
              
              <div style={{ display: 'flex', gap: '10px' }}>
                <button 
                  className={`action-btn glow-export-btn btn-blue ${isSyncingData ? 'loading' : ''}`}
                  onClick={fetchMachineData}
                  disabled={isSyncingData}
                >
                  <span className="btn-icon">
                    <i className={`fa-solid ${isSyncingData ? 'fa-spinner fa-spin' : 'fa-rotate'}`}></i>
                  </span>
                  <span className="btn-label">{isSyncingData ? 'Fetching...' : 'Fetch Logs'}</span>
                </button>

                <button 
                  className="action-btn glow-export-btn btn-green"
                  onClick={saveMachineImport}
                  disabled={isSyncingData || machineLogs.length === 0}
                >
                  <span className="btn-icon"><i className="fa-solid fa-circle-check"></i></span>
                  <span className="btn-label">Save to Attendance</span>
                </button>

                <button 
                  className="action-btn glow-export-btn" 
                  onClick={() => setIsMachineModalOpen(false)}
                >
                  <span className="btn-icon"><i className="fa-solid fa-xmark"></i></span>
                  <span className="btn-label">Close</span>
                </button>
              </div>
            </div>

            {/* Table Area */}
            <div style={{ flex: 1, overflowY: 'auto', background: 'rgba(0,0,0,0.2)', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.05)', display: 'flex', flexDirection: 'column' }}>
              {machineLogs.length === 0 ? (
                <div style={{ flex: 1, display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '60px', textAlign: 'center', color: '#666' }}>
                  {isSyncingData ? (
                    <div id="load-container">
                      <div id="load">
                        <div>G</div>
                        <div>N</div>
                        <div>I</div>
                        <div>D</div>
                        <div>A</div>
                        <div>O</div>
                        <div>L</div>
                      </div>
                    </div>
                  ) : (
                    'Pehle "Fetch Logs" button par click karein.'
                  )}
                </div>
              ) : (
                <table style={{ width: '100%', borderCollapse: 'collapse', color: '#fff' }}>
                  <thead style={{ position: 'sticky', top: 0, background: '#1a1a1a', zIndex: 1 }}>
                    <tr>
                      <th style={{ textAlign: 'left', padding: '12px', borderBottom: '1px solid rgba(255,255,255,0.1)', color: '#aaa', fontSize: '13px' }}>ID</th>
                      <th style={{ textAlign: 'left', padding: '12px', borderBottom: '1px solid rgba(255,255,255,0.1)', color: '#aaa', fontSize: '13px' }}>Name</th>
                      <th style={{ textAlign: 'left', padding: '12px', borderBottom: '1px solid rgba(255,255,255,0.1)', color: '#aaa', fontSize: '13px' }}>Date</th>
                      <th style={{ textAlign: 'left', padding: '12px', borderBottom: '1px solid rgba(255,255,255,0.1)', color: '#aaa', fontSize: '13px' }}>In Time</th>
                      <th style={{ textAlign: 'left', padding: '12px', borderBottom: '1px solid rgba(255,255,255,0.1)', color: '#aaa', fontSize: '13px' }}>Out Time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {machineLogs.map((log, idx) => {
                      const emp = employees.find(e => e.id === log.employee_id);
                      return (
                        <tr key={idx} style={{ borderBottom: '1px solid rgba(255,255,255,0.03)' }}>
                          <td style={{ padding: '10px 12px', fontSize: '14px' }}>{log.employee_id}</td>
                          <td style={{ padding: '10px 12px', fontSize: '14px', color: '#2db2ff' }}>{emp?.name || 'Unknown'}</td>
                          <td style={{ padding: '10px 12px', fontSize: '14px' }}>{formatDisplayDate(log.date)}</td>
                          <td style={{ padding: '10px 12px', fontSize: '14px', color: '#6eff85' }}>{log.inTimes[0] || '--'}</td>
                          <td style={{ padding: '10px 12px', fontSize: '14px', color: '#ff6b6b' }}>{log.outTimes[0] || '--'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
            
            <div style={{ marginTop: '15px', fontSize: '12px', color: '#666', textAlign: 'left' }}>
              Total Records Found: {machineLogs.length}
            </div>
          </div>
        </div>,
        document.body
      )}

    </div>
  );
}
