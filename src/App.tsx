import { useState } from 'react';
import './App.css';
import { useLocalStorage } from './hooks/useLocalStorage';
import type { Employee, AttendanceRecord, PageId, LeaveRequest } from './types';
import { Sidebar } from './components/Sidebar';
import { formatName, formatDepartment } from './utils/format';
import { Dashboard } from './components/Dashboard';
import { Attendance } from './components/Attendance';
import { Employees } from './components/Employees';
import { Reports } from './components/Reports';
import { DataTools } from './components/DataTools';
import { LeaveManagement } from './components/LeaveManagement';

function App() {
  const [currentPage, setCurrentPage] = useState<PageId>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [employees, setEmployees] = useLocalStorage<Employee[]>('ams_employees', []);
  const [attendance, setAttendance] = useLocalStorage<AttendanceRecord[]>('ams_attendance', []);
  const [leaves, setLeaves] = useLocalStorage<LeaveRequest[]>('ams_leaves', []);

  const toggleSidebar = () => {
    setSidebarCollapsed(!sidebarCollapsed);
  };

  const handleAddLeave = (leave: LeaveRequest) => {
    setLeaves(prev => [...prev, leave]);
  };

  const handleUpdateLeave = (updated: LeaveRequest) => {
    setLeaves(prev => prev.map(l => l.id === updated.id ? updated : l));
  };

  const handleDeleteLeave = (id: string) => {
    setLeaves(prev => prev.filter(l => l.id !== id));
  };

  const handleAddAttendance = (record: AttendanceRecord) => {
    // Replace existing record for the same employee & date to avoid duplicates.
    setAttendance(prev => {
      const filtered = prev.filter((r) => !(r.employee_id === record.employee_id && r.date === record.date));
      return [...filtered, record];
    });
  };

  const handleUpdateAttendance = (updated: AttendanceRecord) => {
    setAttendance(prev => prev.map(r => (r.employee_id === updated.employee_id && r.date === updated.date ? updated : r)));
  };

  const handleDeleteAttendance = (employee_id: string, date: string) => {
    setAttendance(prev => prev.filter(r => !(r.employee_id === employee_id && r.date === date)));
  };


  const handleEditEmployee = (id: string, updatedData: Partial<Employee>) => {
    // Ensure formatting to system rules for name and department if they exist in updatedData
    if (updatedData.name) updatedData.name = formatName(updatedData.name);
    if (updatedData.department) updatedData.department = formatDepartment(updatedData.department);

    setEmployees(
      employees.map((emp) =>
        emp.id === id ? { ...emp, ...updatedData } : emp
      )
    );
  };

  const handleToggleEmployee = (id: string, active?: boolean) => {
    console.debug('[App] toggle handler invoked for:', id, 'requestedActive:', active);
    const updated = employees.map((emp) => {
      if (emp.id !== id) return emp;
      // If caller specified desired active state, use it. Otherwise toggle.
      const newActive = typeof active === 'boolean' ? active : !emp.active;
      return { ...emp, active: newActive };
    });
    setEmployees(updated);
    console.debug('[App] employees after toggle:', updated);
  };

  const handleDeleteEmployee = (id: string) => {
    // Permanent delete: remove employee record from DB. Do NOT delete attendance records (keep history).
    setEmployees(employees.filter((emp) => emp.id !== id));
  };

  const handleImportEmployees = (newEmployees: Employee[], _options: { duplicateHandling?: 'skip' | 'update' } = {}) => {
    // Enforce skip-only duplicate policy: duplicates will not be added or updated.
    const errors: string[] = [];
    let added = 0, updated = 0, skipped = 0;

    setEmployees(prev => {
      const existingById = new Set(prev.map(e => e.id));
      const merged = [...prev];
      for (const neRaw of newEmployees) {
        // Normalize incoming data first (format name/department)
        const ne = { ...neRaw, name: formatName(neRaw.name), department: formatDepartment(neRaw.department as string) };
        const id = ne.id;
        if (existingById.has(id)) {
          // Skip duplicates (do not update existing records)
          skipped++;
        } else {
          merged.push({ ...ne, active: true, department: ne.department || 'Unassigned' });
          existingById.add(id);
          added++;
        }
      }
      return merged;
    });

    return { added, updated, skipped, errors };
  };

  const renderPage = () => {
    switch (currentPage) {
      case 'dashboard':
        return <Dashboard employees={employees} attendance={attendance} leaves={leaves} />;
      case 'attendance':
        return (
          <Attendance
            employees={employees}
            attendance={attendance}
            onAddAttendance={handleAddAttendance}
            onUpdateAttendance={handleUpdateAttendance}
            onDeleteAttendance={handleDeleteAttendance}
          />
        );
      case 'employees':
        return (
          <Employees
            employees={employees}
            onEditEmployee={handleEditEmployee}
            onToggleEmployee={handleToggleEmployee}
            onDeleteEmployee={handleDeleteEmployee}
            onImportEmployees={handleImportEmployees}
          />
        );
      case 'reports':
        return <Reports employees={employees} attendance={attendance} leaves={leaves} />;
      case 'leave':
        return (
          <LeaveManagement 
            employees={employees} 
            leaves={leaves} 
            onAddLeave={handleAddLeave}
            onUpdateLeave={handleUpdateLeave}
            onDeleteLeave={handleDeleteLeave}
          />
        );
      case 'import':
        return <DataTools />;
      default:
        return <Dashboard employees={employees} attendance={attendance} leaves={leaves} />;
    }
  };

  return (
    <>
      <Sidebar
        currentPage={currentPage}
        collapsed={sidebarCollapsed}
        onPageChange={setCurrentPage}
        onToggle={toggleSidebar}
      />
      <div className={`main-content ${sidebarCollapsed ? 'expanded' : ''}`}>
        {renderPage()}
      </div>
    </>
  );
}

export default App;

