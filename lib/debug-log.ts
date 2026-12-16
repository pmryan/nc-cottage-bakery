export function isClientDebug(): boolean {
  return process.env.NODE_ENV !== 'production' && process.env.NEXT_PUBLIC_DEBUG_UI === '1';
}

export function clientDebug(msg: string) {
  if (!isClientDebug()) return;
  console.log(msg);
  if (typeof window !== 'undefined' && (window as unknown as { debugLog?: (m: string) => void }).debugLog) {
    (window as unknown as { debugLog: (m: string) => void }).debugLog(msg);
  }
}
