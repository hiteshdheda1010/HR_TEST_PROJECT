import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import type { Employee, LeaveRequest } from '../types';
import { getTodayDate } from '../utils/attendance';

interface LeaveManagementProps {
  employees: Employee[];
  leaves: LeaveRequest[];
  onAddLeave: (leave: LeaveRequest) => void;
  onUpdateLeave: (leave: LeaveRequest) => void;
  onDeleteLeave: (id: string) => void;
}

export function LeaveManagement({ employees, leaves, onAddLeave, onUpdateLeave, onDeleteLeave }: LeaveManagementProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [empSearchTerm, setEmpSearchTerm] = useState('');
  const [isEmpDropdownOpen, setIsEmpDropdownOpen] = useState(false);
  const [editingLeave, setEditingLeave] = useState<LeaveRequest | null>(null);
  const [newLeave, setNewLeave] = useState<Partial<LeaveRequest>>({
    type: 'Sick',
    startDate: getTodayDate(),
    endDate: getTodayDate(),
    status: 'Pending'
  });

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

  const getLeaveBalance = (empId: string, excludeLeaveId?: string) => {
    const today = new Date();
    const currentMonth = today.getMonth() + 1; // 1-12
    const accrued = currentMonth * 2;
    
    const yearStart = `${today.getFullYear()}-01-01`;
    const used = leaves
      .filter(l => l.employee_id === empId && l.status === 'Approved' && l.startDate >= yearStart && l.id !== excludeLeaveId)
      .reduce((acc, l) => {
        const start = new Date(l.startDate);
        const end = new Date(l.endDate);
        const diff = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;
        return acc + diff;
      }, 0);
    
    return { accrued, used, balance: accrued - used };
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newLeave.employee_id || !newLeave.startDate || !newLeave.endDate) {
      alert('Please fill all required fields');
      return;
    }

    const balanceInfo = getLeaveBalance(newLeave.employee_id);
    const start = new Date(newLeave.startDate);
    const end = new Date(newLeave.endDate);
    const requestedDays = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;

    if (requestedDays > balanceInfo.balance) {
      if (!confirm(`Warning: Employee only has ${balanceInfo.balance} leaves left. This request is for ${requestedDays} days. Do you want to proceed anyway?`)) {
        return;
      }
    }

    const emp = employees.find(e => e.id === newLeave.employee_id);
    if (!emp) {
      alert('Employee not found');
      return;
    }

    const leave: LeaveRequest = {
      id: Date.now().toString(),
      employee_id: newLeave.employee_id,
      employee_name: emp.name,
      startDate: newLeave.startDate,
      endDate: newLeave.endDate,
      type: newLeave.type as any,
      reason: newLeave.reason || '',
      status: 'Approved', // Auto-approving for now as per user simplicity
      appliedOn: getTodayDate()
    };

    onAddLeave(leave);
    setIsModalOpen(false);
    disableModalMode();
    setEmpSearchTerm('');
    setIsEmpDropdownOpen(false);
    setNewLeave({
      type: 'Sick',
      startDate: getTodayDate(),
      endDate: getTodayDate(),
      status: 'Pending'
    });
  };

  const handleEditClick = (leave: LeaveRequest) => {
    setEditingLeave({...leave});
    setIsEditModalOpen(true);
    enableModalMode();
  };

  const handleUpdateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingLeave) {
      // Balance check for update
      if (editingLeave.status === 'Approved') {
        const balanceInfo = getLeaveBalance(editingLeave.employee_id, editingLeave.id);
        const start = new Date(editingLeave.startDate);
        const end = new Date(editingLeave.endDate);
        const requestedDays = Math.ceil((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1;

        if (requestedDays > balanceInfo.balance) {
          if (!confirm(`Warning: Employee only has ${balanceInfo.balance} leaves left. This updated request is for ${requestedDays} days. Do you want to proceed?`)) {
            return;
          }
        }
      }

      onUpdateLeave(editingLeave);
      setIsEditModalOpen(false);
      disableModalMode();
      setEditingLeave(null);
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Approved': return '#6eff85';
      case 'Rejected': return '#ff6b9d';
      default: return '#ffeb3b';
    }
  };

  const filteredLeaves = leaves.filter(l => {
    const search = searchTerm.toLowerCase();
    return (
      l.employee_id.toLowerCase().includes(search) ||
      l.employee_name.toLowerCase().includes(search) ||
      l.type.toLowerCase().includes(search) ||
      l.status.toLowerCase().includes(search)
    );
  });

  return (
    <div className="page-section active">
      <div className="glass-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', gap: '16px', flexWrap: 'wrap' }}>
          <h2 style={{ margin: 0 }}>Leave Management</h2>
          
          <div className="search-container" style={{ flex: '1', maxWidth: '350px' }}>
            <i className="fa-solid fa-magnifying-glass"></i>
            <input 
              type="text" 
              className="search-input"
              placeholder="Search ID, Name, Type..." 
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          <button 
            className="action-btn glow-export-btn btn-blue" 
            onClick={() => { 
              setIsModalOpen(true); 
              enableModalMode(); 
              setEmpSearchTerm('');
              setIsEmpDropdownOpen(false);
            }}
          >
            <span className="btn-icon"><i className="fa-solid fa-plus"></i></span>
            <span className="btn-label">Apply Leave</span>
          </button>
        </div>

        <table className="glass-table">
          <thead>
            <tr>
              <th>Emp. Code</th>
              <th>Name</th>
              <th>Type</th>
              <th>Duration</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredLeaves.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', color: '#888', padding: '20px' }}>No matching leave records found</td>
              </tr>
            ) : (
              filteredLeaves.map(leave => (
                <tr key={leave.id}>
                  <td>{leave.employee_id}</td>
                  <td>{leave.employee_name}</td>
                  <td>{leave.type}</td>
                  <td>{leave.startDate === leave.endDate ? leave.startDate : `${leave.startDate} to ${leave.endDate}`}</td>
                  <td>
                    <span style={{ 
                      color: getStatusColor(leave.status),
                      background: `${getStatusColor(leave.status)}22`,
                      padding: '4px 8px',
                      borderRadius: '4px',
                      fontSize: '12px',
                      fontWeight: 'bold'
                    }}>
                      {leave.status}
                    </span>
                  </td>
                  <td style={{ display: 'flex', gap: '8px' }}>
                    <button 
                      onClick={() => handleEditClick(leave)}
                      className="action-icon-btn edit"
                    >
                      <i className="fa-solid fa-pen-to-square"></i>
                      <span>Edit</span>
                    </button>
                    <button 
                      onClick={() => { if(confirm('Are you sure you want to delete this leave request?')) onDeleteLeave(leave.id); }}
                      className="action-icon-btn delete"
                    >
                      <i className="fa-solid fa-trash"></i>
                      <span>Delete</span>
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {isModalOpen && createPortal(
        <div className="modal-backdrop" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 9999, backdropFilter: 'blur(5px)' }}>
          <div style={{ position: 'absolute', inset: 0 }} onClick={() => { setIsModalOpen(false); disableModalMode(); setEmpSearchTerm(''); setIsEmpDropdownOpen(false); }}></div>
          <div className="glass-card" style={{ width: '400px', padding: '24px', position: 'relative', zIndex: 10000 }}>
            <h3 style={{ marginTop: 0, color: '#2db2ff' }}>Apply for Leave</h3>
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
              <div style={{ position: 'relative' }}>
                <label style={{ display: 'block', marginBottom: '5px', fontSize: '13px', color: '#aaa' }}>Select Employee</label>
                <div 
                  className="search-container" 
                  style={{ width: '100%', marginBottom: 0, cursor: 'pointer' }}
                  onClick={() => setIsEmpDropdownOpen(!isEmpDropdownOpen)}
                >
                  <i className="fa-solid fa-user" style={{ color: '#2db2ff' }}></i>
                  <input 
                    type="text" 
                    className="search-input"
                    placeholder="Search Employee..." 
                    value={empSearchTerm}
                    onChange={(e) => {
                      setEmpSearchTerm(e.target.value);
                      setIsEmpDropdownOpen(true);
                    }}
                    onFocus={() => setIsEmpDropdownOpen(true)}
                  />
                  <i className={`fa-solid fa-chevron-${isEmpDropdownOpen ? 'up' : 'down'}`} style={{ marginLeft: 'auto', fontSize: '12px', color: '#666' }}></i>
                </div>

                {isEmpDropdownOpen && (
                  <div style={{ 
                    position: 'absolute', 
                    top: '100%', 
                    left: 0, 
                    right: 0, 
                    background: '#1a1a1a', 
                    border: '1px solid #333', 
                    borderRadius: '4px', 
                    maxHeight: '200px', 
                    overflowY: 'auto', 
                    zIndex: 10001,
                    marginTop: '4px',
                    boxShadow: '0 4px 12px rgba(0,0,0,0.5)'
                  }}>
                    {employees
                      .filter(e => e.active && (
                        e.name.toLowerCase().includes(empSearchTerm.toLowerCase()) || 
                        e.id.toLowerCase().includes(empSearchTerm.toLowerCase())
                      ))
                      .map(emp => (
                        <div 
                          key={emp.id} 
                          style={{ 
                            padding: '10px 12px', 
                            cursor: 'pointer', 
                            borderBottom: '1px solid #222',
                            background: newLeave.employee_id === emp.id ? 'rgba(45,178,255,0.1)' : 'transparent',
                            color: newLeave.employee_id === emp.id ? '#2db2ff' : '#fff'
                          }}
                          onMouseEnter={(e) => e.currentTarget.style.background = 'rgba(255,255,255,0.05)'}
                          onMouseLeave={(e) => e.currentTarget.style.background = newLeave.employee_id === emp.id ? 'rgba(45,178,255,0.1)' : 'transparent'}
                          onClick={(e) => {
                            e.stopPropagation();
                            setNewLeave({...newLeave, employee_id: emp.id});
                            setEmpSearchTerm(`${emp.id} - ${emp.name}`);
                            setIsEmpDropdownOpen(false);
                          }}
                        >
                          <div style={{ fontWeight: 'bold', fontSize: '14px' }}>{emp.name}</div>
                          <div style={{ fontSize: '11px', color: '#777' }}>ID: {emp.id} | {emp.designation}</div>
                        </div>
                      ))}
                    {employees.filter(e => e.active && (
                      e.name.toLowerCase().includes(empSearchTerm.toLowerCase()) || 
                      e.id.toLowerCase().includes(empSearchTerm.toLowerCase())
                    )).length === 0 && (
                      <div style={{ padding: '15px', textAlign: 'center', color: '#666', fontSize: '13px' }}>
                        No employees found
                      </div>
                    )}
                  </div>
                )}

                {newLeave.employee_id && (
                  <div style={{ marginTop: '5px', fontSize: '12px', color: '#2db2ff', display: 'flex', justifyContent: 'space-between' }}>
                    <span>Selected: {employees.find(e => e.id === newLeave.employee_id)?.name}</span>
                    <span>Balance: {getLeaveBalance(newLeave.employee_id).balance} leaves</span>
                  </div>
                )}
              </div>
              
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '5px', fontSize: '13px', color: '#aaa' }}>Start Date</label>
                  <input 
                    type="date" 
                    value={newLeave.startDate} 
                    onChange={e => setNewLeave({...newLeave, startDate: e.target.value})}
                    style={{ width: '100%', padding: '8px', background: '#111', border: '1px solid #333', color: '#fff', borderRadius: '4px' }}
                    required
                  />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '5px', fontSize: '13px', color: '#aaa' }}>End Date</label>
                  <input 
                    type="date" 
                    value={newLeave.endDate} 
                    onChange={e => setNewLeave({...newLeave, endDate: e.target.value})}
                    style={{ width: '100%', padding: '8px', background: '#111', border: '1px solid #333', color: '#fff', borderRadius: '4px' }}
                    required
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', marginBottom: '5px', fontSize: '13px', color: '#aaa' }}>Leave Type</label>
                <select 
                  value={newLeave.type} 
                  onChange={e => setNewLeave({...newLeave, type: e.target.value as any})}
                  style={{ width: '100%', padding: '8px', background: '#111', border: '1px solid #333', color: '#fff', borderRadius: '4px' }}
                >
                  <option value="Sick">Sick Leave</option>
                  <option value="Casual">Casual Leave</option>
                  <option value="Earned">Earned Leave</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', marginBottom: '5px', fontSize: '13px', color: '#aaa' }}>Reason</label>
                <textarea 
                  value={newLeave.reason} 
                  onChange={e => setNewLeave({...newLeave, reason: e.target.value})}
                  style={{ width: '100%', padding: '8px', background: '#111', border: '1px solid #333', color: '#fff', borderRadius: '4px', minHeight: '60px' }}
                  placeholder="Optional reason..."
                />
              </div>

              <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
                <button type="button" className="modal-btn cancel" onClick={() => { setIsModalOpen(false); disableModalMode(); setEmpSearchTerm(''); setIsEmpDropdownOpen(false); }}>
                  <i className="fa-solid fa-xmark"></i>
                  Cancel
                </button>
                <button type="submit" className="modal-btn submit">
                  <i className="fa-solid fa-check"></i>
                  Submit Request
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {isEditModalOpen && editingLeave && createPortal(
        <div className="modal-backdrop" style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.85)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 9999, backdropFilter: 'blur(5px)' }}>
          <div style={{ position: 'absolute', inset: 0 }} onClick={() => { setIsEditModalOpen(false); disableModalMode(); }}></div>
          <div className="glass-card" style={{ width: '400px', padding: '24px', position: 'relative', zIndex: 10000 }}>
            <h3 style={{ marginTop: 0, color: '#2db2ff' }}>Edit Leave Request</h3>
            <form onSubmit={handleUpdateSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
              <div>
                <label style={{ display: 'block', marginBottom: '5px', fontSize: '13px', color: '#aaa' }}>Employee</label>
                <input 
                  type="text" 
                  value={`${editingLeave.employee_id} - ${editingLeave.employee_name}`}
                  disabled
                  style={{ width: '100%', padding: '8px', background: 'rgba(255,255,255,0.05)', border: '1px solid #333', color: '#888', borderRadius: '4px' }}
                />
              </div>
              
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', marginBottom: '5px', fontSize: '13px', color: '#aaa' }}>Start Date</label>
                  <input 
                    type="date" 
                    value={editingLeave.startDate} 
                    onChange={e => setEditingLeave({...editingLeave, startDate: e.target.value})}
                    style={{ width: '100%', padding: '8px', background: '#111', border: '1px solid #333', color: '#fff', borderRadius: '4px' }}
                    required
                  />
                </div>
                <div>
                  <label style={{ display: 'block', marginBottom: '5px', fontSize: '13px', color: '#aaa' }}>End Date</label>
                  <input 
                    type="date" 
                    value={editingLeave.endDate} 
                    onChange={e => setEditingLeave({...editingLeave, endDate: e.target.value})}
                    style={{ width: '100%', padding: '8px', background: '#111', border: '1px solid #333', color: '#fff', borderRadius: '4px' }}
                    required
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', marginBottom: '5px', fontSize: '13px', color: '#aaa' }}>Leave Type</label>
                <select 
                  value={editingLeave.type} 
                  onChange={e => setEditingLeave({...editingLeave, type: e.target.value as any})}
                  style={{ width: '100%', padding: '8px', background: '#111', border: '1px solid #333', color: '#fff', borderRadius: '4px' }}
                >
                  <option value="Sick">Sick Leave</option>
                  <option value="Casual">Casual Leave</option>
                  <option value="Earned">Earned Leave</option>
                  <option value="Other">Other</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', marginBottom: '5px', fontSize: '13px', color: '#aaa' }}>Status</label>
                <select 
                  value={editingLeave.status} 
                  onChange={e => setEditingLeave({...editingLeave, status: e.target.value as any})}
                  style={{ width: '100%', padding: '8px', background: '#111', border: '1px solid #333', color: '#fff', borderRadius: '4px' }}
                >
                  <option value="Pending">Pending</option>
                  <option value="Approved">Approved</option>
                  <option value="Rejected">Rejected</option>
                </select>
              </div>

              <div>
                <label style={{ display: 'block', marginBottom: '5px', fontSize: '13px', color: '#aaa' }}>Reason</label>
                <textarea 
                  value={editingLeave.reason} 
                  onChange={e => setEditingLeave({...editingLeave, reason: e.target.value})}
                  style={{ width: '100%', padding: '8px', background: '#111', border: '1px solid #333', color: '#fff', borderRadius: '4px', minHeight: '60px' }}
                />
              </div>

              <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
                <button type="button" className="modal-btn cancel" onClick={() => { setIsEditModalOpen(false); disableModalMode(); }}>
                  <i className="fa-solid fa-xmark"></i>
                  Cancel
                </button>
                <button type="submit" className="modal-btn submit">
                  <i className="fa-solid fa-floppy-disk"></i>
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
