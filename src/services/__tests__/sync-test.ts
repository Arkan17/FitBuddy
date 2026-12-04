import { discardFailed, enqueue, flush, isPermanentError, outboxStore, retryDelayMs, retryFailed } from '../sync';

jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest'));

type Result = { error: { code?: string; message: string } | null };
const mockResults: Result[] = [];
const mockSent: { table: string; row?: Record<string, unknown> }[] = [];

jest.mock('../supabase', () => ({
  isBackendConfigured: true,
  currentUserId: async () => 'user-1',
  supabase: {
    from: (table: string) => ({
      upsert: async (row: Record<string, unknown>) => {
        mockSent.push({ table, row });
        return mockResults.shift() ?? { error: null };
      },
      delete: () => ({
        match: async () => {
          mockSent.push({ table });
          return mockResults.shift() ?? { error: null };
        },
      }),
    }),
  },
}));

const weight = (date: string, kg: number) =>
  ({ kind: 'upsert', table: 'weight_logs', key: date, onConflict: 'user_id,logged_on', row: { logged_on: date, weight_kg: kg } }) as const;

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
  it('treats bad data, constraints and schema errors as permanent', () => {
    expect(isPermanentError({ code: '23514', message: 'check violation' })).toBe(true);
    expect(isPermanentError({ code: '22P02', message: 'invalid input' })).toBe(true);
    expect(isPermanentError({ code: '42703', message: 'column missing' })).toBe(true);
    expect(isPermanentError({ code: 'PGRST204', message: 'column not in schema cache' })).toBe(true);
  });

  it('treats network, timeouts and auth as temporary', () => {
    expect(isPermanentError({ code: '', message: 'Network request failed' })).toBe(false);
    expect(isPermanentError({ code: '57014', message: 'statement timeout' })).toBe(false);
    expect(isPermanentError({ code: 'PGRST301', message: 'JWT expired' })).toBe(false);
    expect(isPermanentError(new Error('boom'))).toBe(false);
  });
});

describe('outbox', () => {
  it('stamps each change with the time it was made', async () => {
    enqueue(weight('2026-10-20', 70));
    await settle();
    expect(mockSent[0].row?.updated_at).toEqual(expect.any(String));
  });

  it('sets a refused change aside and keeps sending the rest', async () => {
    mockResults.push({ error: { code: '23514', message: 'weight out of range' } });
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
    mockResults.push({ error: { code: '', message: 'Network request failed' } });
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
    mockResults.push({ error: { code: '23514', message: 'bad' } });
    outboxStore.setState({ ops: [weight('2026-10-20', 999)] });
    await flush();
    expect(outboxStore.getState().failed).toHaveLength(1);

    enqueue(weight('2026-10-20', 70));
    await settle();
    expect(outboxStore.getState().failed).toHaveLength(0);
    expect(outboxStore.getState().ops).toHaveLength(0);
  });

  it('can retry or discard refused changes', async () => {
    mockResults.push({ error: { code: '42703', message: 'column missing' } });
    outboxStore.setState({ ops: [weight('2026-10-20', 70)] });
    await flush();

    retryFailed();
    await settle();
    expect(outboxStore.getState().failed).toHaveLength(0);
    expect(outboxStore.getState().ops).toHaveLength(0);

    mockResults.push({ error: { code: '42703', message: 'column missing' } });
    outboxStore.setState({ ops: [weight('2026-10-21', 70)] });
    await flush();
    discardFailed();
    expect(outboxStore.getState().failed).toHaveLength(0);
  });

  it('caps the retry delay at five minutes', () => {
    expect(retryDelayMs(1)).toBe(5000);
    expect(retryDelayMs(2)).toBe(10000);
    expect(retryDelayMs(30)).toBe(300000);
  });
});
