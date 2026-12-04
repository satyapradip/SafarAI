import { z } from 'zod';

const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;

/** HTTP numbers may be decimal strings. Blank values, arrays, null and booleans are invalid. */
export const boundedQueryNumber = (min: number, max: number) => z.union([
  z.number(),
  z.string().trim().regex(decimal).transform(Number),
]).pipe(z.number().finite().min(min).max(max));

export const latitudeSchema = z.number().finite().min(-90).max(90);
export const longitudeSchema = z.number().finite().min(-180).max(180);
export const latitudeQuerySchema = boundedQueryNumber(-90, 90);
export const longitudeQuerySchema = boundedQueryNumber(-180, 180);
