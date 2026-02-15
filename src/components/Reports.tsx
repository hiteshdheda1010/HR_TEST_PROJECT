import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import type { AttendanceRecord, Employee, LeaveRequest } from '../types';
import { getCurrentMonth } from '../utils/attendance';
import { exportMonthlyAttendanceToXLSX } from '../utils/excel';

interface ReportsProps {
  employees: Employee[];
  attendance: AttendanceRecord[];
  leaves: LeaveRequest[];
}

export function Reports({ employees, attendance, leaves }: ReportsProps) {
  const [reportMonth, setReportMonth] = useState(getCurrentMonth());
  const [isMonthPickerOpen, setIsMonthPickerOpen] = useState(false);
  const [tempYear, setTempYear] = useState(parseInt(reportMonth.split('-')[0]));
  const [tempMonth, setTempMonth] = useState(parseInt(reportMonth.split('-')[1]) - 1);

  const months = [ 
    "January", "February", "March", "April", "May", "June", 
    "July", "August", "September", "October", "November", "December" 
  ];

  const handleMonthSelect = (index: number) => {
    setTempMonth(index);
  };

  const confirmMonthSelection = () => {
    const formattedMonth = `${tempYear}-${String(tempMonth + 1).padStart(2, '0')}`;
    setReportMonth(formattedMonth);
    setIsMonthPickerOpen(false);
  };

  const [modalOpen, setModalOpen] = useState(false);
  const [modalRecord, setModalRecord] = useState<AttendanceRecord | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  // Get days in month
  const [year, month] = reportMonth.split('-').map(Number);
  const daysInMonth = new Date(year, month, 0).getDate();
  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);

  // Get active employees sorted
  const allActiveEmployees = employees.filter(e => e.active).sort((a, b) => a.id.localeCompare(b.id));
  
  // Filter employees based on search query
  const filteredEmployees = searchQuery.trim() 
    ? allActiveEmployees.filter(e => 
        (e.id || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
        (e.name || '').toLowerCase().includes(searchQuery.toLowerCase())
      )
    : allActiveEmployees;

  // Pagination logic
  const totalPages = Math.ceil(filteredEmployees.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const activeEmployees = filteredEmployees.slice(startIndex, startIndex + itemsPerPage);

  // Reset to first page when search changes
  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery]);

  // Get attendance for a specific employee and date
  const getAttendanceStatus = (empId: string, day: number) => {
    const dateStr = `${reportMonth}-${String(day).padStart(2, '0')}`;
    
    // Check if on Leave
    const isOnLeave = leaves.some(l => 
      l.employee_id === empId && 
      l.status === 'Approved' &&
      dateStr >= l.startDate && 
      dateStr <= l.endDate
    );
    if (isOnLeave) return 'LV';

    const record = attendance.find(r => r.employee_id === empId && r.date === dateStr);
    
    // If no record, check if it's Sunday or Absent
    if (!record) {
      const date = new Date(dateStr);
      if (date.getDay() === 0) return 'S'; // Sunday
      return 'A'; // Absent
    }

    const remarks = record.remarks || '';
    if (remarks === 'PH') return 'PH';
    if (remarks === 'S') return 'S';
    if (remarks.includes('Half Day')) return 'HD';
    if (remarks.includes('Late')) return 'L';
    if (remarks.includes('Absent')) return 'A';
    return 'P'; // Present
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

  useEffect(() => {
    return () => {
      disableModalMode();
    };
  }, []);

  const openRecordModal = (empId: string, day: number) => {
    const dateStr = `${reportMonth}-${String(day).padStart(2, '0')}`;
    const record = attendance.find(r => r.employee_id === empId && r.date === dateStr);
    
    // Create a dummy record if none exists for 'A' status to show the date/employee
    if (!record) {
      setModalRecord({
        employee_id: empId,
        date: dateStr,
        inTimes: [],
        outTimes: [],
        remarks: 'Absent',
        duration: '0h 0m'
      });
      setPreviewUrl(null);
    } else {
      setModalRecord(record);
      setPreviewUrl((record as any).photo || null);
    }
    setModalOpen(true);
    enableModalMode();
  };

  const closeModal = () => {
    setModalOpen(false);
    setModalRecord(null);
    setPreviewUrl(null);
    setIsPreviewOpen(false);
    disableModalMode();
  };

  const handleExportClick = () => {
    handleExport();
  };

  const handleExport = () => {
    const filename = `attendance-report-${reportMonth}${searchQuery ? `-search-${searchQuery}` : ''}.xlsx`;
    exportMonthlyAttendanceToXLSX(filteredEmployees, attendance, leaves, reportMonth, filename);
  };

  // Get status color
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'P':
        return { bg: 'rgba(110,255,133,0.12)', text: '#6eff85', label: 'P' };
      case 'L':
        return { bg: 'rgba(255,235,59,0.12)', text: '#ffeb3b', label: 'L' };
      case 'HD':
        return { bg: 'rgba(224,86,253,0.12)', text: '#e056fd', label: 'HD' };
      case 'LV':
        return { bg: 'rgba(45,178,255,0.12)', text: '#2db2ff', label: 'LV' };
      case 'PH':
        return { bg: 'rgba(255,152,0,0.12)', text: '#ff9800', label: 'PH' };
      case 'S':
        return { bg: 'rgba(170,170,170,0.12)', text: '#aaa', label: 'S' };
      case 'A':
        return { bg: 'rgba(255,107,107,0.12)', text: '#ff6b6b', label: 'A' };
      default:
        return { bg: 'rgba(255,255,255,0.05)', text: '#aaa', label: status };
    }
  };

  // Calculate summary for employee
  const getEmployeeSummary = (empId: string) => {
    let presentCount = 0, lateCount = 0, hdCount = 0, absentCount = 0, leaveCount = 0, phCount = 0, sCount = 0;
    days.forEach(day => {
      const status = getAttendanceStatus(empId, day);
      if (status === 'P') presentCount++;
      else if (status === 'L') lateCount++;
      else if (status === 'HD') hdCount++;
      else if (status === 'LV') leaveCount++;
      else if (status === 'PH') phCount++;
      else if (status === 'S') sCount++;
      else if (status === 'A') absentCount++;
    });

    // Calculate Leave Balance (2 per month)
    const [year, month] = reportMonth.split('-').map(Number);
    const accruedLeaves = month * 2;
    
    // Total used leaves in the year up to the current month
    const yearStart = `${year}-01-01`;
    const monthEnd = `${reportMonth}-${daysInMonth}`;
    
    const usedLeaves = leaves
      .filter(l => l.employee_id === empId && l.status === 'Approved' && l.startDate >= yearStart && l.startDate <= monthEnd)
      .reduce((acc, l) => {
        const start = new Date(l.startDate);
        const end = new Date(l.endDate);
        const diff = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
        return acc + diff;
      }, 0);

    const balance = accruedLeaves - usedLeaves;

    return { presentCount, lateCount, hdCount, absentCount, leaveCount, phCount, sCount, accruedLeaves, balance };
  };

  return (
    <div className="page-section active">
      <div className="glass-card">
        <div style={{ marginBottom: '32px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '20px', flexWrap: 'wrap' }}>
            <h2 style={{ 
              margin: 0, 
              fontSize: '28px', 
              fontWeight: 800, 
              background: 'linear-gradient(135deg, #fff 0%, #aaa 100%)', 
              WebkitBackgroundClip: 'text', 
              WebkitTextFillColor: 'transparent',
              letterSpacing: '-1px'
            }}>
              Attendance Report
            </h2>
            
            <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
              <button 
                className="action-btn glow-export-btn btn-green"
                onClick={handleExportClick}
                style={{ 
                  height: '42px', 
                  padding: '0 24px',
                  borderRadius: '12px',
                  fontWeight: 800,
                  fontSize: '14px',
                  boxShadow: '0 10px 20px rgba(110, 255, 133, 0.15)'
                }}
              >
                <i className="fa-solid fa-file-excel" style={{ marginRight: '10px' }}></i>
                Export Excel Report
              </button>
            </div>
          </div>

          <div style={{ 
            display: 'flex', 
            gap: '16px', 
            alignItems: 'center', 
            background: 'rgba(255,255,255,0.03)',
            padding: '20px',
            borderRadius: '20px',
            border: '1px solid rgba(255,255,255,0.08)',
            flexWrap: 'wrap',
            boxShadow: 'inset 0 2px 10px rgba(0,0,0,0.2)'
          }}>
            {/* Search Input */}
            <div style={{ flex: '1', minWidth: '280px' }}>
              <div className="search-container" style={{ 
                maxWidth: 'none', 
                background: 'rgba(0,0,0,0.2)',
                border: '1px solid rgba(255,255,255,0.05)',
                padding: '0 16px',
                height: '46px'
              }}>
                <i className="fa-solid fa-magnifying-glass" style={{ color: '#2db2ff', fontSize: '16px' }}></i>
                <input
                  type="text"
                  className="search-input"
                  placeholder="Search by Employee ID or Name..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{ fontSize: '15px', fontWeight: 600, color: '#fff' }}
                />
                {searchQuery && (
                  <button 
                    onClick={() => setSearchQuery('')}
                    className="action-icon-btn"
                    style={{ width: '28px', height: '28px', background: 'rgba(255,255,255,0.05)' }}
                  >
                    <i className="fa-solid fa-xmark" style={{ fontSize: '14px' }}></i>
                  </button>
                )}
              </div>
            </div>

            {/* Month Selector */}
            <div style={{ width: '210px', position: 'relative' }}>
              <div 
                className="search-container" 
                style={{ 
                  maxWidth: 'none', 
                  cursor: 'pointer', 
                  background: 'rgba(45, 178, 255, 0.1)', 
                  border: '1px solid rgba(45, 178, 255, 0.3)',
                  transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
                  height: '40px',
                  padding: '0 12px',
                  boxShadow: isMonthPickerOpen ? '0 0 20px rgba(45,178,255,0.2)' : 'none'
                }}
                onClick={() => {
                  setTempYear(parseInt(reportMonth.split('-')[0]));
                  setTempMonth(parseInt(reportMonth.split('-')[1]) - 1);
                  setIsMonthPickerOpen(!isMonthPickerOpen);
                }}
              >
                <i className="fa-solid fa-calendar-days" style={{ color: '#2db2ff', fontSize: '16px' }}></i>
                <div style={{ 
                  padding: '0 10px', 
                  color: '#fff', 
                  fontWeight: 800, 
                  fontSize: '14px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flex: 1
                }}>
                  {months[parseInt(reportMonth.split('-')[1]) - 1]} {reportMonth.split('-')[0]}
                  <i className={`fa-solid fa-chevron-${isMonthPickerOpen ? 'up' : 'down'}`} style={{ fontSize: '11px', color: '#2db2ff', marginLeft: '6px' }}></i>
                </div>
              </div>

              {/* Custom Month Picker Dropdown */}
              {isMonthPickerOpen && (
                <>
                  <div 
                    style={{ position: 'fixed', inset: 0, zIndex: 999 }} 
                    onClick={() => setIsMonthPickerOpen(false)}
                  />
                  <div style={{ 
                    position: 'absolute', 
                    top: 'calc(100% + 8px)', 
                    right: 0, 
                    width: '300px', 
                    background: 'rgba(15, 15, 15, 0.98)',
                    backdropFilter: 'blur(30px)',
                    borderRadius: '20px', 
                    boxShadow: '0 20px 40px -12px rgba(0,0,0,0.8), 0 0 0 1px rgba(255,255,255,0.1)', 
                    zIndex: 1000,
                    overflow: 'hidden',
                    animation: 'fadeInScale 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)'
                  }}>
                    {/* Picker Header */}
                    <div style={{ 
                      background: 'linear-gradient(135deg, rgba(45, 178, 255, 0.1) 0%, rgba(0,0,0,0) 100%)', 
                      padding: '16px 20px', 
                      borderBottom: '1px solid rgba(255,255,255,0.08)'
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                        <h3 style={{ margin: 0, fontSize: '16px', fontWeight: 900, color: '#fff' }}>Select Month</h3>
                        <div style={{ 
                          background: 'rgba(45, 178, 255, 0.2)', 
                          color: '#2db2ff',
                          padding: '4px 10px', 
                          borderRadius: '8px', 
                          fontSize: '12px', 
                          fontWeight: 800
                        }}>
                          {tempYear}
                        </div>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px' }}>
                        <button 
                          onClick={(e) => { e.stopPropagation(); setTempYear(prev => prev - 1); }}
                          className="year-nav-btn"
                        >
                          <i className="fa-solid fa-chevron-left" style={{ fontSize: '12px' }}></i>
                        </button>
                        
                        <div style={{ 
                          flex: 1, 
                          textAlign: 'center', 
                          fontSize: '18px', 
                          fontWeight: 900, 
                          color: '#fff',
                          letterSpacing: '1px'
                        }}>
                          {tempYear}
                        </div>

                        <button 
                          onClick={(e) => { e.stopPropagation(); setTempYear(prev => prev + 1); }}
                          className="year-nav-btn"
                        >
                          <i className="fa-solid fa-chevron-right" style={{ fontSize: '12px' }}></i>
                        </button>
                      </div>
                    </div>

                    {/* Picker Grid */}
                    <div style={{ 
                      padding: '12px', 
                      display: 'grid', 
                      gridTemplateColumns: 'repeat(3, 1fr)', 
                      gap: '8px',
                      background: 'rgba(0,0,0,0.2)'
                    }}>
                      {months.map((month, index) => {
                        const isSelected = tempMonth === index;
                        const isToday = new Date().getMonth() === index && new Date().getFullYear() === tempYear;
                        return (
                          <div
                            key={month}
                            onClick={(e) => { e.stopPropagation(); handleMonthSelect(index); }}
                            className={`month-item ${isSelected ? 'selected' : ''}`}
                          >
                            {isToday && !isSelected && <div className="today-dot"></div>}
                            <span className="month-label-full">{month.substring(0, 3)}</span>
                          </div>
                        );
                      })}
                    </div>

                    {/* Picker Footer */}
                    <div style={{ 
                      padding: '12px 20px', 
                      background: 'rgba(255,255,255,0.02)', 
                      borderTop: '1px solid rgba(255,255,255,0.08)', 
                      display: 'flex', 
                      justifyContent: 'space-between', 
                      alignItems: 'center',
                      gap: '10px'
                    }}>
                      <button 
                        onClick={(e) => { 
                          e.stopPropagation(); 
                          const today = new Date();
                          setTempYear(today.getFullYear()); 
                          setTempMonth(today.getMonth());
                        }}
                        style={{ 
                          background: 'none', 
                          border: 'none', 
                          color: 'rgba(255,255,255,0.5)', 
                          fontSize: '11px', 
                          fontWeight: 700, 
                          cursor: 'pointer',
                          padding: '4px'
                        }}
                      >
                        Today
                      </button>
                      <button 
                        onClick={(e) => { e.stopPropagation(); confirmMonthSelection(); }}
                        className="modal-btn btn-primary"
                        style={{ 
                          flex: 1,
                          padding: '8px', 
                          borderRadius: '10px', 
                          fontSize: '13px', 
                          fontWeight: 800, 
                          height: '36px'
                        }}
                      >
                        Confirm
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Calendar Grid */}
        <div style={{ 
          overflowX: 'auto', 
          borderRadius: '16px', 
          border: '1px solid rgba(255,255,255,0.1)', 
          background: 'rgba(0,0,0,0.2)',
          boxShadow: 'inset 0 0 20px rgba(0,0,0,0.2)'
        }}>
          <table style={{
            width: '100%',
            borderCollapse: 'separate',
            borderSpacing: '1px',
            fontSize: '13px',
            minWidth: '1600px',
            background: 'rgba(255,255,255,0.02)'
          }}>
            <thead>
              <tr style={{ background: 'rgba(45,178,255,0.1)', borderBottom: '2px solid rgba(45,178,255,0.2)' }}>
                <th style={{ padding: '16px 12px', textAlign: 'left', fontWeight: 800, color: '#2db2ff', width: '100px', borderRight: '1px solid rgba(255,255,255,0.05)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>Code</th>
                <th style={{ padding: '16px 12px', textAlign: 'left', fontWeight: 800, color: '#2db2ff', width: '220px', borderRight: '1px solid rgba(255,255,255,0.05)', position: 'sticky', left: 0, background: '#1a1a1a', zIndex: 10, textTransform: 'uppercase', letterSpacing: '0.5px' }}>Employee Name</th>
                {days.map(day => (
                  <th key={day} style={{ padding: '16px 4px', textAlign: 'center', fontWeight: 800, color: '#fff', width: '42px', borderRight: '1px solid rgba(255,255,255,0.05)', fontSize: '11px' }}>
                    {day}
                  </th>
                ))}
                <th style={{ padding: '16px 10px', textAlign: 'center', fontWeight: 800, color: '#6eff85', width: '45px', textTransform: 'uppercase' }}>P</th>
                <th style={{ padding: '16px 10px', textAlign: 'center', fontWeight: 800, color: '#ffeb3b', width: '45px', textTransform: 'uppercase' }}>L</th>
                <th style={{ padding: '16px 10px', textAlign: 'center', fontWeight: 800, color: '#e056fd', width: '45px', textTransform: 'uppercase' }}>HD</th>
                <th style={{ padding: '16px 10px', textAlign: 'center', fontWeight: 800, color: '#2db2ff', width: '45px', textTransform: 'uppercase' }}>LV</th>
                <th style={{ padding: '16px 10px', textAlign: 'center', fontWeight: 800, color: '#ff6b6b', width: '45px', textTransform: 'uppercase' }}>A</th>
                <th style={{ padding: '16px 12px', textAlign: 'center', fontWeight: 800, color: '#2db2ff', width: '100px', textTransform: 'uppercase' }}>Balance</th>
              </tr>
            </thead>
            <tbody>
              {activeEmployees.map(emp => {
                const summary = getEmployeeSummary(emp.id);
                return (
                  <tr key={emp.id} style={{ background: 'rgba(255,255,255,0.01)', transition: 'all 0.2s' }} className="report-row-hover">
                    <td style={{ padding: '12px', color: 'rgba(255,255,255,0.6)', fontWeight: 600, borderRight: '1px solid rgba(255,255,255,0.05)' }}>{emp.id}</td>
                    <td style={{ 
                      padding: '12px', 
                      fontWeight: 700, 
                      color: '#fff', 
                      borderRight: '1px solid rgba(255,255,255,0.05)', 
                      position: 'sticky', 
                      left: 0, 
                      background: '#1a1a1a', 
                      zIndex: 10,
                      boxShadow: '5px 0 10px rgba(0,0,0,0.3)'
                    }}>
                      {emp.name}
                    </td>
                    {days.map(day => {
                      const status = getAttendanceStatus(emp.id, day);
                      const colors = getStatusColor(status);
                      return (
                        <td 
                          key={day} 
                          style={{ 
                            padding: '4px', 
                            textAlign: 'center', 
                            cursor: 'pointer',
                            borderRight: '1px solid rgba(255,255,255,0.03)',
                            transition: 'all 0.2s'
                          }}
                          className="calendar-cell-hover"
                          onClick={() => openRecordModal(emp.id, day)}
                        >
                          <div style={{
                            width: '32px',
                            height: '32px',
                            margin: '0 auto',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            borderRadius: '8px',
                            background: colors.bg,
                            color: colors.text,
                            fontWeight: 800,
                            fontSize: '11px',
                            border: `1px solid ${colors.text}20`,
                            transition: 'all 0.2s'
                          }}>
                            {colors.label}
                          </div>
                        </td>
                      );
                    })}
                    <td style={{ padding: '8px 10px', textAlign: 'center', color: '#6eff85', fontWeight: 800, fontSize: '14px', background: 'rgba(110,255,133,0.05)' }}>
                      {summary.presentCount}
                    </td>
                    <td style={{ padding: '8px 10px', textAlign: 'center', color: '#ffeb3b', fontWeight: 800, fontSize: '14px', background: 'rgba(255,235,59,0.05)' }}>
                      {summary.lateCount}
                    </td>
                    <td style={{ padding: '8px 10px', textAlign: 'center', color: '#e056fd', fontWeight: 800, fontSize: '14px', background: 'rgba(224,86,253,0.05)' }}>
                      {summary.hdCount}
                    </td>
                    <td style={{ padding: '8px 10px', textAlign: 'center', color: '#2db2ff', fontWeight: 800, fontSize: '14px', background: 'rgba(45,178,255,0.05)' }}>
                      {summary.leaveCount}
                    </td>
                    <td style={{ padding: '8px 10px', textAlign: 'center', color: '#ff6b6b', fontWeight: 800, fontSize: '14px', background: 'rgba(255,107,107,0.05)' }}>
                      {summary.absentCount}
                    </td>
                    <td style={{ padding: '8px 12px', textAlign: 'center', fontWeight: 800 }}>
                      <span style={{ 
                        padding: '4px 10px', 
                        borderRadius: '20px', 
                        background: summary.balance < 0 ? 'rgba(255,107,107,0.15)' : 'rgba(45,178,255,0.15)',
                        color: summary.balance < 0 ? '#ff6b6b' : '#2db2ff',
                        fontSize: '12px',
                        border: `1px solid ${summary.balance < 0 ? '#ff6b6b' : '#2db2ff'}30`
                      }}>
                        {summary.balance}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Modal: show when modalOpen */}
        {modalOpen && modalRecord && createPortal(
          <div className="modal-backdrop" style={{ 
            position: 'fixed', 
            inset: 0, 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'center', 
            zIndex: 9999,
            background: 'rgba(0,0,0,0.85)',
            backdropFilter: 'blur(8px)',
            animation: 'fadeIn 0.3s ease-out'
          }}>
            <div style={{ position: 'absolute', inset: 0 }} onClick={closeModal}></div>
            <div className="modal-dialog" style={{ 
              background: 'rgba(20, 20, 20, 0.95)', 
              borderRadius: '24px', 
              width: '95%',
              maxWidth: '600px', 
              zIndex: 10000, 
              boxShadow: '0 30px 60px rgba(0,0,0,0.8)',
              border: '1px solid rgba(255,255,255,0.1)',
              position: 'relative',
              overflow: 'hidden',
              animation: 'modalSlideUp 0.4s cubic-bezier(0.4, 0, 0.2, 1)',
              transform: isPreviewOpen ? 'scale(0.95)' : 'scale(1)',
              opacity: isPreviewOpen ? 0.3 : 1,
              transition: 'all 0.3s ease'
            }}>
              {/* Modal Header */}
              <div style={{ 
                padding: '24px 32px', 
                background: 'linear-gradient(to right, rgba(45,178,255,0.1), transparent)',
                borderBottom: '1px solid rgba(255,255,255,0.05)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}>
                <div>
                  <h3 style={{ margin: 0, color: '#fff', fontSize: '22px', fontWeight: 800, letterSpacing: '-0.5px' }}>Attendance Details</h3>
                  <div style={{ color: 'rgba(255,255,255,0.4)', fontSize: '13px', marginTop: '2px', fontWeight: 500 }}>
                    Viewing record for {modalRecord.date}
                  </div>
                </div>
                <button 
                  onClick={closeModal}
                  className="action-icon-btn"
                  style={{ width: '36px', height: '36px', background: 'rgba(255,255,255,0.05)' }}
                >
                  <i className="fa-solid fa-xmark"></i>
                </button>
              </div>

              <div style={{ padding: '32px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: '24px', marginBottom: '32px' }}>
                  <div style={{ background: 'rgba(255,255,255,0.03)', padding: '16px', borderRadius: '16px', border: '1px solid rgba(255,255,255,0.05)' }}>
                    <div style={{ color: 'rgba(255,255,255,0.4)', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '8px', fontWeight: 700 }}>Employee Info</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <div style={{ width: '40px', height: '40px', background: '#2db2ff20', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#2db2ff', fontWeight: 800 }}>
                        {modalRecord.employee_id.substring(0, 2)}
                      </div>
                      <div>
                        <div style={{ fontWeight: 800, fontSize: '16px', color: '#fff' }}>{employees.find(e => e.id === modalRecord.employee_id)?.name || 'Unknown'}</div>
                        <div style={{ fontSize: '13px', color: 'rgba(255,255,255,0.5)', fontWeight: 600 }}>ID: {modalRecord.employee_id}</div>
                      </div>
                    </div>
                  </div>
                  <div style={{ background: 'rgba(255,255,255,0.03)', padding: '16px', borderRadius: '16px', border: '1px solid rgba(255,255,255,0.05)', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center' }}>
                    <div style={{ color: 'rgba(255,255,255,0.4)', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '6px', fontWeight: 700 }}>Duration</div>
                    <div style={{ fontWeight: 800, fontSize: '20px', color: '#fff' }}>{modalRecord.duration || '0h 0m'}</div>
                  </div>
                </div>

                <div style={{ marginBottom: '32px' }}>
                  <div style={{ color: 'rgba(255,255,255,0.4)', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '12px', fontWeight: 700 }}>Attendance Status</div>
                  <div style={{ 
                    padding: '16px 20px', 
                    borderRadius: '16px', 
                    background: getStatusColor(getAttendanceStatus(modalRecord.employee_id, parseInt(modalRecord.date.split('-')[2]))).bg, 
                    border: '1px solid rgba(255,255,255,0.05)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px'
                  }}>
                    <div style={{ 
                      width: '12px', 
                      height: '12px', 
                      borderRadius: '50%', 
                      background: getStatusColor(getAttendanceStatus(modalRecord.employee_id, parseInt(modalRecord.date.split('-')[2]))).text,
                      boxShadow: `0 0 15px ${getStatusColor(getAttendanceStatus(modalRecord.employee_id, parseInt(modalRecord.date.split('-')[2]))).text}`
                    }}></div>
                    <span style={{ 
                      color: getStatusColor(getAttendanceStatus(modalRecord.employee_id, parseInt(modalRecord.date.split('-')[2]))).text, 
                      fontWeight: 800, 
                      fontSize: '16px',
                      letterSpacing: '0.5px'
                    }}>
                      {modalRecord.remarks || 'No Remarks'}
                    </span>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px', marginBottom: '32px' }}>
                  <div>
                    <div style={{ color: 'rgba(255,255,255,0.4)', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '12px', fontWeight: 700 }}>In Punches</div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                      {modalRecord.inTimes?.length > 0 ? modalRecord.inTimes.map((t, i) => (
                        <span key={i} style={{ padding: '6px 14px', background: 'rgba(110,255,133,0.1)', color: '#6eff85', borderRadius: '10px', fontSize: '13px', fontWeight: 700, border: '1px solid rgba(110,255,133,0.15)' }}>{t}</span>
                      )) : <span style={{ color: 'rgba(255,255,255,0.2)', fontSize: '13px', fontWeight: 600 }}>No entry</span>}
                    </div>
                  </div>
                  <div>
                    <div style={{ color: 'rgba(255,255,255,0.4)', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '12px', fontWeight: 700 }}>Out Punches</div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                      {modalRecord.outTimes?.length > 0 ? modalRecord.outTimes.map((t, i) => (
                        <span key={i} style={{ padding: '6px 14px', background: 'rgba(255,107,107,0.1)', color: '#ff6b6b', borderRadius: '10px', fontSize: '13px', fontWeight: 700, border: '1px solid rgba(255,107,107,0.15)' }}>{t}</span>
                      )) : <span style={{ color: 'rgba(255,255,255,0.2)', fontSize: '13px', fontWeight: 600 }}>No exit</span>}
                    </div>
                  </div>
                </div>

                <div style={{ marginBottom: '8px' }}>
                  <div style={{ color: 'rgba(255,255,255,0.4)', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: '12px', fontWeight: 700 }}>Verification Photo</div>
                  {previewUrl ? (
                    <div 
                      onClick={() => setIsPreviewOpen(true)}
                      style={{ 
                        cursor: 'pointer', 
                        position: 'relative', 
                        width: '100%', 
                        height: '240px', 
                        borderRadius: '20px', 
                        overflow: 'hidden', 
                        border: '1px solid rgba(255,255,255,0.1)',
                        background: 'rgba(0,0,0,0.4)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        transition: 'all 0.3s ease'
                      }}
                      className="photo-preview-container"
                    >
                      <img src={previewUrl} alt="proof" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
                      <div style={{ 
                        position: 'absolute', 
                        inset: 0, 
                        background: 'rgba(0,0,0,0.4)', 
                        display: 'flex', 
                        alignItems: 'center', 
                        justifyContent: 'center', 
                        opacity: 0, 
                        transition: 'opacity 0.2s' 
                      }} className="photo-overlay">
                        <span style={{ background: '#2db2ff', color: '#000', padding: '10px 20px', borderRadius: '24px', fontSize: '14px', fontWeight: 800, boxShadow: '0 10px 20px rgba(45,178,255,0.4)' }}>
                          <i className="fa-solid fa-magnifying-glass-plus" style={{ marginRight: '8px' }}></i>
                          VIEW FULL IMAGE
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div style={{ 
                      padding: '40px', 
                      background: 'rgba(255,255,255,0.02)', 
                      borderRadius: '20px', 
                      border: '1px dashed rgba(255,255,255,0.1)', 
                      textAlign: 'center',
                      color: 'rgba(255,255,255,0.2)',
                      fontSize: '14px',
                      fontWeight: 600
                    }}>
                      <i className="fa-solid fa-camera" style={{ fontSize: '24px', display: 'block', marginBottom: '12px', opacity: 0.5 }}></i>
                      No verification photo available
                    </div>
                  )}
                </div>
              </div>

              {/* Modal Footer */}
              <div style={{ 
                padding: '24px 32px', 
                background: 'rgba(255,255,255,0.02)', 
                borderTop: '1px solid rgba(255,255,255,0.05)',
                display: 'flex',
                justifyContent: 'flex-end'
              }}>
                <button 
                  onClick={closeModal}
                  className="modal-btn"
                  style={{ minWidth: '120px' }}
                >
                  Close
                </button>
              </div>
            </div>

            {/* Full Image Preview Modal */}
            {isPreviewOpen && previewUrl && (
              <div 
                onClick={() => setIsPreviewOpen(false)}
                style={{ 
                  position: 'fixed', 
                  inset: 0, 
                  background: 'rgba(0,0,0,0.95)', 
                  zIndex: 20000, 
                  display: 'flex', 
                  alignItems: 'center', 
                  justifyContent: 'center', 
                  cursor: 'zoom-out',
                  backdropFilter: 'blur(20px)',
                  animation: 'fadeIn 0.2s ease-out'
                }}
              >
                <img 
                  src={previewUrl} 
                  alt="Full proof" 
                  style={{ 
                    maxWidth: '90%', 
                    maxHeight: '90%', 
                    objectFit: 'contain', 
                    boxShadow: '0 0 100px rgba(0,0,0,1)',
                    borderRadius: '12px',
                    border: '2px solid rgba(255,255,255,0.1)',
                    animation: 'zoomIn 0.3s cubic-bezier(0.4, 0, 0.2, 1)'
                  }} 
                />
                <button 
                  style={{ 
                    position: 'absolute', 
                    top: '40px', 
                    right: '40px', 
                    background: 'rgba(255,255,255,0.1)',
                    border: 'none',
                    color: '#fff',
                    width: '50px',
                    height: '50px',
                    borderRadius: '50%',
                    fontSize: '24px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}
                >
                  <i className="fa-solid fa-xmark"></i>
                </button>
              </div>
            )}
          </div>,
          document.body
        )}

        {/* Pagination Controls */}
        {totalPages > 1 && (
          <div className="pagination-container">
            <button
              className="page-btn nav-btn"
              onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
              disabled={currentPage === 1}
            >
              Previous
            </button>

            <div style={{ display: 'flex', gap: '8px' }}>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => {
                // Show only current page, first, last, and neighbors if many pages
                if (
                  totalPages > 7 &&
                  page !== 1 &&
                  page !== totalPages &&
                  Math.abs(page - currentPage) > 1
                ) {
                  if (Math.abs(page - currentPage) === 2) return <span key={page} style={{ color: '#555', padding: '0 4px' }}>...</span>;
                  return null;
                }

                return (
                  <button
                    key={page}
                    className={`page-btn ${currentPage === page ? 'active' : ''}`}
                    onClick={() => setCurrentPage(page)}
                  >
                    {page}
                  </button>
                );
              })}
            </div>

            <button
              className="page-btn nav-btn"
              onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
              disabled={currentPage === totalPages}
            >
              Next
            </button>
          </div>
        )}

        {/* Legend */}
        <div style={{
          marginTop: '32px',
          padding: '24px',
          background: 'rgba(255,255,255,0.02)',
          borderRadius: '20px',
          border: '1px solid rgba(255,255,255,0.05)',
          display: 'flex',
          gap: '32px',
          flexWrap: 'wrap',
          alignItems: 'center'
        }}>
          <div style={{ color: 'rgba(255,255,255,0.4)', fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '1.5px', marginRight: '8px' }}>Legend:</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ width: 14, height: 14, background: 'rgba(110,255,133,0.15)', borderRadius: '4px', border: '1px solid #6eff85' }}></div>
            <span style={{ color: '#fff', fontWeight: 700, fontSize: '13px' }}>Present</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ width: 14, height: 14, background: 'rgba(255,235,59,0.15)', borderRadius: '4px', border: '1px solid #ffeb3b' }}></div>
            <span style={{ color: '#fff', fontWeight: 700, fontSize: '13px' }}>Late</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ width: 14, height: 14, background: 'rgba(224,86,253,0.15)', borderRadius: '4px', border: '1px solid #e056fd' }}></div>
            <span style={{ color: '#fff', fontWeight: 700, fontSize: '13px' }}>Half Day</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ width: 14, height: 14, background: 'rgba(255,107,107,0.15)', borderRadius: '4px', border: '1px solid #ff6b6b' }}></div>
            <span style={{ color: '#fff', fontWeight: 700, fontSize: '13px' }}>Absent</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ width: 14, height: 14, background: 'rgba(45,178,255,0.15)', borderRadius: '4px', border: '1px solid #2db2ff' }}></div>
            <span style={{ color: '#fff', fontWeight: 700, fontSize: '13px' }}>Leave</span>
          </div>
        </div>
      </div>
    </div>
  );
}
