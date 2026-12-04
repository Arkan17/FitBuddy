import { discardFailed, enqueue, flush, isPermanentError, outboxStore, retryDelayMs, retryFailed } from '../sync';

jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

type Result = { code: string; message: string } | null;
const mockResults: Result[] = [];
const mockSent: { table: string; id: string; row?: Record<string, unknown> }[] = [];

// Pops the next scripted outcome: null means the write went through.
const mockOutcome = async () => {
  const err = mockResults.shift();
  if (err) throw Object.assign(new Error(err.message), { code: err.code });
};

jest.mock('../firebase', () => ({
  isBackendConfigured: true,
  currentUserId: async () => 'user-1',
  errorCode: (e: unknown) => String((e as { code?: string })?.code ?? '').replace('firestore/', ''),
  putRow: async (_uid: string, table: string, id: string, row: Record<string, unknown>) => {
    mockSent.push({ table, id, row });
    await mockOutcome();
  },
  deleteRow: async (_uid: string, table: string, id: string) => {
    mockSent.push({ table, id });
    await mockOutcome();
  },
}));

const weight = (date: string, kg: number) =>
  ({ kind: 'upsert', table: 'weight_logs', key: date, row: { logged_on: date, weight_kg: kg } }) as const;

// enqueue() starts a flush in the background; let it finish.
const settle = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
  while (outboxStore.getState().flushing) await new Promise<void>((r) => setTimeout(r, 0));
};

beforeEach(() => {
  jest.useRealTimers();
  mockResults.length = 0;
  mockSent.length = 0;
  outboxStore.setState({ ops: [], failed: [], flushing: false, lastError: null, retries: 0 });
});

describe('isPermanentError', () => {
  it('treats refused writes and bad data as permanent', () => {
    expect(isPermanentError({ code: 'firestore/permission-denied', message: 'denied' })).toBe(true);
    expect(isPermanentError({ code: 'firestore/invalid-argument', message: 'bad value' })).toBe(true);
    expect(isPermanentError({ code: 'invalid-argument', message: 'missing key' })).toBe(true);
  });

  it('treats network, timeouts, quota and auth as temporary', () => {
    expect(isPermanentError({ code: 'firestore/unavailable', message: 'offline' })).toBe(false);
    expect(isPermanentError({ code: 'firestore/deadline-exceeded', message: 'timeout' })).toBe(false);
    expect(isPermanentError({ code: 'firestore/resource-exhausted', message: 'quota' })).toBe(false);
    expect(isPermanentError({ code: 'firestore/unauthenticated', message: 'expired' })).toBe(false);
    expect(isPermanentError(new Error('boom'))).toBe(false);
  });
});

describe('outbox', () => {
  it('stamps each change with the time it was made', async () => {
    enqueue(weight('2026-10-20', 70));
    await settle();
    expect(mockSent[0].row?.updated_at).toEqual(expect.any(String));
    expect(mockSent[0]).toMatchObject({ table: 'weight_logs', id: '2026-10-20' });
  });

  it('sets a refused change aside and keeps sending the rest', async () => {
    mockResults.push({ code: 'firestore/invalid-argument', message: 'weight out of range' });
    outboxStore.setState({ ops: [weight('2026-10-20', 999), weight('2026-10-21', 70)] });
    await flush();

    const s = outboxStore.getState();
    expect(s.ops).toHaveLength(0);
    expect(mockSent).toHaveLength(2);
    expect(s.failed).toHaveLength(1);
    expect(s.failed[0].op.key).toBe('2026-10-20');
    expect(s.failed[0].error).toBe('weight out of range');
  });

  it('keeps everything queued when offline and backs off', async () => {
    jest.useFakeTimers();
    mockResults.push({ code: 'firestore/unavailable', message: 'Network request failed' });
    outboxStore.setState({ ops: [weight('2026-10-20', 70), weight('2026-10-21', 71)] });
    await flush();

    const s = outboxStore.getState();
    expect(s.ops).toHaveLength(2);
    expect(s.failed).toHaveLength(0);
    expect(s.lastError).toBe('Network request failed');
    expect(s.retries).toBe(1);

    // The scheduled retry sends both once the network is back.
    await jest.advanceTimersByTimeAsync(retryDelayMs(1));
    expect(outboxStore.getState().ops).toHaveLength(0);
    expect(outboxStore.getState().retries).toBe(0);
  });

  it('a new change to the same row replaces a refused one', async () => {
    mockResults.push({ code: 'firestore/invalid-argument', message: 'bad' });
    outboxStore.setState({ ops: [weight('2026-10-20', 999)] });
    await flush();
    expect(outboxStore.getState().failed).toHaveLength(1);

    enqueue(weight('2026-10-20', 70));
    await settle();
    expect(outboxStore.getState().failed).toHaveLength(0);
    expect(outboxStore.getState().ops).toHaveLength(0);
  });

  it('can retry or discard refused changes', async () => {
    mockResults.push({ code: 'firestore/permission-denied', message: 'denied by rules' });
    outboxStore.setState({ ops: [weight('2026-10-20', 70)] });
    await flush();

    retryFailed();
    await settle();
    expect(outboxStore.getState().failed).toHaveLength(0);
    expect(outboxStore.getState().ops).toHaveLength(0);

    mockResults.push({ code: 'firestore/permission-denied', message: 'denied by rules' });
    outboxStore.setState({ ops: [weight('2026-10-21', 70)] });
    await flush();
    discardFailed();
    expect(outboxStore.getState().failed).toHaveLength(0);
  });

  it('sets aside a row without its key fields', async () => {
    outboxStore.setState({ ops: [{ kind: 'upsert', table: 'weight_logs', key: 'x', row: { weight_kg: 70 } }] });
    await flush();
    expect(mockSent).toHaveLength(0);
    expect(outboxStore.getState().failed).toHaveLength(1);
  });

  it('caps the retry delay at five minutes', () => {
    expect(retryDelayMs(1)).toBe(5000);
    expect(retryDelayMs(2)).toBe(10000);
    expect(retryDelayMs(30)).toBe(300000);
  });
});
