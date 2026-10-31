import { Request, Response } from 'express';
import { ApiResponse } from '@safarai/types';
import { prisma } from '../db/prisma.js';
import { redis } from '../db/redis.js';

const DEPENDENCY_TIMEOUT_MS = 1500;

type DependencyCheck = 'ok' | 'unavailable';

/** The Redis state in words. In production there is no in-memory fallback, so "not connected" is unavailable. */
function describeRedis(reachable: boolean): string {
  if (reachable) return 'healthy';
  return redis.fallback === 'memory' ? 'in-memory fallback' : 'unavailable';
}

async function databaseReachable(): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      prisma.$queryRaw`SELECT 1`,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('DB timeout')), DEPENDENCY_TIMEOUT_MS);
      }),
    ]);
    return true;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Whether the process can safely serve application traffic. The database must answer. Redis must answer in
 * production; in development and test the explicit in-memory fallback is acceptable.
 */
async function readiness(): Promise<{ ready: boolean; database: boolean; redis: boolean }> {
  const [database, redisReachable] = await Promise.all([databaseReachable(), redis.ping(DEPENDENCY_TIMEOUT_MS)]);
  const redisUsable = redisReachable || redis.fallback === 'memory';
  return { ready: database && redisUsable, database, redis: redisReachable };
}

/**
 * Health probes (no auth, no rate limit, no secrets, no hosts in any response):
 * - `GET /health/live`  liveness: the process is running and answering. Dependencies are not checked, so a
 *   temporary Redis or database outage never makes an orchestrator restart the process. Always 200.
 * - `GET /health/ready` readiness: 200 when application traffic can be served safely, else 503.
 * - `GET /health`       the existing summary. Same shape and always 200 (it may already be used as a liveness
 *   probe); `services` names each dependency's state. `status` is "UP", or in production (no Redis fallback)
 *   "DEGRADED" when the process cannot safely serve traffic. Development keeps "UP" as before.
 */
export class HealthController {
  live(_req: Request, res: Response): void {
    res.status(200).json({ status: 'ALIVE', uptimeSeconds: Math.floor(process.uptime()) });
  }

  async ready(_req: Request, res: Response): Promise<void> {
    const state = await readiness();
    const check = (ok: boolean): DependencyCheck => (ok ? 'ok' : 'unavailable');
    res.status(state.ready ? 200 : 503).json({
      status: state.ready ? 'READY' : 'NOT_READY',
      checks: {
        database: check(state.database),
        redis: state.redis ? 'ok' : redis.fallback === 'memory' ? 'in-memory fallback' : 'unavailable',
      },
    });
  }

  async check(_req: Request, res: Response): Promise<void> {
    const state = await readiness();

    const response: ApiResponse<{
      status: string;
      version: string;
      uptimeSeconds: number;
      timestamp: string;
      services: {
        database: string;
        redis: string;
      };
    }> = {
      success: true,
      data: {
        // Development keeps the previous meaning ("the process is up"); production (no Redis fallback)
        // reports DEGRADED when it cannot safely serve traffic.
        status: redis.fallback === 'none' && !state.ready ? 'DEGRADED' : 'UP',
        version: '1.0.0',
        uptimeSeconds: Math.floor(process.uptime()),
        timestamp: new Date().toISOString(),
        services: {
          database: state.database ? 'healthy' : 'unreachable (fallback mode)',
          redis: describeRedis(state.redis),
        },
      },
    };

    res.status(200).json(response);
  }
}

export const healthController = new HealthController();
