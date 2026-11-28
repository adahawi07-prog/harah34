-- CreateEnum
CREATE TYPE "MediaStatus" AS ENUM ('PENDING_UPLOAD', 'READY');

-- AlterTable
ALTER TABLE "Media" ADD COLUMN     "caption" TEXT,
ADD COLUMN     "contentType" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "sizeBytes" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "status" "MediaStatus" NOT NULL DEFAULT 'PENDING_UPLOAD',
ADD COLUMN     "uploadedById" TEXT;

-- AlterTable
ALTER TABLE "Player" ADD COLUMN     "idVerifiedAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Media_playerId_status_idx" ON "Media"("playerId", "status");

-- AddForeignKey
ALTER TABLE "Media" ADD CONSTRAINT "Media_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
