import Redis from 'ioredis';
import { config } from '../config/index.js';

// In-memory fallback map when Redis server is unreachable in development
const inMemoryCache = new Map<string, { value: string; expiry: number | null }>();

class ResilientRedisClient {
  private client: Redis | null = null;
  public isConnected = false;

  constructor() {
    try {
      this.client = new Redis(config.REDIS_URL, {
        maxRetriesPerRequest: 1,
        retryStrategy(times) {
          if (times > 3) {
            return null; // Stop retrying and use in-memory fallback
          }
          return Math.min(times * 100, 1000);
        },
        enableOfflineQueue: false,
        lazyConnect: true,
      });

      this.client.connect().then(() => {
        this.isConnected = true;
      }).catch(() => {
        this.isConnected = false;
      });

      this.client.on('connect', () => {
        this.isConnected = true;
      });

      this.client.on('error', () => {
        this.isConnected = false;
      });
    } catch {
      this.isConnected = false;
    }
  }

  async get(key: string): Promise<string | null> {
    if (this.isConnected && this.client) {
      try {
        return await this.client.get(key);
      } catch {
        // Fallback to memory
      }
    }
    const entry = inMemoryCache.get(key);
    if (!entry) return null;
    if (entry.expiry && entry.expiry < Date.now()) {
      inMemoryCache.delete(key);
      return null;
    }
    return entry.value;
  }

  async set(key: string, value: string, mode?: string, duration?: number): Promise<'OK' | null> {
    if (this.isConnected && this.client) {
      try {
        if (mode === 'EX' && duration) {
          return await this.client.set(key, value, 'EX', duration);
        }
        return await this.client.set(key, value);
      } catch {
        // Fallback to memory
      }
    }
    const expiry = mode === 'EX' && duration ? Date.now() + duration * 1000 : null;
    inMemoryCache.set(key, { value, expiry });
    return 'OK';
  }

  async del(key: string): Promise<number> {
    if (this.isConnected && this.client) {
      try {
        return await this.client.del(key);
      } catch {
        // Fallback to memory
      }
    }
    return inMemoryCache.delete(key) ? 1 : 0;
  }

  async exists(key: string): Promise<number> {
    const val = await this.get(key);
    return val !== null ? 1 : 0;
  }
}

export const redis = new ResilientRedisClient();
