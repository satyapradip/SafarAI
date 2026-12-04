import { EventEmitter } from 'node:events';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { installShutdownHandlers } from './process-handlers.js';

describe('bounded graceful shutdown', () => {
  afterEach(() => vi.useRealTimers());

  const harness = () => ({ process: Object.assign(new EventEmitter(), { exit: vi.fn() }), log: { info: vi.fn(), error: vi.fn() } });

  it('drains once across repeated signals and exits successfully', async () => {
    const { process, log } = harness();
    const drain = vi.fn().mockResolvedValue(undefined);
    installShutdownHandlers(process, log, drain);
    process.emit('SIGTERM');
    process.emit('SIGINT');
    await vi.waitFor(() => expect(process.exit).toHaveBeenCalledWith(0));
    expect(drain).toHaveBeenCalledOnce();
    expect(process.exit).toHaveBeenCalledOnce();
  });

  it('exits with failure at the deadline even if a dependency never closes', async () => {
    vi.useFakeTimers();
    const { process, log } = harness();
    installShutdownHandlers(process, log, () => new Promise(() => {}), 100);
    process.emit('SIGTERM');
    await vi.advanceTimersByTimeAsync(100);
    expect(process.exit).toHaveBeenCalledWith(1);
    expect(log.error).toHaveBeenCalledWith('Graceful shutdown timed out');
  });
});
