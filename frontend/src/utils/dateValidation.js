export function getLocalDateStr(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function validateFutureDate(dateStr, label = 'appointment', maxDaysAhead = 365, timeStr = '') {
  const cleaned = String(dateStr || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(cleaned)) {
    return `Invalid ${label} date format. Please select a valid date (YYYY-MM-DD).`;
  }

  const [y, m, d] = cleaned.split('-').map(Number);
  const parsed = new Date(y, m - 1, d);
  if (
    parsed.getFullYear() !== y ||
    parsed.getMonth() !== m - 1 ||
    parsed.getDate() !== d
  ) {
    return `'${cleaned}' is not a valid calendar date. Please choose a real ${label} date.`;
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (parsed < today) {
    return `Please select a valid future ${label} date. Past dates are not allowed.`;
  }

  const maxDate = new Date(today);
  maxDate.setDate(maxDate.getDate() + maxDaysAhead);
  if (parsed > maxDate) {
    const maxStr = getLocalDateStr(maxDaysAhead);
    return `Please select a ${label} date within the next ${maxDaysAhead} days (up to ${maxStr}).`;
  }

  if (timeStr && parsed.getTime() === today.getTime()) {
    const match = String(timeStr).trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
    if (match) {
      let hours = parseInt(match[1], 10);
      const mins = parseInt(match[2], 10);
      const ampm = match[3].toUpperCase();
      if (ampm === 'PM' && hours !== 12) hours += 12;
      if (ampm === 'AM' && hours === 12) hours = 0;
      const slotDt = new Date(y, m - 1, d, hours, mins, 0, 0);
      if (slotDt <= new Date()) {
        return 'The selected time slot has already passed for today. Please choose a later time or a future date.';
      }
    }
  }

  return null;
}
