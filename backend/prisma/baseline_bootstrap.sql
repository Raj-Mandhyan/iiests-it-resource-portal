-- Idempotent Baseline Schema Bootstrap for Fresh Staging / Disaster-Recovery Databases
--
-- WHY THIS EXISTS:
-- Historical migration `20260813151524_init` created only `Subject` and `Resource`,
-- while `20260821222100_rename_email_and_add_fields` altered `User` and `JuniorProfile`
-- (which had been pushed earlier via `prisma db push`).
--
-- DO NOT run `prisma migrate reset` against production.
-- Use this file ONLY when provisioning a BRAND-NEW empty database (staging/DR),
-- then mark historical migrations as applied per DATABASE_MIGRATION_GUIDE.md.

DO $$ BEGIN
    CREATE TYPE "ResourceType" AS ENUM ('NOTES', 'SYLLABUS', 'LAB', 'QUESTION_PAPER', 'REFERENCE');
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    CREATE TYPE "Role" AS ENUM ('ADMIN', 'JUNIOR');
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "Subject" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT,
    "semester" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Subject_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "Resource" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "type" "ResourceType" NOT NULL,
    "fileUrl" TEXT NOT NULL,
    "subjectId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "Resource_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "User" (
    "id" TEXT NOT NULL,
    "name" TEXT,
    "gsuiteEmail" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'ADMIN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "JuniorProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "city" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "hostel" TEXT NOT NULL,
    "room" TEXT,
    "hobbies" TEXT NOT NULL,
    "dateOfBirth" TIMESTAMP(3),
    "bio" TEXT,
    "interests" TEXT,
    "github" TEXT,
    "linkedin" TEXT,
    "personalEmail" TEXT,
    "photoDriveLink" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "JuniorProfile_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "User_gsuiteEmail_key" ON "User"("gsuiteEmail");
CREATE UNIQUE INDEX IF NOT EXISTS "JuniorProfile_userId_key" ON "JuniorProfile"("userId");
CREATE INDEX IF NOT EXISTS "Subject_semester_idx" ON "Subject"("semester");
CREATE INDEX IF NOT EXISTS "Resource_subjectId_idx" ON "Resource"("subjectId");
CREATE INDEX IF NOT EXISTS "Resource_type_idx" ON "Resource"("type");

DO $$ BEGIN
    ALTER TABLE "Resource" ADD CONSTRAINT "Resource_subjectId_fkey"
        FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
    ALTER TABLE "JuniorProfile" ADD CONSTRAINT "JuniorProfile_userId_fkey"
        FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;
