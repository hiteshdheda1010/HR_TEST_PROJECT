import * as XLSX from 'xlsx';
import type { Employee, AttendanceRecord, LeaveRequest } from '../types';
import { formatName, formatDepartment } from './format';
import { calculateStatus } from './attendance';

// Shared date formatting helper
const toIsoDateFromJS = (d: Date) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

// Shared date parsing helper
const parseDate = (s: string): string | null => {
  if (!s) return null;
  s = String(s).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmy = /^(\d{2})[-\/](\d{2})[-\/](\d{4})$/.exec(s);
  if (dmy) {
    return `${dmy[3]}-${dmy[2]}-${dmy[1]}`;
  }
  const mdy = /^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})$/.exec(s);
  if (mdy) {
    const mm = mdy[1].padStart(2, '0');
    const dd = mdy[2].padStart(2, '0');
    return `${mdy[3]}-${mm}-${dd}`;
  }
  const parsed = Date.parse(s);
  if (!isNaN(parsed)) return toIsoDateFromJS(new Date(parsed));
  return null;
};

export function exportEmployeesToXLSX(employees: Employee[], filename = 'employees.xlsx') {
  const data = employees.map(e => ({ 'Emp. Code': e.id, Name: e.name, Department: e.department || '' }));
  const ws = XLSX.utils.json_to_sheet(data, { header: ['Emp. Code', 'Name', 'Department'] });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Employees');
  XLSX.writeFile(wb, filename);
}

export async function parseEmployeesFromXLSX(file: File): Promise<{ employees: Employee[]; errors: string[] }>{
  const ab = await file.arrayBuffer();
  const wb = XLSX.read(new Uint8Array(ab), { type: 'array' });
  const sheetName = wb.SheetNames[0];
  const sheet = wb.Sheets[sheetName];

  const rows: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1 });
  const errors: string[] = [];
  const employees: Employee[] = [];

  if (!rows || rows.length === 0) {
    errors.push('Empty sheet');
    return { employees, errors };
  }

  const header = rows[0].map((h: any) => (String(h || '').trim().toLowerCase()));

  // Robust header detection (accept 'E. Code', 'E Code', 'Emp Code', 'Emp. Code', 'ID')
  const idIdx = header.findIndex((h: string) => /emp|employee|\b(e\.?\s*code)\b|\b(code)\b|\b(id)\b/.test(h));
  const nameIdx = header.findIndex((h: string) => /name/.test(h));
  const deptIdx = header.findIndex((h: string) => /department|dept/.test(h));

  const idx = { id: idIdx, name: nameIdx, department: deptIdx };

  if (idx.id === -1 || idx.name === -1) {
    errors.push(`Missing required header columns. Found headers: ${header.join(', ')}`);
    return { employees, errors };
  }

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    if (!row || row.length === 0) continue;
    const id = (row[idx.id] || '').toString().trim();
    const nameRaw = (row[idx.name] || '').toString().trim();
    const deptRaw = idx.department !== -1 ? (row[idx.department] || '').toString().trim() : '';

    if (!id && !nameRaw && !deptRaw) {
      // blank row, ignore
      continue;
    }
    if (!id) {
      errors.push(`Row ${r + 1}: Emp. Code is required`);
      continue;
    }
    if (!nameRaw) {
      errors.push(`Row ${r + 1}: Name is required`);
      continue;
    }

    // Apply formatting rules (Name & Department)
    // Use per-word capitalization: First letter uppercase, rest lowercase
    const name = formatName(nameRaw);
    const dept = formatDepartment(deptRaw);

    employees.push({ id, name, department: dept, active: true });
  }

  return { employees, errors };
}

// --- Attendance export & parsing helpers ---

