import { createHash } from 'node:crypto';
import type { RequestHandler } from 'express';
import { Prisma } from '@prisma/client';
import { discoveryRequestSchema, placeInputSchema, reportStationSchema } from '@safarai/types';
import { discover } from '../services/discovery.service.js';
import { searchAddress } from '../providers/ola-discovery.js';
import { coalesce } from '../providers/discovery-http.js';
import { prisma } from '../db/prisma.js';

export const noStore: RequestHandler = (_req, res, next) => {
  res.setHeader('Cache-Control', 'private, no-store');
  next();
};
export const discoverPlaces: RequestHandler = async (req, res, next) => {
  try {
    const data = await discover(discoveryRequestSchema.parse(req.body));
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
};
export const geocode: RequestHandler = async (req, res, next) => {
  try {
    const { query } = placeInputSchema.parse(req.body);
    const data = await coalesce('address:' + query, 0, () => searchAddress(query)).catch(
      () => null
    );
    if (!data) {
      res
        .status(503)
        .json({
          success: false,
          error: { code: 'UNAVAILABLE', message: 'Location search unavailable' },
        });
      return;
    }
    res.json({ success: true, data });
  } catch (error) {
    next(error);
  }
};
export const reportStation: RequestHandler = async (req, res, next) => {
  try {
    const { name, latitude, longitude } = reportStationSchema.parse(req.body);
    const dedupKey = createHash('sha256')
      .update(
        JSON.stringify([
          'community',
          name.normalize('NFKC').toLowerCase().replace(/\s+/g, ' '),
          latitude.toFixed(4),
          longitude.toFixed(4),
        ])
      )
      .digest('hex');
    try {
      await prisma.stationQuarantineRecord.create({
        data: {
          provider: 'community',
          sourceType: 'USER_REPORTED',
          dedupKey,
          reason: 'SPATIAL_PROXIMITY_REVIEW',
          reasonDetail:
            'Public charger suggestion. Verify operator, access, coordinates and connectors before approval.',
          rawName: name,
          rawLatitude: latitude,
          rawLongitude: longitude,
        },
      });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002'))
        throw error;
    }
    res.status(202).json({ success: true, data: { status: 'PENDING_REVIEW' } });
  } catch (error) {
    next(error);
  }
};
