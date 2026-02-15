import { useState } from 'react';

interface DateRangePickerProps {
  startDate: string; // ISO format YYYY-MM-DD
  endDate: string;   // ISO format YYYY-MM-DD
  onStartDateChange: (date: string) => void;
  onEndDateChange: (date: string) => void;
  maxDate?: string;  // ISO format
  minDate?: string;  // ISO format
}

export function DateRangePicker({
  startDate,
  endDate,
  onStartDateChange,
  onEndDateChange,
  maxDate,
  minDate
}: DateRangePickerProps) {
  const [showCalendar, setShowCalendar] = useState(false);
  const [currentMonth, setCurrentMonth] = useState(new Date(startDate || new Date()));
  const [selectingStart, setSelectingStart] = useState(true); // true for start, false for end

  const getDaysInMonth = (date: Date) => {
    return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  };

  const getFirstDayOfMonth = (date: Date) => {
    return new Date(date.getFullYear(), date.getMonth(), 1).getDay();
  };

  const formatDate = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const isDateInRange = (dateStr: string): boolean => {
    if (!startDate || !endDate) return false;
    const start = new Date(startDate);
    const end = new Date(endDate);
    const date = new Date(dateStr);
    return date >= start && date <= end;
  };

  const handleDateClick = (day: number) => {
    const date = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), day);
    const dateStr = formatDate(date);

    // Check bounds
    if (minDate && dateStr < minDate) return;
    if (maxDate && dateStr > maxDate) return;

    if (selectingStart) {
      onStartDateChange(dateStr);
      onEndDateChange(dateStr); // Sync end date with start date immediately
      setSelectingStart(false);
    } else {
      const start = new Date(startDate);
      const selected = new Date(dateStr);
      if (selected < start) {
        // If selected end is before start, it becomes the new start
        onStartDateChange(dateStr);
        onEndDateChange(dateStr);
        setSelectingStart(false);
      } else {
        onEndDateChange(dateStr);
        setShowCalendar(false);
        setSelectingStart(true); // Reset for next open
      }
    }
  };

  const handleQuickSelect = (type: 'today' | 'yesterday' | 'thisMonth') => {
    const today = new Date();
    const todayStr = formatDate(today);
    
    if (type === 'today') {
      onStartDateChange(todayStr);
      onEndDateChange(todayStr);
    } else if (type === 'yesterday') {
      const yesterday = new Date();
      yesterday.setDate(today.getDate() - 1);
      const yestStr = formatDate(yesterday);
      onStartDateChange(yestStr);
      onEndDateChange(yestStr);
    } else if (type === 'thisMonth') {
      const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
      onStartDateChange(formatDate(firstDay));
      onEndDateChange(todayStr);
    }
    setShowCalendar(false);
    setSelectingStart(true);
  };

  const handlePrevMonth = () => {
    setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1));
  };

  const handleNextMonth = () => {
    setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1));
  };

  const monthName = currentMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  const daysInMonth = getDaysInMonth(currentMonth);
  const firstDay = getFirstDayOfMonth(currentMonth);
  const days = [];

  // Empty cells for days before month starts
  for (let i = 0; i < firstDay; i++) {
    days.push(null);
  }

  // Days of month
  for (let d = 1; d <= daysInMonth; d++) {
    days.push(d);
  }

  const formatDisplayDate = (iso: string) => {
    if (!iso) return '';
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
    if (m) return `${m[3]}-${m[2]}-${m[1]}`;
    return iso;
  };

  const quickBtnStyle: React.CSSProperties = {
    background: 'rgba(255,255,255,0.05)',
    border: '1px solid rgba(255,255,255,0.1)',
    color: '#ccc',
    padding: '6px 10px',
    borderRadius: 8,
    fontSize: 12,
    cursor: 'pointer',
    transition: 'all 0.2s ease',
    flex: 1
  };

  return (
    <div style={{ position: 'relative', display: 'inline-block' }}>
      <div
        onClick={() => setShowCalendar(!showCalendar)}
        style={{
          padding: '12px 16px',
          borderRadius: 12,
          border: '1px solid rgba(255,255,255,0.15)',
          background: 'rgba(255,255,255,0.05)',
          color: '#fff',
          cursor: 'pointer',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          userSelect: 'none',
          fontSize: 14,
          fontWeight: 500,
          backdropFilter: 'blur(10px)',
          transition: 'all 0.3s ease',
          boxShadow: '0 4px 15px rgba(0,0,0,0.2)'
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.background = 'rgba(255,255,255,0.08)';
          e.currentTarget.style.borderColor = 'rgba(45,178,255,0.3)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = 'rgba(255,255,255,0.05)';
          e.currentTarget.style.borderColor = 'rgba(255,255,255,0.15)';
        }}
      >
        <span style={{ fontSize: 16 }}>📅</span>
        <span>
          {startDate ? formatDisplayDate(startDate) : 'Start'} 
          {endDate && endDate !== startDate ? ` → ${formatDisplayDate(endDate)}` : ''}
        </span>
      </div>

      {showCalendar && (
        <div
          style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            marginTop: 12,
            background: 'rgba(20,20,30,0.95)',
            border: '1px solid rgba(255,255,255,0.12)',
            borderRadius: 16,
            padding: 20,
            zIndex: 1000,
            boxShadow: '0 20px 60px rgba(0,0,0,0.5)',
            backdropFilter: 'blur(20px)',
            minWidth: 320,
            WebkitBackdropFilter: 'blur(20px)'
          }}
        >
          {/* Quick Select Buttons */}
          <div style={{ display: 'flex', gap: 8, marginBottom: 16, justifyContent: 'center' }}>
            <button onClick={() => handleQuickSelect('today')} style={quickBtnStyle}>Today</button>
            <button onClick={() => handleQuickSelect('yesterday')} style={quickBtnStyle}>Yesterday</button>
            <button onClick={() => handleQuickSelect('thisMonth')} style={quickBtnStyle}>This Month</button>
          </div>

          {/* Info text */}
          <div style={{ textAlign: 'center', marginBottom: 14, fontSize: 12, color: '#aaa', fontWeight: 500, letterSpacing: 0.5 }}>
            {selectingStart ? '📍 Select Start Date' : '📍 Select End Date'}
          </div>

          {/* Month/Year header */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 18,
              paddingBottom: 12,
              borderBottom: '1px solid rgba(255,255,255,0.08)'
            }}
          >
            <button
              onClick={handlePrevMonth}
              style={{
                background: 'rgba(45,178,255,0.1)',
                border: '1px solid rgba(45,178,255,0.2)',
                color: '#2db2ff',
                cursor: 'pointer',
                fontSize: 16,
                padding: '6px 10px',
                borderRadius: 8,
                transition: 'all 0.2s ease'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = 'rgba(45,178,255,0.2)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'rgba(45,178,255,0.1)';
              }}
            >
              ◀
            </button>
            <div style={{ fontSize: 15, fontWeight: 600, color: '#fff', letterSpacing: 0.5 }}>{monthName}</div>
            <button
              onClick={handleNextMonth}
              style={{
                background: 'rgba(45,178,255,0.1)',
                border: '1px solid rgba(45,178,255,0.2)',
                color: '#2db2ff',
                cursor: 'pointer',
                fontSize: 16,
                padding: '6px 10px',
                borderRadius: 8,
                transition: 'all 0.2s ease'
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = 'rgba(45,178,255,0.2)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'rgba(45,178,255,0.1)';
              }}
            >
              ▶
            </button>
          </div>

          {/* Weekday headers */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(7, 1fr)',
              gap: 4,
              marginBottom: 10
            }}
          >
            {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
              <div
                key={day}
                style={{
                  textAlign: 'center',
                  fontSize: 12,
                  color: '#888',
                  fontWeight: 700,
                  padding: '6px 0',
                  letterSpacing: 0.5,
                  textTransform: 'uppercase'
                }}
              >
                {day}
              </div>
            ))}
          </div>

          {/* Calendar grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(7, 1fr)',
              gap: 6,
              marginBottom: 14
            }}
          >
            {days.map((day, idx) => {
              if (day === null) {
                return (
                  <div key={`empty-${idx}`} style={{ padding: '8px 0' }} />
                );
              }

              const date = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), day);
              const dateStr = formatDate(date);
              const isStart = dateStr === startDate;
              const isEnd = dateStr === endDate;
              const inRange = isDateInRange(dateStr);
              const isDisabled = (minDate && dateStr < minDate) || (maxDate && dateStr > maxDate);

              return (
                <button
                  key={day}
                  onClick={() => !isDisabled && handleDateClick(day)}
                  style={{
                    padding: '8px 0',
                    borderRadius: 8,
                    border: isStart || isEnd ? '2px solid #2db2ff' : inRange ? '1px solid rgba(45,178,255,0.2)' : '1px solid transparent',
                    background:
                      isStart || isEnd
                        ? 'rgba(45,178,255,0.5)'
                        : inRange
                        ? 'rgba(45,178,255,0.12)'
                        : 'transparent',
                    color: isDisabled ? '#555' : '#fff',
                    cursor: isDisabled ? 'default' : 'pointer',
                    fontSize: 13,
                    fontWeight: isStart || isEnd ? 700 : 500,
                    opacity: isDisabled ? 0.3 : 1,
                    transition: 'all 0.2s ease'
                  }}
                  onMouseEnter={(e) => {
                    if (!isDisabled && !isStart && !isEnd) {
                      e.currentTarget.style.background = 'rgba(255,255,255,0.08)';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!isDisabled && !isStart && !isEnd) {
                      e.currentTarget.style.background = inRange ? 'rgba(45,178,255,0.12)' : 'transparent';
                    }
                  }}
                >
                  {day}
                </button>
              );
            })}
          </div>

          {/* Close button */}
          <button
            onClick={() => setShowCalendar(false)}
            style={{
              width: '100%',
              padding: '10px',
              borderRadius: 10,
              border: '1px solid rgba(255,255,255,0.12)',
              background: 'rgba(255,255,255,0.05)',
              color: '#fff',
              cursor: 'pointer',
              fontSize: 13,
              fontWeight: 600,
              transition: 'all 0.2s ease',
              letterSpacing: 0.5
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.background = 'rgba(255,255,255,0.08)';
              e.currentTarget.style.borderColor = 'rgba(255,255,255,0.2)';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.background = 'rgba(255,255,255,0.05)';
              e.currentTarget.style.borderColor = 'rgba(255,255,255,0.12)';
            }}
          >
            Close Calendar
          </button>
        </div>
      )}
    </div>
  );
}
