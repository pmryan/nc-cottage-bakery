export const EMAIL_LINK_PROVIDER = 'email-link';

export function safeCallbackUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '/account';
  if (!raw.startsWith('/') || raw.startsWith('//') || raw.includes('://') || raw.includes('\\')) {
    return '/account';
  }
  return raw;
}
