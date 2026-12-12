/** Handles both native errors and plain objects returned by remote services. */
export function errorMessage(reason: unknown, fallback = '未知错误'): string {
  if (reason && typeof reason === 'object' && 'message' in reason && reason.message) {
    return String(reason.message);
  }
  return typeof reason === 'string' && reason ? reason : fallback;
}