export function exportAttendanceToXLSX(records: AttendanceRecord[], employees: Employee[], filename?: string) {
  const today = new Date().toISOString().split('T')[0];
  const fileName = filename || `attendance-${today}.xlsx`;
  const byEmp = new Map(employees.map(e => [e.id, e]));

  const data = records.map(r => {
    const emp = byEmp.get(r.employee_id);
    const name = emp ? emp.name : '';
    const in1 = (r.inTimes && r.inTimes[0]) || '';
    const out1 = (r.outTimes && r.outTimes[0]) || '';
    const in2 = (r.inTimes && r.inTimes[1]) || '';
    const out2 = (r.outTimes && r.outTimes[1]) || '';
    const in3 = (r.inTimes && r.inTimes[2]) || '';
    const out3 = (r.outTimes && r.outTimes[2]) || '';

    const dateStr = (() => {
      if (!r.date) return '';
      const m = /^\d{4}-\d{2}-\d{2}$/.exec(r.date);
      if (m) {
        const [y, mo, d] = r.date.split('-');
        return `${d}-${mo}-${y}`;
      }
      return r.date;
    })();

    return {
      'Emp Code': r.employee_id,
      'Name': name,
      'Date': dateStr,
      'IN-1': in1,
      'OUT-1': out1,
      'IN-2': in2,
      'OUT-2': out2,
      'IN-3': in3,
      'OUT-3': out3,
      'Duration': r.duration || '',
      'Status': r.remarks || ''
    };
  });

  const headers = ['Emp Code','Name','Date','IN-1','OUT-1','IN-2','OUT-2','IN-3','OUT-3','Duration','Status'];
  const ws = XLSX.utils.json_to_sheet(data, { header: headers });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Attendance');
  XLSX.writeFile(wb, fileName);
}

