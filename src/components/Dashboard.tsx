import type { AttendanceRecord, Employee, LeaveRequest } from '../types';
import { formatDate, getTodayDate } from '../utils/attendance';

interface DashboardProps {
  employees: Employee[];
  attendance: AttendanceRecord[];
  leaves: LeaveRequest[];
}

export function Dashboard({ employees, attendance, leaves }: DashboardProps) {
  const today = getTodayDate();
  const todayRecords = attendance.filter((r) => r.date === today);
  const presentCount = todayRecords.filter(r => !['LV', 'PH', 'S', 'Absent'].includes(r.remarks)).length;
  const lateCount = todayRecords.filter((r) => r.remarks.includes('Late')).length;
  const halfDayCount = todayRecords.filter((r) => r.remarks.includes('Half Day')).length;
  const phToday = todayRecords.filter(r => r.remarks === 'PH').length;
  const isSunday = new Date(today).getDay() === 0;
  
  const onLeaveToday = leaves.filter(l => 
    l.status === 'Approved' && 
    today >= l.startDate && 
    today <= l.endDate
  ).length;

  return (
    <div className="page-section active">
      <div className="glass-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2>Today's Overview (<span>{formatDate()}</span>)</h2>
          <div style={{ display: 'flex', gap: '10px' }}>
            {phToday > 0 && <span className="status-badge status-holiday">Public Holiday (PH)</span>}
            {isSunday && <span className="status-badge status-sunday">Sunday (S)</span>}
          </div>
        </div>
        <div className="dashboard-stats">
          <div className="stat-box">
            <div>Total Employees</div>
            <div className="stat-number">{employees.length}</div>
          </div>
          <div className="stat-box">
            <div>Present Today</div>
            <div className="stat-number text-green">{presentCount}</div>
          </div>
          <div className="stat-box">
            <div>On Leave</div>
            <div className="stat-number" style={{ color: '#2db2ff' }}>{onLeaveToday}</div>
          </div>
          <div className="stat-box">
            <div>Late Arrivals</div>
            <div className="stat-number text-yellow">{lateCount}</div>
          </div>
          <div className="stat-box">
            <div>Half Days</div>
            <div className="stat-number text-red">{halfDayCount}</div>
          </div>
        </div>
      </div>

      <div className="glass-card">
        <h3>Quick Rules</h3>
        <ul style={{ marginLeft: '20px', lineHeight: 1.8, color: '#aaa' }}>
          <li><strong>Shift Start:</strong> 10:00 AM (Late if 10:01 AM)</li>
          <li><strong>Shift End:</strong> 07:00 PM (Early if 6:59 PM)</li>
          <li><strong>Half Day:</strong> Work duration less than 4 hours 30 mins</li>
        </ul>
      </div>
    </div>
  );
}
