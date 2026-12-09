ALTER TABLE "users"
  ADD COLUMN "credential_version" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "recovery_digest" VARCHAR(64),
  ADD COLUMN "recovery_expires_at" TIMESTAMPTZ;
CREATE UNIQUE INDEX "users_recovery_digest_key" ON "users" ("recovery_digest");
