import crypto from 'crypto';

export function verifyEditPin(providedPin) {
  const expected = process.env.EDIT_PIN;
  if (!expected) {
    return { ok: false, status: 500, error: 'Edit PIN is not configured on the server.' };
  }
  const supplied = String(providedPin ?? '').trim();
  if (!supplied) {
    return { ok: false, status: 401, error: 'PIN is required to change the schedule.' };
  }
  const a = Buffer.from(supplied, 'utf8');
  const b = Buffer.from(String(expected).trim(), 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { ok: false, status: 401, error: 'Incorrect PIN.' };
  }
  return { ok: true };
}
