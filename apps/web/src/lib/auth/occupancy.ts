import crypto from 'node:crypto';

/**
 * Generates a 4-digit rotating code valid for 15-minute windows,
 * displayed on the Kitchen screen / counter when occupancy_gate === 'code'.
 */
export function computeRotatingTableCode(cafeId: string, nowMs = Date.now()): string {
  const windowIndex = Math.floor(nowMs / (15 * 60_000));
  const secret = process.env.SESSION_HMAC_SECRET ?? 'dev-only-session-hmac-secret-change-in-production';
  const digest = crypto
    .createHmac('sha256', secret)
    .update(`${cafeId}:${windowIndex}`)
    .digest();
  const num = digest.readUInt32BE(0) % 10000;
  return String(num).padStart(4, '0');
}

export function verifyRotatingTableCode(cafeId: string, code: string): boolean {
  const now = Date.now();
  return (
    code === computeRotatingTableCode(cafeId, now) ||
    code === computeRotatingTableCode(cafeId, now - 15 * 60_000)
  );
}
