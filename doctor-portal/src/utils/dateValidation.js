export function getLocalDateStr(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function validateFutureDate(dateStr, label = 'surgery', maxDaysAhead = 365) {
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

  return null;
}
