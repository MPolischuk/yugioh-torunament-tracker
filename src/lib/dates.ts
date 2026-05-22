/** Formats a Postgres `date` (YYYY-MM-DD) for display. */
export function formatEventDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function todayDateInputValue(): string {
  return new Date().toISOString().slice(0, 10);
}
