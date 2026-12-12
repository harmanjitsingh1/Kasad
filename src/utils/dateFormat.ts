function toValidDate(iso?: string | null): Date | null {
  if (!iso) return null;
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function isSameCalendarDay(isoA: string, isoB: string): boolean {
  const a = toValidDate(isoA);
  const b = toValidDate(isoB);
  if (!a || !b) return false;
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function getDayDifference(date: Date, now: Date): number {
  const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const startOfNow = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((startOfNow.getTime() - startOfDate.getTime()) / (1000 * 60 * 60 * 24));
}

export function formatMessageTime(iso: string): string {
  const date = toValidDate(iso);
  if (!date) return '';
  return date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function formatConversationTime(iso?: string | null): string {
  const date = toValidDate(iso);
  if (!date) return '';

  const now = new Date();
  const diffDays = getDayDifference(date, now);

  if (diffDays === 0) {
    return formatMessageTime(date.toISOString());
  }
  if (diffDays === 1) {
    return 'Yesterday';
  }
  if (diffDays > 1 && diffDays < 7) {
    return date.toLocaleDateString([], { weekday: 'short' });
  }
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function formatDateSeparator(iso: string): string {
  const date = toValidDate(iso);
  if (!date) return '';

  const now = new Date();
  const diffDays = getDayDifference(date, now);

  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';

  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
}

export function formatLastSeen(iso?: string | null): string {
  const date = toValidDate(iso);
  if (!date) return 'Offline';

  const now = new Date();
  const diffDays = getDayDifference(date, now);

  if (diffDays === 0) {
    return `Last seen today at ${formatMessageTime(date.toISOString())}`;
  }
  if (diffDays === 1) {
    return `Last seen yesterday at ${formatMessageTime(date.toISOString())}`;
  }
  return `Last seen ${date.toLocaleDateString([], { month: 'short', day: 'numeric' })}`;
}
