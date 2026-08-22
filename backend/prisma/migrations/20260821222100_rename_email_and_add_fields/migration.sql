-- DropIndex
DROP INDEX "User_email_key";

-- AlterTable (Rename email to gsuiteEmail)
ALTER TABLE "User" RENAME COLUMN "email" TO "gsuiteEmail";

-- AlterTable (Add new nullable fields to JuniorProfile)
ALTER TABLE "JuniorProfile" ADD COLUMN     "personalEmail" TEXT,
ADD COLUMN     "photoDriveLink" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "User_gsuiteEmail_key" ON "User"("gsuiteEmail");
