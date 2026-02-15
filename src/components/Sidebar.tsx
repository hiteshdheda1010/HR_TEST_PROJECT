import type { PageId } from '../types';

interface SidebarProps {
  currentPage: PageId;
  collapsed: boolean;
  onPageChange: (pageId: PageId) => void;
  onToggle: () => void;
}

interface NavItem {
  id: PageId;
  icon: string;
  label: string;
}

const navItems: NavItem[] = [
  { id: 'dashboard', icon: 'fa-solid fa-house', label: 'Dashboard' },
  { id: 'attendance', icon: 'fa-solid fa-calendar-check', label: 'Attendance' },
  { id: 'reports', icon: 'fa-solid fa-chart-pie', label: 'Reports' },
  { id: 'employees', icon: 'fa-solid fa-users', label: 'Employees' },
  { id: 'leave', icon: 'fa-solid fa-file-signature', label: 'Leave' },
  { id: 'import', icon: 'fa-solid fa-microchip', label: 'Device Settings' },
];

export function Sidebar({ currentPage, collapsed, onPageChange, onToggle }: SidebarProps) {
  return (
    <div className={`sidebar-container ${collapsed ? 'collapsed' : ''}`}>
      {/* Toggle Button */}
      <div className="toggle-btn" onClick={onToggle}>
        <i className={`fa-solid fa-chevron-${collapsed ? 'right' : 'left'}`}></i>
      </div>

      <div className="sidebar-title">
        {collapsed ? 'NG' : (
          <>
            Neelkanth Group
            <br />
            HR PANEL
          </>
        )}
      </div>

      {navItems.map((item) => (
        <div
          key={item.id}
          className={`nav-btn ${currentPage === item.id ? 'active' : ''}`}
          onClick={() => onPageChange(item.id)}
        >
          <a href="#" onClick={(e) => e.preventDefault()} role="button" aria-pressed={currentPage === item.id}>
            <i className={item.icon}></i>
            <span className="link-text">{item.label}</span>
          </a>
        </div>
      ))}
    </div>
  );
}
