import { useRef, useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import type { Employee } from '../types';
import { ROWS_PER_PAGE } from '../utils/attendance';
import { exportEmployeesToXLSX, parseEmployeesFromXLSX } from '../utils/excel';
import { checkDuplicateEmployees, formatDuplicateMessage } from '../utils/duplicates';

interface EmployeesProps {
  employees: Employee[];
  onEditEmployee: (id: string, updatedData: Partial<Employee>) => void;
  onToggleEmployee: (id: string, active?: boolean) => void;
  onDeleteEmployee: (id: string) => void;
  onImportEmployees?: (newEmployees: Employee[], options: { duplicateHandling: 'skip' | 'update' }) => { added: number; updated: number; skipped: number; errors: string[] } | Promise<{ added: number; updated: number; skipped: number; errors: string[] }>;
}

export function Employees({ employees, onEditEmployee, onToggleEmployee, onDeleteEmployee, onImportEmployees }: EmployeesProps) {
  const [currentPage, setCurrentPage] = useState(1);
  const [searchTerm, setSearchTerm] = useState('');
  const [optimisticStatus, setOptimisticStatus] = useState<Record<string, boolean>>({});

  // Edit modal state
  const [editingEmp, setEditingEmp] = useState<Employee | null>(null);
  const [editForm, setEditForm] = useState<Partial<Employee>>({});
  const [activeTab, setActiveTab] = useState<'personal' | 'employment' | 'contact'>('personal');
  const editNameRef = useRef<HTMLInputElement | null>(null);

  // keep track of employees length to detect additions for pagination
  const [prevCount, setPrevCount] = useState(employees.length);

  // when employees length increases, jump to last page so new item is visible
  // Show all employees in the Manage view (both active and inactive). Inactive rows are styled faded.
  const filteredEmployees = employees.filter(emp => {
    const search = searchTerm.toLowerCase();
    return (
      emp.id.toLowerCase().includes(search) ||
      emp.name.toLowerCase().includes(search) ||
      (emp.department || '').toLowerCase().includes(search)
    );
  });

  const totalPages = Math.max(1, Math.ceil(filteredEmployees.length / ROWS_PER_PAGE));

  // update page when employees change (so new items show up immediately in the list)
  if (employees.length > prevCount) {
    setCurrentPage(totalPages);
  }
  if (employees.length !== prevCount) setPrevCount(employees.length);

  const startIndex = (currentPage - 1) * ROWS_PER_PAGE;
  const endIndex = startIndex + ROWS_PER_PAGE;
  const displayData = filteredEmployees.slice(startIndex, endIndex);






  // Import/Export state and helpers
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [showImportModal, setShowImportModal] = useState(false);
  const [parsedPreview, setParsedPreview] = useState<Employee[] | null>(null);
  const [parseErrors, setParseErrors] = useState<string[]>([]);
  const [importResult, setImportResult] = useState<{ added: number; updated: number; skipped: number; errors: string[] } | null>(null);
  // Note: duplicates are always skipped — duplicates will not be added or updated.

  const handleFileSelected = async (file?: File) => {
    if (!file) return;
    try {
      const { employees: parsed, errors } = await parseEmployeesFromXLSX(file);
      setParsedPreview(parsed);
      setParseErrors(errors);
      if ((errors || []).length > 0) {
        // show a concise alert so user notices parse problems
        alert('Parsing completed with warnings. See the import modal for details.');
      }
    } catch (err) {
      console.error('Failed to parse file', err);
      setParsedPreview(null);
      setParseErrors([String(err)]);
      alert('Failed to parse the Excel file. Make sure it is a valid .xlsx and matches the expected format.');
    }
  };

  const confirmImport = async () => {
    if (!parsedPreview) return;
    if (!onImportEmployees) {
      alert('No import handler available');
      return;
    }
    try {
      // Check for duplicates
      const duplicateResult = checkDuplicateEmployees(parsedPreview, employees);
      if (duplicateResult.hasDuplicates) {
        const msg = formatDuplicateMessage('employees', duplicateResult);
        alert(msg);
      }

      // Enforce skip behavior for duplicates — duplicates are not added or updated
      const res = await onImportEmployees(parsedPreview, { duplicateHandling: 'skip' });
      setImportResult(res as any);
      setParsedPreview(null);
      setParseErrors([]);
      setTimeout(() => {
        setShowImportModal(false);
        disableModalMode();
      }, 900);
    } catch (err) {
      setImportResult({ added: 0, updated: 0, skipped: 0, errors: ['Import failed'] });
    }
  };

  const openFilePicker = () => {
    if (fileInputRef.current) fileInputRef.current.click();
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

  const openImportModal = () => {
    setShowImportModal(true);
    setImportResult(null);
    setParsedPreview(null);
    setParseErrors([]);
    enableModalMode();
  };

  const closeImportModal = () => {
    setShowImportModal(false);
    disableModalMode();
  };

  const openEdit = (emp: Employee) => {
    setEditingEmp(emp);
    setEditForm({ ...emp });
    setActiveTab('personal');
    enableModalMode();
  };

  const saveEdit = () => {
    if (!editingEmp) return;
    if (!editForm.name?.trim()) { alert('Name is required'); return; }
    if (!editForm.department?.trim()) { alert('Department is required'); return; }

    onEditEmployee(editingEmp.id, editForm);
    setEditingEmp(null);
    disableModalMode();
  };

  const cancelEdit = () => {
    setEditingEmp(null);
    setEditForm({});
    disableModalMode();
  };

  const closeEdit = cancelEdit;

  const handleToggle = (id: string, currentActive: boolean) => {
    console.debug('[Employees] toggle clicked:', id, 'currentActive', currentActive);
    // Optimistically update UI so Activate reflects immediately
    const desired = !currentActive;
    setOptimisticStatus(prev => ({ ...prev, [id]: desired }));
    // Tell parent exactly what we want (avoid relying on parent's current state)
    onToggleEmployee(id, desired);
  };

  // When parent `employees` prop changes (real data arrived), clear optimistic statuses
  useEffect(() => {
    if (Object.keys(optimisticStatus).length > 0) setOptimisticStatus({});
  }, [employees]);

  // Cleanup: Ensure modal mode is disabled when component unmounts
  useEffect(() => {
    return () => {
      disableModalMode();
    };
  }, []);

  return (
    <div className="page-section active">
      <div className="glass-card" style={{ 
        pointerEvents: editingEmp || showImportModal ? 'none' : 'auto',
        filter: editingEmp || showImportModal ? 'blur(8px)' : 'none',
        transition: 'filter 0.3s ease'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px', gap: '16px', flexWrap: 'wrap' }}>
          <h2 style={{ margin: 0 }}>Manage Employees</h2>
          
          <div className="search-container" style={{ flex: '1', maxWidth: '350px' }}>
            <i className="fa-solid fa-magnifying-glass"></i>
            <input 
              type="text" 
              className="search-input"
              placeholder="Search Employee ID, Name..." 
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
            />
          </div>

          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <button id="export-btn" className="action-btn glow-export-btn btn-green" onClick={() => {
              const active = employees.filter(e => e.active !== false);
              exportEmployeesToXLSX(active, 'employees.xlsx');
            }} title="Export Data"><span className="btn-icon"><i className="fa-solid fa-file-export"></i></span> <span className="btn-label">Export Data</span></button>
            <button id="import-btn" className="action-btn glow-export-btn btn-blue" onClick={openImportModal} title="Import Data"><span className="btn-icon"><i className="fa-solid fa-file-import"></i></span> <span className="btn-label">Import Data</span></button>
          </div>
        </div>

        {/* Import Modal (hidden file input + modal) */}
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          style={{ display: 'none' }}
          onChange={e => handleFileSelected(e.target.files ? e.target.files[0] : undefined)}
        />

        {/* Import Modal */}
        {showImportModal && createPortal(
          <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Import Employees" style={{ 
            position: 'fixed', 
            inset: 0, 
            background: 'rgba(0,0,0,0.85)', 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'center', 
            zIndex: 9999,
            pointerEvents: 'auto'
          }}>
            <div style={{ position: 'absolute', inset: 0 }} onClick={closeImportModal}></div>
            <div className="modal-dialog" role="document" style={{ 
              background: '#111', 
              padding: '24px', 
              borderRadius: '16px', 
              width: '90%',
              maxWidth: '600px', 
              maxHeight: '80vh', 
              overflow: 'auto', 
              zIndex: 10000, 
              boxShadow: '0 20px 50px rgba(0,0,0,0.8)',
              border: '1px solid rgba(255,255,255,0.1)',
              position: 'relative',
              filter: 'none'
            }}>
              <h3 style={{ marginTop: 0 }}>Import Employees (.xlsx)</h3>

              <div style={{ marginBottom: '12px' }}>
                <button className="action-btn" onClick={openFilePicker}>Choose File</button>
                <span style={{ marginLeft: '12px', color: '#aaa' }}>{parsedPreview ? `${parsedPreview.length} rows parsed` : 'No file selected'}</span>
              </div>

              {parseErrors.length > 0 && (
                <div style={{ marginBottom: '12px', color: '#ffb3b3' }}>
                  <strong>Errors:</strong>
                  <ul>
                    {parseErrors.map((err, i) => <li key={i}>{err}</li>)}
                  </ul>
                </div>
              )}

              {parsedPreview && (
                <div style={{ marginBottom: '12px' }}>
                  <strong>Preview (first 10 rows):</strong>
                  <table className="glass-table" style={{ marginTop: '8px' }}>
                    <thead>
                      <tr>
                        <th>Emp. Code</th>
                        <th>Name</th>
                        <th>Department</th>
                      </tr>
                    </thead>
                    <tbody>
                      {parsedPreview.slice(0, 10).map(p => (
                        <tr key={p.id}>
                          <td>{p.id}</td>
                          <td>{p.name}</td>
                          <td>{p.department || 'Unassigned'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', marginTop: 8 }}>
                <button
                  className="modal-btn cancel"
                  style={{ maxWidth: '120px' }}
                  onClick={closeImportModal}
                >
                  <i className="fa-solid fa-xmark"></i>
                  Cancel
                </button>
                <button
                  className="modal-btn submit"
                  style={{ maxWidth: '250px' }}
                  onClick={confirmImport}
                  disabled={!parsedPreview}
                >
                  <i className="fa-solid fa-file-import"></i>
                  Import Data
                </button>
              </div>

              {importResult && (
                <div style={{ marginTop: '12px', color: '#cce8b3' }}>
                  <div>Added: {importResult.added}</div>
                  <div>Updated: {importResult.updated}</div>
                  <div>Skipped: {importResult.skipped}</div>
                  {importResult.errors.length > 0 && (
                    <div style={{ color: '#ffb3b3' }}>
                      <strong>Import Errors:</strong>
                      <ul>
                        {importResult.errors.map((e, i) => <li key={i}>{e}</li>)}
                      </ul>
                    </div>
                  )}
                </div>
              )}

            </div>
          </div>,
          document.body
        )}


        {/* Edit Employee Modal */}
        {editingEmp && createPortal(
          <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Edit Employee" style={{ 
            position: 'fixed', 
            inset: 0, 
            background: 'rgba(0,0,0,0.85)', 
            display: 'flex', 
            justifyContent: 'center', 
            alignItems: 'center', 
            zIndex: 9999, 
            pointerEvents: 'auto' 
          }}>
            <div style={{ position: 'absolute', inset: 0 }} onClick={closeEdit}></div>
            <div className="modal-dialog" role="document" style={{ 
              background: '#111', 
              padding: '0', 
              borderRadius: '16px', 
              width: '95%',
              maxWidth: '800px', 
              maxHeight: '90vh',
              overflow: 'hidden',
              zIndex: 10000,
              boxShadow: '0 20px 50px rgba(0,0,0,0.8)',
              border: '1px solid rgba(255,255,255,0.1)',
              position: 'relative',
              display: 'flex',
              flexDirection: 'column'
            }}>
              {/* Header */}
              <div style={{ padding: '20px 24px', borderBottom: '1px solid rgba(255,255,255,0.1)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0, color: '#2db2ff' }}>Edit Employee - {editingEmp.id}</h3>
                <button onClick={closeEdit} style={{ background: 'none', border: 'none', color: '#888', cursor: 'pointer', fontSize: '20px' }}>&times;</button>
              </div>

              {/* Tabs */}
              <div style={{ display: 'flex', background: 'rgba(255,255,255,0.03)', padding: '0 12px' }}>
                <button 
                  onClick={() => setActiveTab('personal')}
                  style={{ 
                    padding: '12px 20px', 
                    background: 'none', 
                    border: 'none', 
                    color: activeTab === 'personal' ? '#2db2ff' : '#888',
                    borderBottom: activeTab === 'personal' ? '2px solid #2db2ff' : '2px solid transparent',
                    cursor: 'pointer',
                    fontWeight: activeTab === 'personal' ? '600' : '400',
                    transition: '0.3s'
                  }}
                >
                  Personal Info
                </button>
                <button 
                  onClick={() => setActiveTab('employment')}
                  style={{ 
                    padding: '12px 20px', 
                    background: 'none', 
                    border: 'none', 
                    color: activeTab === 'employment' ? '#2db2ff' : '#888',
                    borderBottom: activeTab === 'employment' ? '2px solid #2db2ff' : '2px solid transparent',
                    cursor: 'pointer',
                    fontWeight: activeTab === 'employment' ? '600' : '400',
                    transition: '0.3s'
                  }}
                >
                  Employment
                </button>
                <button 
                  onClick={() => setActiveTab('contact')}
                  style={{ 
                    padding: '12px 20px', 
                    background: 'none', 
                    border: 'none', 
                    color: activeTab === 'contact' ? '#2db2ff' : '#888',
                    borderBottom: activeTab === 'contact' ? '2px solid #2db2ff' : '2px solid transparent',
                    cursor: 'pointer',
                    fontWeight: activeTab === 'contact' ? '600' : '400',
                    transition: '0.3s'
                  }}
                >
                  Contact Info
                </button>
              </div>

              {/* Content */}
              <div style={{ padding: '24px', overflowY: 'auto', flex: 1 }}>
                <div className="modal-form" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '20px' }}>
                  
                  {activeTab === 'personal' && (
                    <>
                      <div style={{ gridColumn: 'span 1' }}>
                        <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', color: '#aaa', fontWeight: 500 }}>Full Name *</label>
                        <input ref={editNameRef} type="text" value={editForm.name || ''} onChange={e => setEditForm({...editForm, name: e.target.value})} placeholder="Enter full name" style={{ width: '100%' }} />
                      </div>
                      <div style={{ gridColumn: 'span 1' }}>
                        <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', color: '#aaa', fontWeight: 500 }}>Father's Name</label>
                        <input type="text" value={editForm.fatherName || ''} onChange={e => setEditForm({...editForm, fatherName: e.target.value})} placeholder="Enter father's name" style={{ width: '100%' }} />
                      </div>
                      <div style={{ gridColumn: 'span 1' }}>
                        <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', color: '#aaa', fontWeight: 500 }}>Date of Birth</label>
                        <input type="date" value={editForm.dob || ''} onChange={e => setEditForm({...editForm, dob: e.target.value})} style={{ width: '100%' }} />
                      </div>
                      <div style={{ gridColumn: 'span 1' }}>
                        <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', color: '#aaa', fontWeight: 500 }}>Gender</label>
                        <select value={editForm.gender || ''} onChange={e => setEditForm({...editForm, gender: e.target.value})} style={{ width: '100%' }}>
                          <option value="">Select Gender</option>
                          <option value="Male">Male</option>
                          <option value="Female">Female</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>
                      <div style={{ gridColumn: 'span 1' }}>
                        <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', color: '#aaa', fontWeight: 500 }}>Marital Status</label>
                        <select value={editForm.maritalStatus || ''} onChange={e => setEditForm({...editForm, maritalStatus: e.target.value})} style={{ width: '100%' }}>
                          <option value="">Select Status</option>
                          <option value="Single">Single</option>
                          <option value="Married">Married</option>
                          <option value="Divorced">Divorced</option>
                          <option value="Widowed">Widowed</option>
                        </select>
                      </div>
                      <div style={{ gridColumn: 'span 1' }}>
                        <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', color: '#aaa', fontWeight: 500 }}>Blood Group</label>
                        <select value={editForm.bloodGroup || ''} onChange={e => setEditForm({...editForm, bloodGroup: e.target.value})} style={{ width: '100%' }}>
                          <option value="">Select Blood Group</option>
                          <option value="A+">A+</option>
                          <option value="A-">A-</option>
                          <option value="B+">B+</option>
                          <option value="B-">B-</option>
                          <option value="O+">O+</option>
                          <option value="O-">O-</option>
                          <option value="AB+">AB+</option>
                          <option value="AB-">AB-</option>
                        </select>
                      </div>
                    </>
                  )}

                  {activeTab === 'employment' && (
                    <>
                      <div style={{ gridColumn: 'span 1' }}>
                        <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', color: '#aaa', fontWeight: 500 }}>Department *</label>
                        <input type="text" value={editForm.department || ''} onChange={e => setEditForm({...editForm, department: e.target.value})} placeholder="Enter department" style={{ width: '100%' }} />
                      </div>
                      <div style={{ gridColumn: 'span 1' }}>
                        <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', color: '#aaa', fontWeight: 500 }}>Designation</label>
                        <input type="text" value={editForm.designation || ''} onChange={e => setEditForm({...editForm, designation: e.target.value})} placeholder="Enter designation" style={{ width: '100%' }} />
                      </div>
                      <div style={{ gridColumn: 'span 1' }}>
                        <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', color: '#aaa', fontWeight: 500 }}>Joining Date</label>
                        <input type="date" value={editForm.joinDate || ''} onChange={e => setEditForm({...editForm, joinDate: e.target.value})} style={{ width: '100%' }} />
                      </div>
                      <div style={{ gridColumn: 'span 1' }}>
                        <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', color: '#aaa', fontWeight: 500 }}>Employee Type</label>
                        <select value={editForm.employeeType || ''} onChange={e => setEditForm({...editForm, employeeType: e.target.value})} style={{ width: '100%' }}>
                          <option value="">Select Type</option>
                          <option value="Permanent">Permanent</option>
                          <option value="Contract">Contract</option>
                          <option value="Probation">Probation</option>
                          <option value="Trainee">Trainee</option>
                        </select>
                      </div>
                      <div style={{ gridColumn: 'span 1' }}>
                        <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', color: '#aaa', fontWeight: 500 }}>Monthly Salary</label>
                        <input type="number" value={editForm.salary || ''} onChange={e => setEditForm({...editForm, salary: e.target.value})} placeholder="Enter salary" style={{ width: '100%' }} />
                      </div>
                    </>
                  )}

                  {activeTab === 'contact' && (
                    <>
                      <div style={{ gridColumn: 'span 1' }}>
                        <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', color: '#aaa', fontWeight: 500 }}>Phone Number</label>
                        <input type="tel" value={editForm.phone || ''} onChange={e => setEditForm({...editForm, phone: e.target.value})} placeholder="Enter phone number" style={{ width: '100%' }} />
                      </div>
                      <div style={{ gridColumn: 'span 1' }}>
                        <label style={{ display: 'block', marginBottom: '6px', fontSize: '13px', color: '#aaa', fontWeight: 500 }}>Email Address</label>
                        <input type="email" value={editForm.email || ''} onChange={e => setEditForm({...editForm, email: e.target.value})} placeholder="Enter email" style={{ width: '100%' }} />
                      </div>

                      {/* Current Address */}
                      <div style={{ gridColumn: 'span 2', marginTop: '10px' }}>
                        <h4 style={{ margin: '0 0 10px 0', color: '#2db2ff', fontSize: '14px' }}>Current Address</h4>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                          <div style={{ gridColumn: 'span 2' }}>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '12px', color: '#aaa', fontWeight: 500 }}>Address (Area and Street)</label>
                            <input type="text" value={editForm.currentAddress?.area || ''} onChange={e => setEditForm({...editForm, currentAddress: {...(editForm.currentAddress || {}), area: e.target.value}})} placeholder="Area and Street" style={{ width: '100%' }} />
                          </div>
                          <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '12px', color: '#aaa', fontWeight: 500 }}>Locality</label>
                            <input type="text" value={editForm.currentAddress?.locality || ''} onChange={e => setEditForm({...editForm, currentAddress: {...(editForm.currentAddress || {}), locality: e.target.value}})} placeholder="Locality" style={{ width: '100%' }} />
                          </div>
                          <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '12px', color: '#aaa', fontWeight: 500 }}>City/District/Town</label>
                            <input type="text" value={editForm.currentAddress?.city || ''} onChange={e => setEditForm({...editForm, currentAddress: {...(editForm.currentAddress || {}), city: e.target.value}})} placeholder="City" style={{ width: '100%' }} />
                          </div>
                          <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '12px', color: '#aaa', fontWeight: 500 }}>State</label>
                            <input type="text" value={editForm.currentAddress?.state || ''} onChange={e => setEditForm({...editForm, currentAddress: {...(editForm.currentAddress || {}), state: e.target.value}})} placeholder="State" style={{ width: '100%' }} />
                          </div>
                          <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '12px', color: '#aaa', fontWeight: 500 }}>Pin Code</label>
                            <input type="text" value={editForm.currentAddress?.pinCode || ''} onChange={e => setEditForm({...editForm, currentAddress: {...(editForm.currentAddress || {}), pinCode: e.target.value}})} placeholder="Pin Code" style={{ width: '100%' }} />
                          </div>
                        </div>
                      </div>

                      {/* Permanent Address */}
                      <div style={{ gridColumn: 'span 2', marginTop: '15px', borderTop: '1px solid rgba(255,255,255,0.05)', paddingTop: '15px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                          <h4 style={{ margin: 0, color: '#2db2ff', fontSize: '14px' }}>Permanent Address</h4>
                          <button 
                            onClick={() => setEditForm({...editForm, permanentAddress: {...(editForm.currentAddress || {})}})}
                            style={{ 
                              background: 'rgba(45, 178, 255, 0.1)', 
                              border: '1px solid #2db2ff', 
                              color: '#2db2ff', 
                              fontSize: '11px', 
                              padding: '2px 8px', 
                              borderRadius: '4px', 
                              cursor: 'pointer' 
                            }}
                          >
                            Same as Current
                          </button>
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                          <div style={{ gridColumn: 'span 2' }}>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '12px', color: '#aaa', fontWeight: 500 }}>Address (Area and Street)</label>
                            <input type="text" value={editForm.permanentAddress?.area || ''} onChange={e => setEditForm({...editForm, permanentAddress: {...(editForm.permanentAddress || {}), area: e.target.value}})} placeholder="Area and Street" style={{ width: '100%' }} />
                          </div>
                          <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '12px', color: '#aaa', fontWeight: 500 }}>Locality</label>
                            <input type="text" value={editForm.permanentAddress?.locality || ''} onChange={e => setEditForm({...editForm, permanentAddress: {...(editForm.permanentAddress || {}), locality: e.target.value}})} placeholder="Locality" style={{ width: '100%' }} />
                          </div>
                          <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '12px', color: '#aaa', fontWeight: 500 }}>City/District/Town</label>
                            <input type="text" value={editForm.permanentAddress?.city || ''} onChange={e => setEditForm({...editForm, permanentAddress: {...(editForm.permanentAddress || {}), city: e.target.value}})} placeholder="City" style={{ width: '100%' }} />
                          </div>
                          <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '12px', color: '#aaa', fontWeight: 500 }}>State</label>
                            <input type="text" value={editForm.permanentAddress?.state || ''} onChange={e => setEditForm({...editForm, permanentAddress: {...(editForm.permanentAddress || {}), state: e.target.value}})} placeholder="State" style={{ width: '100%' }} />
                          </div>
                          <div>
                            <label style={{ display: 'block', marginBottom: '4px', fontSize: '12px', color: '#aaa', fontWeight: 500 }}>Pin Code</label>
                            <input type="text" value={editForm.permanentAddress?.pinCode || ''} onChange={e => setEditForm({...editForm, permanentAddress: {...(editForm.permanentAddress || {}), pinCode: e.target.value}})} placeholder="Pin Code" style={{ width: '100%' }} />
                          </div>
                        </div>
                      </div>
                    </>
                  )}

                </div>
              </div>

              {/* Footer */}
              <div style={{ padding: '20px 24px', borderTop: '1px solid rgba(255,255,255,0.1)', display: 'flex', gap: '12px', justifyContent: 'flex-end', background: 'rgba(255,255,255,0.02)' }}>
                <button className="modal-btn cancel" style={{ maxWidth: '120px' }} onClick={cancelEdit}>
                  <i className="fa-solid fa-xmark"></i>
                  Cancel
                </button>
                <button className="modal-btn submit" style={{ maxWidth: '160px' }} onClick={saveEdit}>
                  <i className="fa-solid fa-floppy-disk"></i>
                  Save Changes
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

        <table className="glass-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Emp. Code</th>
              <th>Name</th>
              <th>Department</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {employees.length === 0 ? (
              <tr>
                <td colSpan={4} style={{ textAlign: 'center', color: '#888' }}>
                  No employees added yet.
                </td>
              </tr>
            ) : (
              displayData.map((emp, i) => {
                const serial = startIndex + i + 1;
                const isActive = optimisticStatus[emp.id] !== undefined ? optimisticStatus[emp.id] : (emp.active !== false);
                return (
                  <tr key={emp.id} style={{ opacity: isActive ? 1 : 0.6, color: isActive ? undefined : '#888' }}>
                    <td>{serial}</td>
                    <td>{emp.id}</td>
                    <td>
                      {emp.name}
                      {!isActive && (
                        <span style={{ marginLeft: '8px', color: '#aaa', fontSize: '12px' }}>(Inactive)</span>
                      )}
                    </td>
                    <td>{emp.department || 'Unassigned'}</td>
                    <td style={{ display: 'flex', gap: '8px' }}>
                      <button
                        onClick={() => openEdit(emp)}
                        className="action-icon-btn edit"
                        title="Edit Employee"
                      >
                        <i className="fa-solid fa-pen-to-square"></i>
                        <span>Edit</span>
                      </button>
                      <button
                        onClick={() => handleToggle(emp.id, isActive)}
                        className={`action-icon-btn ${isActive ? 'warning' : 'success'}`}
                        title={isActive ? 'Deactivate Employee' : 'Activate Employee'}
                      >
                        <i className={`fa-solid ${isActive ? 'fa-user-slash' : 'fa-user-check'}`}></i>
                        <span>{isActive ? 'Deactivate' : 'Activate'}</span>
                      </button>
                      <button
                        onClick={() => {
                          if (confirm('Are you sure you want to permanently delete this employee?')) {
                            onDeleteEmployee(emp.id);
                          }
                        }}
                        className="action-icon-btn delete"
                        title="Delete Employee"
                      >
                        <i className="fa-solid fa-trash"></i>
                        <span>Delete</span>
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>

        {/* Pagination Controls */}
        {totalPages > 1 && (
          <div className="pagination-container">
            <button className="page-btn nav-btn" onClick={() => setCurrentPage(p => Math.max(1, p - 1))} disabled={currentPage === 1}>Previous</button>
            <div style={{ display: 'flex', gap: '8px' }}>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                <button
                  key={page}
                  className={`page-btn ${page === currentPage ? 'active' : ''}`}
                  onClick={() => setCurrentPage(page)}
                >
                  {page}
                </button>
              ))}
            </div>
            <button className="page-btn nav-btn" onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))} disabled={currentPage === totalPages}>Next</button>
          </div>
        )}
        <div style={{ textAlign: 'center', fontSize: '12px', color: '#aaa', marginTop: '5px' }}>
          Showing 15 employees per page
        </div>
      </div>
    </div>
  );
}
