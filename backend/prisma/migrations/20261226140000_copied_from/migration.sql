-- The recipe a copy was made from: opening the same Telegraph link again finds the saved copy.
ALTER TABLE "Recipe" ADD COLUMN "copiedFrom" TEXT;
ALTER TABLE "Draft" ADD COLUMN "copiedFrom" TEXT;
