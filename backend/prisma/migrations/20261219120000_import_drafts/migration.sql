-- AlterTable
ALTER TABLE "Draft" ADD COLUMN "importKind" TEXT;

-- AlterTable
ALTER TABLE "RecipeImport" ADD COLUMN "draftId" TEXT;
