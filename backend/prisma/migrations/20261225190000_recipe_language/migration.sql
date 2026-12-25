-- Recipe language: NULL means "same as the interface".
ALTER TABLE "User" ADD COLUMN "recipeLanguage" TEXT;
-- Language of the base category and tag names. NULL: Russian, the only one before this migration.
ALTER TABLE "User" ADD COLUMN "baseLanguage" TEXT;

-- Base categories and tags are renamed with the recipe language. NULL: created or renamed by the user.
ALTER TABLE "Category" ADD COLUMN "baseKey" TEXT;
ALTER TABLE "Tag" ADD COLUMN "baseKey" TEXT;

UPDATE "Category" SET "baseKey" = base.key FROM (VALUES
    ('Soups', 'Супы'),
    ('Baking', 'Выпечка'),
    ('Desserts', 'Десерты'),
    ('Salads', 'Салаты'),
    ('Pasta', 'Паста'),
    ('Meat', 'Мясные блюда'),
    ('Fish', 'Рыба'),
    ('Breakfast', 'Завтраки'),
    ('Veg', 'Вегетарианское'),
    ('Drinks', 'Напитки'),
    ('Poultry', 'Птица'),
    ('Seafood', 'Морепродукты'),
    ('Snacks', 'Закуски'),
    ('Porridge', 'Гарниры и крупы'),
    ('Sauces', 'Соусы'),
    ('Preserves', 'Заготовки'),
    ('Misc', 'Разное')
) AS base(key, name) WHERE "Category"."name" = base.name;

UPDATE "Tag" SET "baseKey" = base.key FROM (VALUES
    ('quick', 'быстро'),
    ('easy', 'просто'),
    ('noBake', 'без выпечки'),
    ('sugarFree', 'без сахара'),
    ('vegan', 'веганское'),
    ('spicy', 'острое'),
    ('festive', 'на праздник'),
    ('healthy', 'полезное питание')
) AS base(key, name) WHERE "Tag"."name" = base.name;
