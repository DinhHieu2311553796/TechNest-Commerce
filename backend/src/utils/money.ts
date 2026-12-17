import { HttpError } from './http-error.js';

/** Convert a decimal VND amount to integer minor units without binary-float math. */
export function toMinor(value: unknown): bigint {
  const raw = value && typeof value === 'object' && 'toString' in value
    ? String((value as { toString(): string }).toString())
    : String(value ?? '0');
  const normalized = raw.replace(/,/g, '').trim();
  if (!/^-?\d+(?:\.\d{1,2})?$/.test(normalized)) {
    throw new HttpError(400, 'Giá trị tiền không hợp lệ; tối đa 2 chữ số thập phân', 'INVALID_MONEY');
  }
  const negative = normalized.startsWith('-');
  const unsigned = negative ? normalized.slice(1) : normalized;
  const [whole, fraction = ''] = unsigned.split('.');
  const minor = BigInt(whole) * 100n + BigInt((fraction + '00').slice(0, 2));
  return negative ? -minor : minor;
}

export function fromMinor(value: bigint): string {
  const negative = value < 0n;
  const absolute = negative ? -value : value;
  return `${negative ? '-' : ''}${absolute / 100n}.${String(absolute % 100n).padStart(2, '0')}`;
}

export function minorToNumber(value: bigint): number {
  return Number(value) / 100;
}
