import { Request, Response } from 'express';
import { ApiResponse } from '@safarai/types';
import { prisma } from '../db/prisma.js';
import { redis } from '../db/redis.js';

export class HealthController {
  async check(_req: Request, res: Response): Promise<void> {
    let dbStatus = 'healthy';
    try {
      await Promise.race([
        prisma.$queryRaw`SELECT 1`,
        new Promise((_, reject) => setTimeout(() => reject(new Error('DB timeout')), 1500)),
      ]);
    } catch {
      dbStatus = 'unreachable (fallback mode)';
    }

    const redisStatus = redis.isConnected ? 'healthy' : 'in-memory fallback';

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
        status: 'UP',
        version: '1.0.0',
        uptimeSeconds: Math.floor(process.uptime()),
        timestamp: new Date().toISOString(),
        services: {
          database: dbStatus,
          redis: redisStatus,
        },
      },
    };

    res.status(200).json(response);
  }
}

export const healthController = new HealthController();
