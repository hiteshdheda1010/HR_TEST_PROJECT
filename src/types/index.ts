// --- TYPES ---

export interface Address {
  area?: string;
  locality?: string;
  city?: string;
  state?: string;
  pinCode?: string;
}

export interface Employee {
  id: string; // Employee Code
  name: string;
  department?: string;
  designation?: string;
  active: boolean;
  
  // Personal Information
  fatherName?: string;
  dob?: string;
  gender?: string;
  maritalStatus?: string;
  bloodGroup?: string;

  // Contact Information
  phone?: string;
  email?: string;
  currentAddress?: Address;
  permanentAddress?: Address;

  // Employment Details
  joinDate?: string;
  salary?: string;
  employeeType?: string; // Permanent, Contract, etc.
}

export interface AttendanceRecord {
  employee_id: string;
  date: string;
  inTimes: string[];
  outTimes: string[];
  remarks: string;
  manualRemarks?: string;
  isEdited?: boolean;
  duration: string;
  photo?: string; // optional data URL or path for proof (uploaded image)
}

export interface AttendanceStatus {
  status: string;
  remarks: string;
  duration: string;
}

export interface DeviceConfig {
  name: string;
  ip: string;
  serialNumber: string;
  commKey: string;
}

export interface LeaveRequest {
  id: string;
  employee_id: string;
  employee_name: string;
  startDate: string;
  endDate: string;
  type: 'Sick' | 'Casual' | 'Earned' | 'Other';
  reason: string;
  status: 'Pending' | 'Approved' | 'Rejected';
  appliedOn: string;
}

export type PageId = 'dashboard' | 'attendance' | 'employees' | 'reports' | 'import' | 'leave';
