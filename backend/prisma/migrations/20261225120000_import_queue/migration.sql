-- The import row is the queue: what to recognize, how many times it was started and who is working on it now.
ALTER TABLE "RecipeImport" ADD COLUMN "input" JSONB,
ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "lockedUntil" TIMESTAMP(3);
