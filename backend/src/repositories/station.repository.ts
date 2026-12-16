import { Prisma, type PrismaClient, type ConnectorType, type StationStatus } from '@prisma/client';
import { prisma as defaultPrisma } from '../db/prisma.js';
import { stationInclude, type StationRow } from './station.mapper.js';

type SourceType = Prisma.ChargingStationCreateInput['sourceType'];

export interface NewConnectorInput {
  connectorType: ConnectorType;
  powerKw?: number | null;
  tariffPerKwh?: number | null;
  quantity?: number | null;
}

export interface NewStationInput {
  adminUserId?: string | null;
  name: string;
  networkName: string;
  address: string;
  latitude: number;
  longitude: number;
  maxPowerKw?: number | null;
  status?: StationStatus;
  sourceType: SourceType;
  sourceName: string;
  connectors: NewConnectorInput[];
  /** Operator-reported slot count. Recorded as an UNKNOWN-state observation: a count is not live availability. */
  reportedTotalSlots?: number | null;
}

export interface SpatialHit {
  id: string;
  distanceMeters: number;
}

export type StationDbClient = PrismaClient | Prisma.TransactionClient;

export class StationRepository {
  constructor(private readonly db: PrismaClient = defaultPrisma) {}

  /** Acquires a row-level `FOR UPDATE` lock on `charging_stations` inside an active transaction. */
  async lockForUpdate(id: string, db: StationDbClient = this.db): Promise<boolean> {
    const rows = await db.$queryRaw<{ id: string }[]>(Prisma.sql`
      SELECT id::text AS id
      FROM charging_stations
      WHERE id = ${id}::uuid
      FOR UPDATE
    `);
    return rows.length > 0;
  }

  /** Read the current database clock after the caller has acquired the hold row lock. */
  async holdDecisionTime(db: Prisma.TransactionClient): Promise<string> {
    // Keep PostgreSQL's precision across the round trip, including for historical rows.
    const [row] = await db.$queryRaw<{ decisionNow: string }[]>`
      SELECT clock_timestamp()::text AS "decisionNow"
    `;
    return row.decisionNow;
  }

  findMany(where: Prisma.ChargingStationWhereInput, options: { take?: number } = {}): Promise<StationRow[]> {
    return this.db.chargingStation.findMany({
      where,
      include: stationInclude,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      ...(options.take !== undefined ? { take: options.take } : {}),
    });
  }

  /** Ids of the stations matching `where` (no relations loaded). */
  async findIdsWhere(where: Prisma.ChargingStationWhereInput): Promise<string[]> {
    const rows = await this.db.chargingStation.findMany({ where, select: { id: true } });
    return rows.map((r) => r.id);
  }

  findById(id: string, db: StationDbClient = this.db): Promise<StationRow | null> {
    return db.chargingStation.findUnique({ where: { id }, include: stationInclude });
  }

  findByAdmin(adminUserId: string): Promise<StationRow[]> {
    return this.db.chargingStation.findMany({
      where: { adminUserId },
      include: stationInclude,
      orderBy: { createdAt: 'desc' },
    });
  }

  findManyByIds(ids: string[]): Promise<StationRow[]> {
    return this.db.chargingStation.findMany({ where: { id: { in: ids } }, include: stationInclude });
  }

  async create(input: NewStationInput): Promise<StationRow> {
    const now = new Date();
    return this.db.$transaction(async (tx) => {
      const created = await tx.chargingStation.create({
        data: {
          adminUserId: input.adminUserId ?? null,
          name: input.name,
          networkName: input.networkName,
          address: input.address,
          latitude: input.latitude,
          longitude: input.longitude,
          maxPowerKw: input.maxPowerKw ?? null,
          status: input.status ?? 'ACTIVE',
          sourceType: input.sourceType,
          sourceName: input.sourceName,
          fetchedAt: now,
          connectors: {
            create: input.connectors.map((c) => ({
              connectorType: c.connectorType,
              powerKw: c.powerKw ?? null,
              tariffPerKwh: c.tariffPerKwh ?? null,
              quantity: c.quantity ?? null,
              sourceType: input.sourceType,
              sourceName: input.sourceName,
              fetchedAt: now,
            })),
          },
        },
      });
      if (input.reportedTotalSlots != null) {
        await tx.stationAvailability.create({
          data: {
            stationId: created.id,
            state: 'UNKNOWN',
            totalCount: input.reportedTotalSlots,
            sourceType: input.sourceType,
            sourceName: input.sourceName,
            fetchedAt: now,
            observedAt: now,
          },
        });
      }
      return tx.chargingStation.findUniqueOrThrow({ where: { id: created.id }, include: stationInclude });
    });
  }

