import { randomUUID } from 'node:crypto';
import Redis from 'ioredis';
import { config } from '../config/index.js';
import { logger } from '../middleware/error.middleware.js';
import { OcmStationProviderAdapter } from '../providers/charging/ocm.adapter.js';
import { providerSyncRepository } from '../repositories/provider-sync.repository.js';
import { runChargingDirectorySync } from '../services/charging-directory-sync.service.js';

const LOCK_KEY = 'jobs:charging-directory:open-charge-map:in';
const LEASE_MS = 5 * 60_000;
const DEADLINE_MS = 90_000;

export async function syncOnce(signal: AbortSignal): Promise<boolean> {
  const adapter = new OcmStationProviderAdapter({ apiKey: config.OPEN_CHARGE_MAP_API_KEY });
  if (!adapter.isConfigured()) {
    logger.error('Charging directory source is not configured');
    return false;
  }

  // The worker needs a real shared lease in every environment. It does not use an in-memory fallback.
  const redis = new Redis(config.REDIS_URL, {
    lazyConnect: true,
    connectTimeout: 3_000,
    commandTimeout: 3_000,
    maxRetriesPerRequest: 0,
    enableOfflineQueue: false,
    retryStrategy: () => null,
  });
  redis.on('error', () => undefined);
  const lease = randomUUID();
  const controller = new AbortController();
  const abort = () => controller.abort();
  const timer = setTimeout(abort, DEADLINE_MS);
  signal.addEventListener('abort', abort, { once: true });
  let acquired = false;
  try {
    await redis.connect();
    acquired = (await redis.set(LOCK_KEY, lease, 'PX', LEASE_MS, 'NX')) === 'OK';
    if (!acquired) {
      logger.info('Charging directory sync already running');
      return true;
    }
    const summary = await runChargingDirectorySync(
      adapter,
      providerSyncRepository,
      controller.signal
    );
    logger.info(summary, 'Charging directory sync finished');
    return summary.outcome === 'COMPLETED';
  } finally {
    clearTimeout(timer);
    signal.removeEventListener('abort', abort);
    if (acquired) {
      await redis
        .eval(
          "if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) else return 0 end",
          1,
          LOCK_KEY,
          lease
        )
        .catch(() => {
          logger.warn('Charging directory sync lease will expire automatically');
        });
    }
    redis.disconnect();
  }
}

export function scheduleDirectory() {
  const stop = new AbortController();
  let current: Promise<void> | undefined;
  const tick = () => {
    if (current || stop.signal.aborted) return;
    current = syncOnce(stop.signal)
      .then((ok) => {
        if (!ok) logger.warn('Charging directory scan incomplete');
      })
      .catch(() => logger.warn('Charging directory sync unavailable'))
      .finally(() => {
        current = undefined;
      });
  };
  const interval = setInterval(tick, 15 * 60_000);
  interval.unref();
  tick();
  return async () => {
    clearInterval(interval);
    stop.abort();
    await current;
  };
}
