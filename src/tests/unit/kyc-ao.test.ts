import { describe, expect, it } from 'vitest';
import { validateAngolanKyc } from '@/core/fintech/kyc-ao';

describe('Angolan Creator KYC Validation (Lei n.º 5/20 BCFT)', () => {
  it('accepts a valid Angolan BI and corporate 10-digit AGT NIF', () => {
    const res = validateAngolanKyc({
      kycBiNumber: '001234567la042',
      kycNif: '5000123456',
    });
    expect(res.isValid).toBe(true);
    expect(res.normalizedBi).toBe('001234567LA042');
    expect(res.normalizedNif).toBe('5000123456');
  });

  it('accepts an individual Angolan BI used both as BI and individual NIF', () => {
    const res = validateAngolanKyc({
      kycBiNumber: '005432198-LA-041',
      kycNif: '005432198LA041',
    });
    expect(res.isValid).toBe(true);
    expect(res.normalizedBi).toBe('005432198LA041');
  });

  it('rejects empty or malformed BI / NIF values', () => {
    expect(validateAngolanKyc({ kycBiNumber: '', kycNif: '5000123456' }).isValid).toBe(false);
    expect(validateAngolanKyc({ kycBiNumber: '123', kycNif: '5000123456' }).isValid).toBe(false);
    expect(validateAngolanKyc({ kycBiNumber: '001234567LA042', kycNif: '12' }).isValid).toBe(false);
  });
});