export function exportMonthlyAttendanceToXLSX(employees: Employee[], attendance: AttendanceRecord[], leaves: LeaveRequest[], monthStr: string, filename: string) {
  const [year, month] = monthStr.split('-').map(Number);
  const daysInMonth = new Date(year, month, 0).getDate();
  
  const data = employees.map(emp => {
    const row: any = {
      'Code': emp.id,
      'Name': emp.name
    };

    let pCount = 0;
    let lCount = 0;
    let hdCount = 0;
    let aCount = 0;
    let lvCount = 0;
    let phCount = 0;
    let sCount = 0;

    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${monthStr}-${String(d).padStart(2, '0')}`;
      
      // Check for leave first
      const isOnLeave = leaves.some(l => 
        l.employee_id === emp.id && 
        l.status === 'Approved' &&
        dateStr >= l.startDate && 
        dateStr <= l.endDate
      );

      if (isOnLeave) {
        row[d.toString()] = 'LV';
        lvCount++;
        continue;
      }

      const record = attendance.find(r => r.employee_id === emp.id && r.date === dateStr);
      
      let status = '';
      if (record) {
        const remarks = record.remarks || '';
        if (remarks === 'LV') {
          status = 'LV';
          lvCount++;
        } else if (remarks === 'PH') {
          status = 'PH';
          phCount++;
        } else if (remarks === 'S') {
          status = 'S';
          sCount++;
        } else if (remarks.includes('Half Day')) {
          status = 'HD';
          hdCount++;
        } else if (remarks.includes('Late')) {
          status = 'L';
          lCount++;
        } else if (remarks.includes('Absent')) {
          status = 'A';
          aCount++;
        } else {
          status = 'P';
          pCount++;
        }
      } else {
        // No record: check if it's Sunday
        const date = new Date(dateStr);
        if (date.getDay() === 0) {
          status = 'S';
          sCount++;
        } else {
          status = 'A';
          aCount++;
        }
      }
      
      row[d.toString()] = status;
    }

    row['P'] = pCount;
    row['L'] = lCount;
    row['HD'] = hdCount;
    row['LV'] = lvCount;
    row['A'] = aCount;
    
    // Calculate yearly balance
    const accrued = month * 2;
    const yearStart = `${year}-01-01`;
    const monthEnd = `${monthStr}-${daysInMonth}`;
    const usedTotal = leaves
      .filter(l => l.employee_id === emp.id && l.status === 'Approved' && l.startDate >= yearStart && l.startDate <= monthEnd)
      .reduce((acc, l) => {
        const start = new Date(l.startDate);
        const end = new Date(l.endDate);
        return acc + (Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1);
      }, 0);
    
    row['LB'] = accrued - usedTotal;

    return row;
  });

  const headers = ['Code', 'Name', ...Array.from({ length: daysInMonth }, (_, i) => (i + 1).toString()), 'P', 'L', 'HD', 'LV', 'A', 'LB'];
  const ws = XLSX.utils.json_to_sheet(data, { header: headers });
  
  // Set column widths
  const wscols = [
    { wch: 10 }, // Code
    { wch: 25 }, // Name
    ...Array(daysInMonth).fill({ wch: 4 }), // Days
    { wch: 4 }, { wch: 4 }, { wch: 4 }, { wch: 4 }, { wch: 4 }, // P, L, HD, LV, A
    { wch: 8 } // LB
  ];
  ws['!cols'] = wscols;

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Monthly Attendance');
  XLSX.writeFile(wb, filename);
}

export function exportAttendanceSampleXLSX(filename = 'attendance-sample.xlsx') {
  const headers = ['Emp Code','Name','Date','IN-1','OUT-1','IN-2','OUT-2','IN-3','OUT-3'];
  const sampleRow = { 'Emp Code': 'E001', 'Name': 'John Doe', 'Date': '03-02-2025', 'IN-1': '09:00', 'OUT-1': '17:00', 'IN-2': '', 'OUT-2': '', 'IN-3': '', 'OUT-3': '' };
  const ws = XLSX.utils.json_to_sheet([sampleRow], { header: headers });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Attendance');
  const readme = XLSX.utils.aoa_to_sheet([
    ['Instructions:'],
    ['- Use Emp Code to match your employee list.'],
    ['- Date format accepted: YYYY-MM-DD or DD-MM-YYYY (e.g., 2025-02-03 or 03-02-2025).'],
    ['- Time format: HH:MM (24-hour).'],
    ['- Multiple IN/OUT columns are supported (IN-1/OUT-1, IN-2/OUT-2, IN-3/OUT-3).'],
    ['- Leave blank if no time entry for that IN/OUT pair.']
  ]);
  XLSX.utils.book_append_sheet(wb, readme, 'README');
  XLSX.writeFile(wb, filename);
}

// --- CSV helpers ---
export function exportTextFile(content: string, filename: string, mime = 'text/csv') {
  const blob = new Blob([content], { type: mime + ';charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function exportAttendanceToCSV(records: AttendanceRecord[], employees: Employee[], filename = 'attendance.csv') {
  const byEmp = new Map(employees.map(e => [e.id, e]));
  const headers = ['Emp Code','Name','Date','IN-1','OUT-1','IN-2','OUT-2','IN-3','OUT-3','Duration','Status'];
  const rows = records.map(r => {
    const emp = byEmp.get(r.employee_id);
    const name = emp ? emp.name : '';
    return [
      r.employee_id,
      name,
      r.date || '',
      (r.inTimes && r.inTimes[0]) || '',
      (r.outTimes && r.outTimes[0]) || '',
      (r.inTimes && r.inTimes[1]) || '',
      (r.outTimes && r.outTimes[1]) || '',
      (r.inTimes && r.inTimes[2]) || '',
      (r.outTimes && r.outTimes[2]) || '',
      r.duration || '',
      r.remarks || ''
    ];
  });

  // Simple CSV stringifier (escape quotes)
  const csvLine = (arr: (string | undefined)[]) => arr.map(v => `"${String(v || '').replace(/"/g, '""')}"`).join(',');
  const content = [headers, ...rows].map(csvLine).join('\n');
  exportTextFile(content, filename, 'text/csv');
}

export function exportAttendanceSampleCSV(filename = 'attendance-sample.csv') {
  const headers = ['Emp Code','Name','Date','IN-1','OUT-1','IN-2','OUT-2','IN-3','OUT-3'];
  const sample = ['E001','John Doe','03-02-2026','09:00','17:00','','','',''];
  const csvLine = (arr: (string | undefined)[]) => arr.map(v => `"${String(v || '').replace(/"/g, '""')}"`).join(',');
  const content = [headers, sample].map(csvLine).join('\n');
  exportTextFile(content, filename, 'text/csv');
}

