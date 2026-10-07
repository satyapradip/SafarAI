-- CreateExtension
CREATE EXTENSION IF NOT EXISTS "postgis";

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('TRAVELER', 'DRIVER', 'FLEET_MANAGER', 'STATION_ADMIN', 'SUPPORT_STAFF');

-- CreateEnum
CREATE TYPE "ConnectorType" AS ENUM ('CCS2', 'TYPE2', 'CHADEMO', 'AC_TYPE1', 'GB_T');

-- CreateEnum
CREATE TYPE "StationStatus" AS ENUM ('ACTIVE', 'UNDER_MAINTENANCE', 'OFFLINE');

-- CreateEnum
CREATE TYPE "ProviderSourceType" AS ENUM ('BEE', 'OPEN_CHARGE_MAP', 'OCPI', 'OPERATOR_API', 'MANUAL_VERIFIED', 'USER_REPORTED');

-- CreateEnum
CREATE TYPE "AvailabilityState" AS ENUM ('AVAILABLE', 'OCCUPIED', 'FAULTED', 'OFFLINE', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "BookingCapability" AS ENUM ('RESERVATION', 'START_SESSION', 'EXTERNAL_BOOKING', 'NONE', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "SessionStatus" AS ENUM ('BOOKED', 'ACTIVE', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "SosIssueType" AS ENUM ('BATTERY_DEPLETED', 'CHARGER_UNREACHABLE', 'BREAKDOWN', 'OTHER');

-- CreateEnum
CREATE TYPE "SosStatus" AS ENUM ('OPEN', 'ASSIGNED', 'EN_ROUTE', 'RESOLVED');

-- CreateTable
CREATE TABLE "fleets" (
    "id" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "contact_email" VARCHAR(255) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fleets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "fleet_id" UUID,
    "name" VARCHAR(100) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'DRIVER',
    "phone_number" VARCHAR(30),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "refresh_token_hash" VARCHAR(255) NOT NULL,
    "user_agent" VARCHAR(255),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_used_at" TIMESTAMPTZ,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "revoked_at" TIMESTAMPTZ,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vehicles" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "fleet_id" UUID,
    "make" VARCHAR(50) NOT NULL,
    "model" VARCHAR(50) NOT NULL,
    "year" INTEGER NOT NULL,
    "battery_capacity_kwh" DECIMAL(6,2) NOT NULL,
    "usable_capacity_kwh" DECIMAL(6,2) NOT NULL DEFAULT 0.0,
    "current_soc_percent" DECIMAL(5,2) NOT NULL DEFAULT 80.0,
    "preferred_connector" "ConnectorType" NOT NULL DEFAULT 'CCS2',
    "base_consumption_kwh_km" DECIMAL(5,3) NOT NULL DEFAULT 0.150,
    "odometer_km" DECIMAL(10,2) NOT NULL DEFAULT 0.0,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vehicles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "charging_stations" (
    "id" UUID NOT NULL,
    "admin_user_id" UUID,
    "provider" VARCHAR(50),
    "provider_station_id" VARCHAR(100),
    "name" VARCHAR(150) NOT NULL,
    "network_name" VARCHAR(100) NOT NULL,
    "address" TEXT NOT NULL,
    "latitude" DECIMAL(9,6) NOT NULL,
    "longitude" DECIMAL(9,6) NOT NULL,
    "location" geography(Point,4326),
    "max_power_kw" DECIMAL(6,2),
    "status" "StationStatus" NOT NULL DEFAULT 'ACTIVE',
    "booking_capability" "BookingCapability" NOT NULL DEFAULT 'UNKNOWN',
    "source_type" "ProviderSourceType" NOT NULL,
    "source_name" VARCHAR(100) NOT NULL,
    "fetched_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "source_updated_at" TIMESTAMPTZ,
    "last_verified_at" TIMESTAMPTZ,
    "expires_at" TIMESTAMPTZ,
    "reliability_score" DECIMAL(3,2),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "charging_stations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "station_connectors" (
    "id" UUID NOT NULL,
    "station_id" UUID NOT NULL,
    "connector_type" "ConnectorType" NOT NULL,
    "power_kw" DECIMAL(6,2),
    "tariff_per_kwh" DECIMAL(6,2),
    "quantity" INTEGER,
    "source_type" "ProviderSourceType" NOT NULL,
    "source_name" VARCHAR(100) NOT NULL,
    "fetched_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "source_updated_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "station_connectors_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "station_availabilities" (
    "id" UUID NOT NULL,
    "station_id" UUID NOT NULL,
    "connector_id" UUID,
    "state" "AvailabilityState" NOT NULL DEFAULT 'UNKNOWN',
    "available_count" INTEGER,
    "total_count" INTEGER,
    "source_type" "ProviderSourceType" NOT NULL,
    "source_name" VARCHAR(100) NOT NULL,
    "source_record_id" VARCHAR(100),
    "fetched_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "observed_at" TIMESTAMPTZ NOT NULL,
    "expires_at" TIMESTAMPTZ,
    "confidence" DECIMAL(3,2),
    "raw_payload_hash" VARCHAR(128),

    CONSTRAINT "station_availabilities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "routes" (
    "id" UUID NOT NULL,
    "trip_id" UUID NOT NULL,
    "provider" VARCHAR(50) NOT NULL,
    "provider_route_id" VARCHAR(100),
    "origin_latitude" DECIMAL(9,6) NOT NULL,
    "origin_longitude" DECIMAL(9,6) NOT NULL,
    "dest_latitude" DECIMAL(9,6) NOT NULL,
    "dest_longitude" DECIMAL(9,6) NOT NULL,
    "distance_meters" INTEGER NOT NULL,
    "duration_seconds" INTEGER NOT NULL,
    "encoded_polyline" TEXT,
    "geometry" geography(LineString,4326),
    "is_selected" BOOLEAN NOT NULL DEFAULT false,
    "source_type" "ProviderSourceType",
    "source_name" VARCHAR(100) NOT NULL,
    "fetched_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "observed_at" TIMESTAMPTZ,
    "expires_at" TIMESTAMPTZ,
    "confidence" DECIMAL(3,2),
    "raw_payload_hash" VARCHAR(128),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "routes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "places" (
    "id" UUID NOT NULL,
    "provider" VARCHAR(50) NOT NULL,
    "provider_place_id" VARCHAR(150) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "category" VARCHAR(50) NOT NULL,
    "address" TEXT,
    "latitude" DECIMAL(9,6) NOT NULL,
    "longitude" DECIMAL(9,6) NOT NULL,
    "location" geography(Point,4326),
    "source_type" "ProviderSourceType" NOT NULL,
    "source_name" VARCHAR(100) NOT NULL,
    "fetched_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "observed_at" TIMESTAMPTZ,
    "expires_at" TIMESTAMPTZ,
    "confidence" DECIMAL(3,2),
    "raw_payload_hash" VARCHAR(128),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "places_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "charging_sessions" (
    "id" UUID NOT NULL,
    "station_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "vehicle_id" UUID NOT NULL,
    "slot_start_time" TIMESTAMPTZ NOT NULL,
    "slot_end_time" TIMESTAMPTZ NOT NULL,
    "energy_delivered_kwh" DECIMAL(6,2),
    "total_cost" DECIMAL(8,2),
    "status" "SessionStatus" NOT NULL DEFAULT 'BOOKED',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "charging_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trips" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "vehicle_id" UUID NOT NULL,
    "start_location_name" VARCHAR(200) NOT NULL,
    "end_location_name" VARCHAR(200) NOT NULL,
    "start_latitude" DECIMAL(9,6) NOT NULL,
    "start_longitude" DECIMAL(9,6) NOT NULL,
    "end_latitude" DECIMAL(9,6) NOT NULL,
    "end_longitude" DECIMAL(9,6) NOT NULL,
    "distance_km" DECIMAL(8,2) NOT NULL,
    "duration_minutes" INTEGER NOT NULL,
    "energy_used_kwh" DECIMAL(6,2) NOT NULL,
    "avg_speed_kmh" DECIMAL(5,2) NOT NULL,
    "cost_incurred" DECIMAL(8,2) NOT NULL,
    "ice_cost_baseline" DECIMAL(8,2) NOT NULL,
    "co2_saved_kg" DECIMAL(8,2) NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "trips_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "battery_health_logs" (
    "id" UUID NOT NULL,
    "vehicle_id" UUID NOT NULL,
    "soh_percent" DECIMAL(5,2) NOT NULL,
    "fast_charge_count" INTEGER NOT NULL DEFAULT 0,
    "total_charge_cycles" INTEGER NOT NULL DEFAULT 0,
    "avg_temperature_c" DECIMAL(4,1) NOT NULL,
    "high_temp_exposure_hrs" DECIMAL(6,1) NOT NULL DEFAULT 0.0,
    "recorded_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "battery_health_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "station_reviews" (
    "id" UUID NOT NULL,
    "station_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "rating" INTEGER NOT NULL,
    "comment" TEXT NOT NULL,
    "fault_reported" BOOLEAN NOT NULL DEFAULT false,
    "fault_details" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "station_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sos_requests" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "vehicle_id" UUID NOT NULL,
    "assigned_support_staff_id" UUID,
    "latitude" DECIMAL(9,6) NOT NULL,
    "longitude" DECIMAL(9,6) NOT NULL,
    "location_address" TEXT NOT NULL,
    "issue_type" "SosIssueType" NOT NULL,
    "notes" TEXT,
    "status" "SosStatus" NOT NULL DEFAULT 'OPEN',
    "resolution_notes" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sos_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_fleet_id_idx" ON "users"("fleet_id");

-- CreateIndex
CREATE INDEX "users_email_idx" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_refresh_token_hash_key" ON "sessions"("refresh_token_hash");

-- CreateIndex
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");

-- CreateIndex
CREATE INDEX "sessions_expires_at_idx" ON "sessions"("expires_at");

-- CreateIndex
CREATE INDEX "vehicles_user_id_idx" ON "vehicles"("user_id");

-- CreateIndex
CREATE INDEX "vehicles_fleet_id_idx" ON "vehicles"("fleet_id");

-- CreateIndex
CREATE INDEX "charging_stations_location_idx" ON "charging_stations" USING GIST ("location");

-- CreateIndex
CREATE INDEX "charging_stations_admin_user_id_idx" ON "charging_stations"("admin_user_id");

-- CreateIndex
CREATE INDEX "charging_stations_status_idx" ON "charging_stations"("status");

-- CreateIndex
CREATE UNIQUE INDEX "charging_stations_provider_provider_station_id_key" ON "charging_stations"("provider", "provider_station_id");

-- CreateIndex
CREATE INDEX "station_connectors_station_id_idx" ON "station_connectors"("station_id");

-- CreateIndex
CREATE INDEX "station_availabilities_station_id_observed_at_idx" ON "station_availabilities"("station_id", "observed_at" DESC);

-- CreateIndex
CREATE INDEX "station_availabilities_connector_id_idx" ON "station_availabilities"("connector_id");

-- CreateIndex
CREATE INDEX "routes_trip_id_idx" ON "routes"("trip_id");

-- CreateIndex
CREATE INDEX "routes_geometry_idx" ON "routes" USING GIST ("geometry");

-- CreateIndex
CREATE INDEX "places_location_idx" ON "places" USING GIST ("location");

-- CreateIndex
CREATE INDEX "places_category_idx" ON "places"("category");

-- CreateIndex
CREATE UNIQUE INDEX "places_provider_provider_place_id_key" ON "places"("provider", "provider_place_id");

-- CreateIndex
CREATE INDEX "charging_sessions_station_id_slot_start_time_slot_end_time_idx" ON "charging_sessions"("station_id", "slot_start_time", "slot_end_time");

-- CreateIndex
CREATE INDEX "charging_sessions_user_id_idx" ON "charging_sessions"("user_id");

-- CreateIndex
CREATE INDEX "charging_sessions_vehicle_id_idx" ON "charging_sessions"("vehicle_id");

-- CreateIndex
CREATE INDEX "trips_user_id_created_at_idx" ON "trips"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "trips_vehicle_id_idx" ON "trips"("vehicle_id");

-- CreateIndex
CREATE INDEX "battery_health_logs_vehicle_id_recorded_at_idx" ON "battery_health_logs"("vehicle_id", "recorded_at");

-- CreateIndex
CREATE INDEX "station_reviews_station_id_idx" ON "station_reviews"("station_id");

-- CreateIndex
CREATE INDEX "station_reviews_user_id_idx" ON "station_reviews"("user_id");

-- CreateIndex
CREATE INDEX "sos_requests_user_id_idx" ON "sos_requests"("user_id");

-- CreateIndex
CREATE INDEX "sos_requests_status_idx" ON "sos_requests"("status");

-- CreateIndex
CREATE INDEX "sos_requests_assigned_support_staff_id_idx" ON "sos_requests"("assigned_support_staff_id");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_fleet_id_fkey" FOREIGN KEY ("fleet_id") REFERENCES "fleets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vehicles" ADD CONSTRAINT "vehicles_fleet_id_fkey" FOREIGN KEY ("fleet_id") REFERENCES "fleets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "charging_stations" ADD CONSTRAINT "charging_stations_admin_user_id_fkey" FOREIGN KEY ("admin_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "station_connectors" ADD CONSTRAINT "station_connectors_station_id_fkey" FOREIGN KEY ("station_id") REFERENCES "charging_stations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "station_availabilities" ADD CONSTRAINT "station_availabilities_station_id_fkey" FOREIGN KEY ("station_id") REFERENCES "charging_stations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "station_availabilities" ADD CONSTRAINT "station_availabilities_connector_id_fkey" FOREIGN KEY ("connector_id") REFERENCES "station_connectors"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "routes" ADD CONSTRAINT "routes_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "charging_sessions" ADD CONSTRAINT "charging_sessions_station_id_fkey" FOREIGN KEY ("station_id") REFERENCES "charging_stations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "charging_sessions" ADD CONSTRAINT "charging_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "charging_sessions" ADD CONSTRAINT "charging_sessions_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trips" ADD CONSTRAINT "trips_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trips" ADD CONSTRAINT "trips_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "battery_health_logs" ADD CONSTRAINT "battery_health_logs_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "station_reviews" ADD CONSTRAINT "station_reviews_station_id_fkey" FOREIGN KEY ("station_id") REFERENCES "charging_stations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "station_reviews" ADD CONSTRAINT "station_reviews_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sos_requests" ADD CONSTRAINT "sos_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sos_requests" ADD CONSTRAINT "sos_requests_vehicle_id_fkey" FOREIGN KEY ("vehicle_id") REFERENCES "vehicles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sos_requests" ADD CONSTRAINT "sos_requests_assigned_support_staff_id_fkey" FOREIGN KEY ("assigned_support_staff_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- ---------------------------------------------------------------------------
-- Hand-written PostGIS / integrity additions (not expressible in schema.prisma)
-- ---------------------------------------------------------------------------

-- Keep `location` derived from latitude/longitude so lat/lng is the single written source.
CREATE OR REPLACE FUNCTION safarai_sync_point_location() RETURNS trigger AS $$
BEGIN
  NEW."location" := ST_SetSRID(ST_MakePoint(NEW."longitude"::float8, NEW."latitude"::float8), 4326)::geography;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER charging_stations_sync_location
  BEFORE INSERT OR UPDATE OF "latitude", "longitude" ON "charging_stations"
  FOR EACH ROW EXECUTE FUNCTION safarai_sync_point_location();

CREATE TRIGGER places_sync_location
  BEFORE INSERT OR UPDATE OF "latitude", "longitude" ON "places"
  FOR EACH ROW EXECUTE FUNCTION safarai_sync_point_location();

-- Coordinate range checks
ALTER TABLE "charging_stations" ADD CONSTRAINT "charging_stations_lat_lng_range"
  CHECK ("latitude" BETWEEN -90 AND 90 AND "longitude" BETWEEN -180 AND 180);
ALTER TABLE "places" ADD CONSTRAINT "places_lat_lng_range"
  CHECK ("latitude" BETWEEN -90 AND 90 AND "longitude" BETWEEN -180 AND 180);

-- Provenance / quantity sanity checks. Unknown stays NULL; zero/negative facts are rejected.
ALTER TABLE "charging_stations" ADD CONSTRAINT "charging_stations_reliability_range"
  CHECK ("reliability_score" IS NULL OR "reliability_score" BETWEEN 0 AND 1);
ALTER TABLE "station_connectors" ADD CONSTRAINT "station_connectors_values_positive"
  CHECK (("power_kw" IS NULL OR "power_kw" > 0)
     AND ("tariff_per_kwh" IS NULL OR "tariff_per_kwh" >= 0)
     AND ("quantity" IS NULL OR "quantity" > 0));
ALTER TABLE "station_availabilities" ADD CONSTRAINT "station_availabilities_counts_valid"
  CHECK (("available_count" IS NULL OR "available_count" >= 0)
     AND ("total_count" IS NULL OR "total_count" >= 0)
     AND ("available_count" IS NULL OR "total_count" IS NULL OR "available_count" <= "total_count")
     AND ("confidence" IS NULL OR "confidence" BETWEEN 0 AND 1));
ALTER TABLE "routes" ADD CONSTRAINT "routes_values_valid"
  CHECK ("distance_meters" >= 0 AND "duration_seconds" >= 0
     AND ("confidence" IS NULL OR "confidence" BETWEEN 0 AND 1));
