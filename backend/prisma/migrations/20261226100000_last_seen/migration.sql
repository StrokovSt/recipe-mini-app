-- Last visit, updated at most once an hour. NULL: has not visited since this migration.
ALTER TABLE "User" ADD COLUMN "lastSeenAt" TIMESTAMP(3);
