-- Forward performance index migration (non-destructive, safe for existing production data)
-- NOTE: Does NOT rewrite previously applied migrations. See DATABASE_MIGRATION_GUIDE.md
-- for staging/DR baselining procedures and EXPLAIN ANALYZE verification steps.

-- 1. Composite & sort B-tree indexes aligned with Prisma query patterns
CREATE INDEX IF NOT EXISTS "Subject_semester_name_idx" ON "Subject"("semester", "name");
CREATE INDEX IF NOT EXISTS "Resource_createdAt_idx" ON "Resource"("createdAt");
CREATE INDEX IF NOT EXISTS "Resource_subjectId_createdAt_idx" ON "Resource"("subjectId", "createdAt");
CREATE INDEX IF NOT EXISTS "Resource_type_createdAt_idx" ON "Resource"("type", "createdAt");
CREATE INDEX IF NOT EXISTS "User_role_createdAt_idx" ON "User"("role", "createdAt");

-- 2. PostgreSQL pg_trgm extension and GIN trigram indexes for ILIKE '%term%' substring search
-- Neon PostgreSQL supports pg_trgm out of the box.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS "Subject_name_trgm_idx" ON "Subject" USING GIN ("name" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Subject_code_trgm_idx" ON "Subject" USING GIN ("code" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Resource_title_trgm_idx" ON "Resource" USING GIN ("title" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "Resource_description_trgm_idx" ON "Resource" USING GIN ("description" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "JuniorProfile_fullName_trgm_idx" ON "JuniorProfile" USING GIN ("fullName" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "JuniorProfile_city_trgm_idx" ON "JuniorProfile" USING GIN ("city" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "JuniorProfile_state_trgm_idx" ON "JuniorProfile" USING GIN ("state" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "JuniorProfile_hostel_trgm_idx" ON "JuniorProfile" USING GIN ("hostel" gin_trgm_ops);