export async function parseAttendanceFromCSV(file: File): Promise<{ records: AttendanceRecord[]; errors: string[] }> {
  try {
    const text = await file.text();
    const errors: string[] = [];
    const records: AttendanceRecord[] = [];

    // Simple CSV parser: split into lines, parse quoted fields
    const lines = text.split(/\r?\n/).filter(l => l.trim().length > 0);
    if (lines.length === 0) { errors.push('Empty CSV'); return { records, errors }; }

    const parseLine = (line: string) => {
      const res: string[] = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i+1] === '"') { cur += '"'; i++; } else { inQuotes = !inQuotes; }
        } else if (ch === ',' && !inQuotes) {
          res.push(cur); cur = '';
        } else {
          cur += ch;
        }
      }
      res.push(cur);
      return res.map(s => s.trim());
    };

    const header = parseLine(lines[0]).map(h => (h || '').toLowerCase());
    const idIdx = header.findIndex((h: string) => /emp|employee|\b(id)\b|\b(code)\b/.test(h));
    const dateIdx = header.findIndex((h: string) => /date|day/.test(h));
    const inIdxs = header.map((h,i) => (/^in(?:-?\d+)?$/.test(h) ? i : -1)).filter(i => i !== -1);
    const outIdxs = header.map((h,i) => (/^out(?:-?\d+)?$/.test(h) ? i : -1)).filter(i => i !== -1);

    if (idIdx === -1) { errors.push(`Missing Emp Code column. Found headers: ${header.join(', ')}`); return { records, errors }; }
    if (dateIdx === -1) { errors.push('Missing Date column'); return { records, errors }; }

    for (let r = 1; r < lines.length; r++) {
      const cols = parseLine(lines[r]);
      if (!cols || cols.length === 0) continue;
      const id = (cols[idIdx] || '').trim();
      if (!id) { errors.push(`Row ${r+1}: Emp Code missing`); continue; }
      const rawDate = (cols[dateIdx] || '').trim();
      if (!rawDate) { errors.push(`Row ${r+1}: Missing date`); continue; }
      const parsedDate = parseDate(rawDate);
      if (!parsedDate) { errors.push(`Row ${r+1}: Invalid date '${rawDate}'`); continue; }

      const inTimes = inIdxs.map(i => (cols[i] || '').trim()).filter(Boolean).slice(0,3);
      const outTimes = outIdxs.map(i => (cols[i] || '').trim()).filter(Boolean).slice(0,3);
      if (inTimes.length === 0 && outTimes.length === 0) continue;
      const calc = calculateStatus(inTimes, outTimes, parsedDate);

      records.push({ employee_id: id, date: parsedDate, inTimes, outTimes, remarks: calc.remarks || 'Present', duration: calc.duration || '0' });
    }

    return { records, errors };
  } catch (err) {
    console.error('[parseAttendanceFromCSV] Error:', err);
    return { records: [], errors: [`Parse error: ${String(err)}`] };
  }
}

