import { afterEach, expect, it, vi } from 'vitest';
import { config } from '../config/index.js';
import { scheduleDirectory, syncOnce } from './charging-schedule.js';

const fixture = vi.hoisted(() => ({
  acquire: vi.fn(),
  release: vi.fn(),
  disconnect: vi.fn(),
  run: vi.fn(),
}));
vi.mock('ioredis', () => ({
  default: class Lease {
    on() {}
    connect() {
      return Promise.resolve();
    }
    set = fixture.acquire;
    eval = fixture.release;
    disconnect = fixture.disconnect;
  },
}));
vi.mock('../repositories/provider-sync.repository.js', () => ({ providerSyncRepository: {} }));
vi.mock('../services/charging-directory-sync.service.js', () => ({
  runChargingDirectorySync: fixture.run,
}));
const key = config.OPEN_CHARGE_MAP_API_KEY;
afterEach(() => {
  vi.useRealTimers();
  vi.resetAllMocks();
  config.OPEN_CHARGE_MAP_API_KEY = key;
});
it('does not import without a provider credential or another worker’s lease', async () => {
  config.OPEN_CHARGE_MAP_API_KEY = '';
  expect(await syncOnce(new AbortController().signal)).toBe(false);
  expect(fixture.acquire).not.toHaveBeenCalled();
  config.OPEN_CHARGE_MAP_API_KEY = 'test';
  fixture.acquire.mockResolvedValue(null);
  await syncOnce(new AbortController().signal);
  expect(fixture.run).not.toHaveBeenCalled();
  expect(fixture.release).not.toHaveBeenCalled();
  expect(fixture.disconnect).toHaveBeenCalledOnce();
});
it('releases only its own lease even after a failed import', async () => {
  config.OPEN_CHARGE_MAP_API_KEY = 'test';
  fixture.acquire.mockResolvedValue('OK');
  fixture.release.mockResolvedValue(1);
  fixture.run.mockRejectedValue(new Error('fixture'));
  await expect(syncOnce(new AbortController().signal)).rejects.toThrow('fixture');
  const [key, nonce, px, ttl, mode] = fixture.acquire.mock.calls[0];
  expect([px, ttl, mode]).toEqual(['PX', 300000, 'NX']);
  expect(fixture.release).toHaveBeenCalledWith(
    expect.stringContaining("redis.call('GET'"),
    1,
    key,
    nonce
  );
  expect(fixture.disconnect).toHaveBeenCalledOnce();
});
it('runs on the configured cadence, aborts active work and stops future ticks', async () => {
  vi.useFakeTimers();
  config.OPEN_CHARGE_MAP_API_KEY = 'test';
  fixture.acquire.mockResolvedValue('OK');
  fixture.release.mockResolvedValue(1);
  fixture.run.mockResolvedValueOnce({ outcome: 'COMPLETED' }).mockImplementationOnce(
    (_, __, signal: AbortSignal) =>
      new Promise((resolve) => {
        signal.addEventListener('abort', () => resolve({ outcome: 'INTERRUPTED' }), { once: true });
      })
  );
  const stop = scheduleDirectory();
  await vi.advanceTimersByTimeAsync(15 * 60_000);
  expect(fixture.run).toHaveBeenCalledTimes(2);
  await stop();
  await vi.advanceTimersByTimeAsync(15 * 60_000);
  expect(fixture.run).toHaveBeenCalledTimes(2);
  expect(fixture.release).toHaveBeenCalledTimes(2);
});
