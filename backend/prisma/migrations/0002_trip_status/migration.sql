-- CreateEnum
CREATE TYPE "TripStatus" AS ENUM ('DRAFT', 'PLANNING', 'PLANNED', 'ACTIVE', 'PAUSED', 'COMPLETED', 'CANCELLED');

-- AlterTable
ALTER TABLE "trips" ADD COLUMN     "status" "TripStatus" NOT NULL DEFAULT 'DRAFT';