export async function parseAttendanceFromXLSX(file: File): Promise<{ records: AttendanceRecord[]; errors: string[] }> {
  const ab = await file.arrayBuffer();
  const wb = XLSX.read(new Uint8Array(ab), { type: 'array', cellDates: true });
  const sheetName = wb.SheetNames[0];
  const sheet = wb.Sheets[sheetName];

  const rows: any[][] = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true });
  const errors: string[] = [];
  const records: AttendanceRecord[] = [];

  if (!rows || rows.length === 0) {
    errors.push('Empty sheet');
    return { records, errors };
  }

  const header = rows[0].map((h: any) => (String(h || '').trim().toLowerCase()));
  const idIdx = header.findIndex((h: string) => /emp|employee|\b(id)\b|\b(code)\b/.test(h));
  const dateIdx = header.findIndex((h: string) => /date|day/.test(h));

  // find IN and OUT columns (support multiple in/out columns, order by numeric suffix)
  const inCols = header.map((h, i) => ({ h, i })).filter(x => /^in(?:-?\d+)?$/.test(x.h));
  const outCols = header.map((h, i) => ({ h, i })).filter(x => /^out(?:-?\d+)?$/.test(x.h));

  const sortBySuffix = (a: { h: string; i: number }, b: { h: string; i: number }) => {
    const ma = a.h.match(/(?:in|out)-?(\d+)/);
    const mb = b.h.match(/(?:in|out)-?(\d+)/);
    const na = ma ? parseInt(ma[1], 10) : 1;
    const nb = mb ? parseInt(mb[1], 10) : 1;
    return na - nb;
  };

  const inIdxs: number[] = inCols.sort(sortBySuffix).map(x => x.i);
  const outIdxs: number[] = outCols.sort(sortBySuffix).map(x => x.i);

  if (idIdx === -1) {
    errors.push(`Missing Emp Code column. Found headers: ${header.join(', ')}`);
    return { records, errors };
  }

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    if (!row || row.length === 0) continue;
    const id = (row[idIdx] || '').toString().trim();
    if (!id) {
      errors.push(`Row ${r + 1}: Emp Code missing`);
      continue;
    }

    // Parse Date cell robustly: accept Date object, Excel serial number, or formatted string
    let parsedDate: string | null = null;
    if (dateIdx === -1) {
      errors.push(`Row ${r + 1}: Missing Date column in file`);
      continue;
    }
    const rawDateCell = row[dateIdx];
    if (rawDateCell instanceof Date) {
      // Use local date parts to avoid timezone offset when converting
      parsedDate = toIsoDateFromJS(rawDateCell);
    } else if (typeof rawDateCell === 'number') {
      // Excel serial number -> prefer XLSX.SSF.parse_date_code (handles 1900/1904 correctly)
      try {
        const dcode = (XLSX as any).SSF && (XLSX as any).SSF.parse_date_code ? (XLSX as any).SSF.parse_date_code(rawDateCell) : null;
        if (dcode && dcode.y) {
          parsedDate = `${dcode.y}-${String(dcode.m).padStart(2,'0')}-${String(dcode.d).padStart(2,'0')}`;
        } else {
          // fallback to serial -> JS date conversion
          const jsDate = new Date(Math.round((rawDateCell - 25569) * 86400 * 1000));
          parsedDate = toIsoDateFromJS(jsDate);
        }
      } catch (e) {
        parsedDate = null;
      }
    } else {
      const rawDate = (rawDateCell || '').toString().trim();
      if (!rawDate) {
        errors.push(`Row ${r + 1}: Missing date`);
        continue;
      }
      parsedDate = parseDate(rawDate);
      if (!parsedDate) {
        errors.push(`Row ${r + 1}: Invalid date '${rawDate}'`);
        continue;
      }
    }

    // Diagnostic: record raw cell value vs parsed date when they differ (helps detect locale/serial issues)
    try {
      const rawStr = rawDateCell instanceof Date ? toIsoDateFromJS(rawDateCell) : String(rawDateCell);
      if (rawStr && parsedDate && rawStr !== parsedDate) {
        errors.push(`Row ${r + 1}: raw date '${rawStr}' parsed as '${parsedDate}'`);
        console.debug(`[parseAttendance] Row ${r + 1}: rawDateCell=`, rawDateCell, 'parsedDate=', parsedDate);
      }
    } catch (e) {
      // ignore diagnostics errors
    }

    const inTimes = inIdxs.map(i => (row[i] || '').toString().trim()).filter(Boolean).slice(0,3);
    const outTimes = outIdxs.map(i => (row[i] || '').toString().trim()).filter(Boolean).slice(0,3);

    // If no IN/OUT times, skip blank rows
    if (inTimes.length === 0 && outTimes.length === 0) continue;

    // Calculate duration and remarks from times (ignore any Duration/Status columns present in file)
    const calc = calculateStatus(inTimes, outTimes, parsedDate!);

    records.push({
      employee_id: id,
      date: parsedDate!,
      inTimes,
      outTimes,
      remarks: calc.remarks || 'Present',
      duration: calc.duration || '0'
    });
  }

  return { records, errors };
}
