-- Keep the original attribution when its video is detached.
ALTER TABLE "Recipe" ADD COLUMN "hideSourceVideo" BOOLEAN NOT NULL DEFAULT false;