  update(id: string, data: Prisma.ChargingStationUpdateInput, db: StationDbClient = this.db): Promise<StationRow> {
    return db.chargingStation.update({ where: { id }, data, include: stationInclude });
  }

  /** Replace the connector set for a station (identity-level edit by an operator). */
  async replaceConnectors(
    stationId: string,
    connectors: NewConnectorInput[],
    source: { sourceType: SourceType; sourceName: string },
    db?: Prisma.TransactionClient,
  ): Promise<void> {
    const run = async (client: StationDbClient) => {
      const now = new Date();
      await client.stationConnector.deleteMany({ where: { stationId } });
      await client.stationConnector.createMany({
        data: connectors.map((c) => ({
          stationId,
          connectorType: c.connectorType,
          powerKw: c.powerKw ?? null,
          tariffPerKwh: c.tariffPerKwh ?? null,
          quantity: c.quantity ?? null,
          sourceType: source.sourceType,
          sourceName: source.sourceName,
          fetchedAt: now,
        })),
      });
    };
    if (db) {
      await run(db);
    } else {
      await this.db.$transaction((tx) => run(tx));
    }
  }

  /** Append an availability observation (never overwrites earlier observations). */
  appendAvailability(data: Prisma.StationAvailabilityUncheckedCreateInput, db: StationDbClient = this.db) {
    return db.stationAvailability.create({ data });
  }

  /** Stations within `radiusMeters` of a point, nearest first. Parameterised PostGIS (GiST-backed). */
  findWithinRadius(latitude: number, longitude: number, radiusMeters: number, limit = 100): Promise<SpatialHit[]> {
    return this.db.$queryRaw<SpatialHit[]>(Prisma.sql`
      SELECT id::text AS id,
             ST_Distance(location, ST_SetSRID(ST_MakePoint(${longitude}, ${latitude}), 4326)::geography)::float8 AS "distanceMeters"
      FROM charging_stations
      WHERE ST_DWithin(location, ST_SetSRID(ST_MakePoint(${longitude}, ${latitude}), 4326)::geography, ${radiusMeters})
      ORDER BY "distanceMeters" ASC
      LIMIT ${limit}
    `);
  }

  /** Active station ids within `bufferMeters` of a GeoJSON LineString. */
  findIdsAlongCorridor(
    lineStringGeoJson: string,
    bufferMeters: number,
    discovery?: { connectors: ConnectorType[]; limit: number },
  ): Promise<{ id: string }[]> {
    // Discovery has a result budget. The energy planner needs every candidate for its own checks.
    const line = Prisma.sql`ST_SetSRID(ST_GeomFromGeoJSON(${lineStringGeoJson}), 4326)::geography`;
    const plugs = discovery?.connectors.length
      ? Prisma.sql`AND EXISTS (
          SELECT 1 FROM station_connectors c
          WHERE c.station_id = charging_stations.id
            AND c.connector_type IN (${Prisma.join(discovery.connectors.map((plug) => Prisma.sql`${plug}::"ConnectorType"`))})
        )`
      : Prisma.empty;
    const selection = discovery
      ? Prisma.sql`AND (expires_at IS NULL OR expires_at > CURRENT_TIMESTAMP)
          ${plugs}
          ORDER BY ST_Distance(location, ${line}), id LIMIT ${discovery.limit}`
      : Prisma.empty;
    return this.db.$queryRaw<{ id: string }[]>(Prisma.sql`
      SELECT id::text AS id
      FROM charging_stations
      WHERE status = 'ACTIVE'
        AND ST_DWithin(location, ${line}, ${bufferMeters})
        ${selection}
    `);
  }
}

export const stationRepository = new StationRepository();
