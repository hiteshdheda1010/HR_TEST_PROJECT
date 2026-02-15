import type { Employee, AttendanceRecord } from '../types';

export interface DuplicateCheckResult {
  duplicates: string[];
  hasDuplicates: boolean;
  duplicateCount: number;
}

/**
 * Check for duplicate employees (same ID)
 */
export function checkDuplicateEmployees(
  newEmployees: Employee[],
  existingEmployees: Employee[]
): DuplicateCheckResult {
  const existingIds = new Set(existingEmployees.map(e => e.id));
  const duplicates: string[] = [];
  const seen = new Set<string>();

  for (const emp of newEmployees) {
    if (existingIds.has(emp.id)) {
      if (!seen.has(emp.id)) {
        duplicates.push(`${emp.id} (${emp.name})`);
        seen.add(emp.id);
      }
    }
  }

  return {
    duplicates,
    hasDuplicates: duplicates.length > 0,
    duplicateCount: duplicates.length,
  };
}

/**
 * Check for duplicate attendance records (same employee on same date)
 */
export function checkDuplicateAttendance(
  newRecords: AttendanceRecord[],
  existingRecords: AttendanceRecord[]
): DuplicateCheckResult {
  const existing = new Set(existingRecords.map(r => `${r.employee_id}-${r.date}`));
  const duplicates: string[] = [];
  const seen = new Set<string>();

  for (const record of newRecords) {
    const key = `${record.employee_id}-${record.date}`;
    if (existing.has(key)) {
      if (!seen.has(key)) {
        duplicates.push(`${record.employee_id} (${record.date})`);
        seen.add(key);
      }
    }
  }

  return {
    duplicates,
    hasDuplicates: duplicates.length > 0,
    duplicateCount: duplicates.length,
  };
}

/**
 * Format duplicate message for user display
 */
export function formatDuplicateMessage(
  type: 'employees' | 'attendance',
  result: DuplicateCheckResult
): string {
  if (!result.hasDuplicates) return '';

  const typeLabel = type === 'employees' ? 'Employee(s)' : 'Attendance Record(s)';
  const list = result.duplicates.slice(0, 5).join('\n  • ');
  const more = result.duplicateCount > 5 ? `\n  ... and ${result.duplicateCount - 5} more` : '';

  return `${result.duplicateCount} ${typeLabel} already exist:\n  • ${list}${more}\n\nThese will be skipped during import.`;
}
