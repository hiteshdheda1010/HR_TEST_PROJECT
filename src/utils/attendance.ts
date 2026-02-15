import type { AttendanceStatus } from '../types';

// --- CONFIGURATION ---
export const IN_TIME_LIMIT = "10:00";
export const OUT_TIME_LIMIT = "19:00"; // 7:00 PM
export const HALF_DAY_HOURS = 4.5; // 4:30 hours
export const ROWS_PER_PAGE = 15; // Pagination limit

export function calculateStatus(inTimes: string[], outTimes: string[], dateStr?: string): AttendanceStatus {
  let totalDuration = 0;
  let remarks = "Present";
  const status: string[] = [];

  // Calculate total duration from valid pairs
  for (let i = 0; i < Math.min(inTimes.length, outTimes.length); i++) {
    const inTime = inTimes[i];
    const outTime = outTimes[i];
    if (inTime && outTime) {
      const start = new Date(`2000-01-01T${inTime}`);
      const end = new Date(`2000-01-01T${outTime}`);
      const diffMs = end.getTime() - start.getTime();
      const hours = diffMs / (1000 * 60 * 60);
      totalDuration += hours;
    }
  }

  // Check if absent or Sunday
  if (totalDuration === 0 && inTimes.every(t => !t)) {
    // If it's Sunday, mark as 'S'
    if (dateStr) {
      const d = new Date(dateStr);
      if (d.getDay() === 0) return { status: "Sunday", remarks: "S", duration: "0" };
    }
    return { status: "Absent", remarks: "Absent", duration: "0" };
  }

  // Check Late (based on first IN)
  const firstIn = inTimes.find(t => t);
  if (firstIn && firstIn > IN_TIME_LIMIT) {
    status.push("Late");
  }

  // Check Half Day
  if (totalDuration < HALF_DAY_HOURS) {
    status.push("Half Day");
  }

  if (status.length > 0) remarks = status.join(" + ");
  return { status: "Present", remarks, duration: totalDuration.toFixed(2) };
}

export function getTodayDate(): string {
  return new Date().toISOString().split('T')[0];
}

export function getCurrentMonth(): string {
  return new Date().toISOString().slice(0, 7); // YYYY-MM
}

export function formatDate(): string {
  return new Date().toLocaleDateString();
}
