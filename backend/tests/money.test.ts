import { describe, expect, it } from 'vitest';
import { fromMinor, minorToNumber, toMinor } from '../src/utils/money.js';

describe('money helpers', () => {
  it('converts decimal values to integer minor units exactly', () => {
    expect(toMinor('30000')).toBe(3_000_000n);
    expect(toMinor('12.34')).toBe(1234n);
    expect(toMinor(0.1)).toBe(10n);
  });

  it('formats minor units without floating point arithmetic', () => {
    expect(fromMinor(1_234_567n)).toBe('12345.67');
    expect(fromMinor(-5n)).toBe('-0.05');
    expect(minorToNumber(1_234_567n)).toBe(12345.67);
  });

  it('rejects more than two decimal places and invalid formats', () => {
    expect(() => toMinor('1.239')).toThrow();
    expect(() => toMinor('not-money')).toThrow();
  });
});
