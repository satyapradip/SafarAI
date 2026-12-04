BEGIN;

ALTER TABLE "users" ADD COLUMN "data_deletion_requested_at" TIMESTAMPTZ;
ALTER TABLE "trips" ADD COLUMN "journal_note" VARCHAR(4000);
ALTER TABLE "trips" ADD COLUMN "completion_vehicle_mode" VARCHAR(8),
  ADD CONSTRAINT "trips_completion_vehicle_mode_valid" CHECK ("completion_vehicle_mode" IN ('EV', 'PETROL'));

CREATE TABLE "trip_expenses" (
  "id" UUID NOT NULL,
  "trip_id" UUID NOT NULL,
  "details" JSONB NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "trip_expenses_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "trip_expenses_trip_id_fkey" FOREIGN KEY ("trip_id") REFERENCES "trips"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "trip_expenses_details_object" CHECK (jsonb_typeof("details") = 'object')
);

CREATE INDEX "trip_expenses_trip_id_created_at_id_idx" ON "trip_expenses"("trip_id", "created_at", "id");

COMMIT;
