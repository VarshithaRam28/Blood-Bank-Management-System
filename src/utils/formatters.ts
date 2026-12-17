export function formatDateIN(value: string | null | undefined): string {
  if (!value) return '—';
  const trimmed = value.trim();
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnlyMatch) {
    const [, y, m, d] = dateOnlyMatch;
    return `${d}-${m}-${y}`;
  }

  const normalized = trimmed.includes('T') ? trimmed : `${trimmed.replace(' ', 'T')}Z`;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return value;

  const parts = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).formatToParts(parsed);

  const day = parts.find((p) => p.type === 'day')?.value ?? '';
  const month = parts.find((p) => p.type === 'month')?.value ?? '';
  const year = parts.find((p) => p.type === 'year')?.value ?? '';
  return `${day}-${month}-${year}`;
}

export function formatDateTimeIST(value: string | null | undefined): string {
  if (!value) return '—';
  const trimmed = value.trim();
  const normalized = trimmed.includes('T')
    ? trimmed
    : trimmed.includes(' ')
    ? `${trimmed.replace(' ', 'T')}Z`
    : `${trimmed}T00:00:00Z`;
  const parsed = new Date(normalized);
  if (Number.isNaN(parsed.getTime())) return value;

  const datePart = formatDateIN(parsed.toISOString());
  const timePart = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })
    .format(parsed)
    .toUpperCase();

  return `${datePart}, ${timePart} IST`;
}

export function formatMonthIN(yyyyMm: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(yyyyMm.trim());
  if (!match) return yyyyMm;
  const [, y, m] = match;
  const d = new Date(Date.UTC(Number(y), Number(m) - 1, 1));
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function getTodayISTInput(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function validateIndianMobile(raw: string): { valid: boolean; formatted: string; error?: string } {
  const cleaned = raw.trim().replace(/[\s-]/g, '');
  let digits = '';
  if (cleaned.startsWith('+91')) {
    digits = cleaned.slice(3);
  } else if (cleaned.startsWith('91') && cleaned.length === 12) {
    digits = cleaned.slice(2);
  } else if (cleaned.length === 10) {
    digits = cleaned;
  } else {
    return {
      valid: false,
      formatted: raw,
      error: 'Enter a valid 10-digit Indian mobile number in +91 XXXXX XXXXX format.',
    };
  }

  if (!/^[6-9]\d{9}$/.test(digits)) {
    return {
      valid: false,
      formatted: raw,
      error: 'Indian mobile numbers must be 10 digits starting with 6, 7, 8, or 9.',
    };
  }

  return {
    valid: true,
    formatted: `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`,
  };
}

export function formatINR(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}
