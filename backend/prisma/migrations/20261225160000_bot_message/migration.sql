-- The bot's message with the "Review and save" button: it is edited once the draft is saved or deleted.
ALTER TABLE "RecipeImport" ADD COLUMN "botMessage" JSONB;
