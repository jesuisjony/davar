ALTER TABLE "assemblies" ADD COLUMN IF NOT EXISTS "established_year" smallint;

ALTER TABLE "assemblies" DROP CONSTRAINT IF EXISTS "assembly_established_year";
ALTER TABLE "assemblies" ADD CONSTRAINT "assembly_established_year" CHECK ("established_year" IS NULL OR "established_year" BETWEEN 1800 AND 2100);
