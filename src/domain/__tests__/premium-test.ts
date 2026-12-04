import { isProActive, paiseLabel, perMonthLabel, priceLabel, proDaysLeft, type Entitlement } from '../premium';

const now = new Date('2026-12-01T10:00:00Z');
const pro = (expiresAt: string | null): Entitlement => ({ premium: true, expiresAt, source: 'purchase', item: 'pro_month' });

describe('Pro status', () => {
  it('is off without an entitlement or with premium false', () => {
    expect(isProActive(null, now)).toBe(false);
    expect(isProActive({ ...pro(null), premium: false }, now)).toBe(false);
  });

  it('is on for lifetime and until the expiry date, then off', () => {
    expect(isProActive(pro(null), now)).toBe(true);
    expect(isProActive(pro('2026-12-31T00:00:00Z'), now)).toBe(true);
    expect(isProActive(pro('2026-11-30T00:00:00Z'), now)).toBe(false);
  });

  it('counts whole days left, and none for lifetime', () => {
    expect(proDaysLeft(pro('2026-12-03T10:00:00Z'), now)).toBe(2);
    expect(proDaysLeft(pro('2026-12-02T09:00:00Z'), now)).toBe(1);
    expect(proDaysLeft(pro(null), now)).toBeNull();
    expect(proDaysLeft(null, now)).toBeNull();
  });
});

describe('Price labels', () => {
  it('formats paise as rupees', () => {
    expect(paiseLabel(9900)).toBe('₹99');
    expect(paiseLabel(150)).toBe('₹1.50');
  });

  it('names the period', () => {
    expect(priceLabel(9900, 30)).toBe('₹99 / month');
    expect(priceLabel(79900, 365)).toBe('₹799 / year');
    expect(priceLabel(4900, 14)).toBe('₹49 / 14 days');
    expect(priceLabel(199900, null)).toBe('₹1,999 once');
  });

  it('shows a per-month price only for long plans', () => {
    expect(perMonthLabel(79900, 365)).toBe('₹66 a month');
    expect(perMonthLabel(9900, 30)).toBeNull();
  });
});
