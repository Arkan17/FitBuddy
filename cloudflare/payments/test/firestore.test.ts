import { describe, expect, it } from 'vitest';
import { fromFields, fromValue, toFields, toValue } from '../src/firestore';

describe('Firestore value conversion', () => {
  it('converts plain values to Firestore JSON', () => {
    expect(toValue(null)).toEqual({ nullValue: null });
    expect(toValue(true)).toEqual({ booleanValue: true });
    expect(toValue(42)).toEqual({ integerValue: '42' });
    expect(toValue(1.5)).toEqual({ doubleValue: 1.5 });
    expect(toValue('hi')).toEqual({ stringValue: 'hi' });
    expect(toValue(new Date('2026-12-04T10:00:00.000Z'))).toEqual({ timestampValue: '2026-12-04T10:00:00.000Z' });
    expect(toValue([1, 'a'])).toEqual({ arrayValue: { values: [{ integerValue: '1' }, { stringValue: 'a' }] } });
    expect(toValue({ a: 1 })).toEqual({ mapValue: { fields: { a: { integerValue: '1' } } } });
  });

  it('round-trips a document', () => {
    const doc = {
      uid: 'u1',
      amountPaise: 9900,
      ratio: 0.25,
      premium: true,
      expiresAt: null,
      paidAt: new Date('2026-12-04T10:11:12.345Z'),
      tags: ['a', 2, false, null],
      nested: { deep: { n: -3, when: new Date(0) } },
      empty: [],
    };
    expect(fromFields(JSON.parse(JSON.stringify(toFields(doc))))).toEqual(doc);
  });

  it('drops undefined fields', () => {
    expect(toFields({ a: 1, b: undefined })).toEqual({ a: { integerValue: '1' } });
  });

  it('reads Firestore microsecond timestamps', () => {
    const d = fromValue({ timestampValue: '2026-12-04T10:11:12.345678Z' }) as Date;
    expect(d.toISOString()).toBe('2026-12-04T10:11:12.345Z');
  });

  it('reads empty arrays and maps as Firestore sends them', () => {
    expect(fromValue({ arrayValue: {} })).toEqual([]);
    expect(fromValue({ mapValue: {} })).toEqual({});
  });
});
