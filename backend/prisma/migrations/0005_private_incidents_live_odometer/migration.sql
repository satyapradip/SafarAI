BEGIN;

ALTER TABLE "trips" ADD COLUMN "odometer_distance_km" DECIMAL(8,2),
  ADD CONSTRAINT "trips_live_odometer_distance_valid" CHECK (
    "odometer_distance_km" IS NULL OR
    ("odometer_distance_km" >= 0 AND "source_intent_id" IS NOT NULL AND "status" = 'COMPLETED')
  );

CREATE TABLE "sos_incidents" (
  "id" UUID NOT NULL,
  "owner_user_id" UUID NOT NULL,
  "latitude" DOUBLE PRECISION NOT NULL,
  "longitude" DOUBLE PRECISION NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expires_at" TIMESTAMPTZ NOT NULL,
  CONSTRAINT "sos_incidents_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "sos_incidents_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "sos_incidents_coordinates_valid" CHECK ("latitude" BETWEEN -90 AND 90 AND "longitude" BETWEEN -180 AND 180),
  CONSTRAINT "sos_incidents_expiry_valid" CHECK ("expires_at" > "created_at")
);

CREATE INDEX "sos_incidents_owner_user_id_created_at_idx" ON "sos_incidents"("owner_user_id", "created_at");
CREATE INDEX "sos_incidents_expires_at_idx" ON "sos_incidents"("expires_at");

COMMIT;
