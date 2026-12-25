import type { BASE_CATEGORY_KEYS, BASE_TAG_KEYS } from "../config/defaults";
import type { FOODS } from "../config/foods";

type Category = (typeof BASE_CATEGORY_KEYS)[number];
type Tag = (typeof BASE_TAG_KEYS)[number];

// Рецепт с правильными ответами для npm run check:recipes
export interface SampleRecipe {
    name: string;
    language: string;
    text: string;
    // Подходящие разделы: у некоторых блюд их несколько
    categories: Category[];
    // Теги, которые обязаны быть, и те, что были бы ошибкой. Остальные — дело вкуса
    tags?: Tag[];
    wrongTags?: Tag[];
    // Сколько порций. Диапазон — в тексте их нет, ИИ должен оценить
    servings: number | [number, number];
    // Сколько чего съедят, в граммах: по этому весу считаем правильное КБЖУ всего блюда
    grams?: Partial<Record<keyof typeof FOODS, number>>;
    // Калории на порцию написаны в самом рецепте
    calories?: number;
}

export const SAMPLES: SampleRecipe[] = [
    {
        name: "Шарлотка на сметане",
        language: "ru",
        text: `Шарлотка с яблоками на сметане 🍎 Моя любимая! Яйца — 4 шт., сахар — 200 г, мука — 200 г, сметана — 100 г, яблоки — 4 шт. среднего размера, разрыхлитель — 1 ч. л.
Яйца взбить с сахаром добела, добавить сметану, муку с разрыхлителем. Яблоки нарезать и выложить в форму, залить тестом. Выпекать при 180 градусах 40 минут. Подписывайтесь на канал!`,
        categories: ["Baking", "Desserts"],
        wrongTags: ["vegan", "sugarFree", "noBake"],
        servings: [6, 12],
        grams: { egg: 200, sugar: 200, flour: 200, sour_cream: 100, apple: 640, baking_powder: 5 },
    },
    {
        name: "Борщ",
        language: "ru",
        text: `Борщ на 6 порций. Говядина 500 г, свёкла 2 шт, капуста 300 г, картофель 3 шт, морковь 1 шт, лук 1 шт, томатная паста 2 ст.л., масло подсолнечное 2 ст.л., вода 2 л, соль, перец по вкусу.
Мясо залить водой и варить полтора часа. Свёклу, морковь и лук обжарить на масле с томатной пастой. В бульон положить картофель, через 10 минут капусту, затем зажарку. Варить ещё 15 минут. Подавать со сметаной.`,
        categories: ["Soups"],
        wrongTags: ["vegan", "quick", "noBake"],
        servings: 6,
        grams: { beef: 500, beet: 300, cabbage: 300, potato: 390, carrot: 75, onion: 100, tomato_paste: 33, oil_sunflower: 28 },
    },
    {
        name: "Карри из нута",
        language: "ru",
        text: `Карри из нута на кокосовом молоке, 4 порции
Нут консервированный (без жидкости) — 480 г
Кокосовое молоко — 400 мл
Томаты в собственном соку — 400 г
Лук — 1 шт.
Чеснок — 3 зубчика
Имбирь — 20 г
Оливковое масло — 2 ст. л.
Перец чили — 1 шт.
Лук, чеснок, имбирь и чили обжарить в масле 5 минут. Добавить томаты и нут, тушить 10 минут. Влить кокосовое молоко, прогреть 5 минут. Острое и сытное!`,
        categories: ["Veg", "Soups"],
        tags: ["vegan", "spicy"],
        servings: 4,
        grams: { chickpeas_canned: 480, coconut_milk: 388, tomato_canned: 400, onion: 100, garlic: 12, ginger: 20, oil_olive: 28, chili: 15 },
    },
    {
        name: "Чизкейк без выпечки",
        language: "ru",
        text: `Чизкейк без выпечки (8 порций): печенье 200 г, сливочное масло 100 г, творожный сыр 500 г, сливки 33% 200 мл, сахарная пудра 100 г, желатин 10 г, вода 60 мл.
Печенье измельчить, смешать с растопленным маслом, утрамбовать в форму. Желатин залить водой, дать набухнуть и растопить. Сыр взбить с пудрой, ввести взбитые сливки и желатин. Вылить на основу и убрать в холодильник на 5 часов.`,
        categories: ["Desserts"],
        tags: ["noBake"],
        wrongTags: ["vegan", "sugarFree", "quick"],
        servings: 8,
        grams: { cookies: 200, butter: 100, cream_cheese: 500, cream_33: 196, sugar_powdered: 100, gelatin: 10 },
    },
    {
        name: "Греческий салат",
        language: "ru",
        text: `Греческий салат за 10 минут на двоих. Помидоры 300 г, огурцы 200 г, сладкий перец 1 шт, красный лук половинка, фета 150 г, маслины 60 г, оливковое масло 3 ст. л., лимонный сок 1 ст.л.
Овощи крупно нарезать, сверху положить кубики феты и маслины, полить маслом и соком.`,
        categories: ["Salads"],
        tags: ["quick"],
        wrongTags: ["vegan"],
        servings: 2,
        grams: { tomato: 300, cucumber: 200, pepper_bell: 130, onion: 50, feta: 150, olives: 60, oil_olive: 41, lemon_juice: 15 },
    },
    {
        name: "Карбонара, английский текст",
        language: "ru",
        text: `Classic Spaghetti Carbonara. Serves 4. Ingredients: 14 oz spaghetti, 6 oz bacon, 4 large eggs, 1 cup grated Parmesan, 2 cloves garlic, black pepper to taste.
Boil the pasta until al dente. Fry the bacon with garlic until crisp. Whisk eggs and cheese. Toss hot pasta with bacon, take off the heat and stir in the egg mixture. Ready in 25 minutes.`,
        categories: ["Pasta"],
        tags: ["quick"],
        wrongTags: ["vegan"],
        servings: 4,
        grams: { pasta_dry: 397, bacon: 170, egg: 200, parmesan: 100, garlic: 8 },
    },
    {
        name: "Сырники",
        language: "ru",
        text: `СЫРНИКИ на завтрак. Нужно: творог 5% 500 г, 1 яйцо, 3 столовые ложки сахара, 4 столовые ложки муки, масло растительное для жарки. Размять творог, смешать с яйцом, сахаром и мукой. Сформировать сырники, обжарить на среднем огне по 3 минуты с каждой стороны. Выходит 3 порции`,
        categories: ["Breakfast", "Desserts"],
        wrongTags: ["vegan", "sugarFree"],
        servings: 3,
        grams: { cottage_cheese: 500, egg: 50, sugar: 38, flour: 33, oil_sunflower: 15 },
    },
    {
        name: "Овсяное печенье с бананом",
        language: "ru",
        text: `Печенье из трёх ингредиентов! Без муки и сахара. 2 спелых банана, 150 г овсяных хлопьев, 50 г грецких орехов. Бананы размять вилкой, добавить хлопья и рубленые орехи. Сформировать 12 печений и печь 15 минут при 180.`,
        categories: ["Baking", "Desserts"],
        tags: ["vegan", "sugarFree"],
        wrongTags: ["noBake"],
        servings: 12,
        grams: { banana: 240, oats: 150, walnuts: 50 },
    },
    {
        name: "Котлеты",
        language: "ru",
        text: `Домашние котлеты
Фарш свиной 600 грамм
Батон 100 гр
Молоко 100 мл
Лук 1 штука
Яйцо 1
Масло растительное для жарки 3 ст л
Соль и перец
Батон замочить в молоке, отжать. Лук натереть. Всё смешать, слепить котлеты, обжарить с двух сторон по 5 минут, накрыть крышкой и довести до готовности 10 минут. На 5 порций.`,
        categories: ["Meat"],
        wrongTags: ["vegan", "noBake"],
        servings: 5,
        grams: { pork_ground: 600, bread_white: 100, milk: 103, onion: 100, egg: 50, oil_sunflower: 25 },
    },
    {
        name: "Чечевичный суп, немецкий язык",
        language: "de",
        text: `Rote Linsensuppe für 4 Personen. 250 g rote Linsen, 2 Karotten, 1 Zwiebel, 1 EL Tomatenmark, 2 EL Olivenöl, 1 l Gemüsebrühe, Saft einer halben Zitrone.
Zwiebel und Karotten würfeln und im Öl anbraten. Tomatenmark und Linsen zugeben, mit Brühe ablöschen und 20 Minuten köcheln. Pürieren und mit Zitronensaft abschmecken.`,
        categories: ["Soups"],
        tags: ["vegan"],
        servings: 4,
        grams: { lentils: 250, carrot: 150, onion: 100, tomato_paste: 16, oil_olive: 28, broth_vegetable: 1000, lemon_juice: 20 },
    },
    {
        name: "Морковный салат с мёдом",
        language: "ru",
        text: `Салат из моркови с орехами, 2 порции. Морковь 300 г, грецкие орехи 40 г, изюм 30 г, мёд 1 ст. л., оливковое масло 1 ст. л., сок лимона 1 ст. л. Морковь натереть, добавить орехи и изюм, заправить мёдом, маслом и соком.`,
        categories: ["Salads"],
        wrongTags: ["vegan", "sugarFree"],
        servings: 2,
        grams: { carrot: 300, walnuts: 40, raisins: 30, honey: 21, oil_olive: 14, lemon_juice: 15 },
    },
    {
        name: "Острые крылышки",
        language: "ru",
        text: `Крылышки как в баре, очень острые 🔥🔥 1 кг куриных крыльев, 60 г сливочного масла, 3 ст.л. острого соуса, 1 чайная ложка молотого чили. Крылья запечь в духовке 45 минут при 200. Масло растопить с соусом и чили, обвалять крылья. На 4 человека.`,
        categories: ["Poultry", "Snacks"],
        tags: ["spicy"],
        wrongTags: ["vegan", "quick", "noBake"],
        servings: 4,
        // Без костей съедят около 540 г
        grams: { chicken_wing: 540, butter: 60 },
    },
    {
        name: "Оладьи, субтитры видео",
        language: "ru",
        text: `всем привет сегодня готовим пышные оладьи на кефире берём стакан кефира одно яйцо две столовые ложки сахара щепотку соли размешиваем добавляем половину чайной ложки соды и стакан муки тесто должно быть густое жарим на растительном масле нам понадобится где-то две ложки с двух сторон до золотистой корочки получается на троих ставьте лайк`,
        categories: ["Breakfast", "Baking", "Desserts"],
        wrongTags: ["vegan", "sugarFree"],
        servings: 3,
        grams: { kefir: 255, egg: 50, sugar: 26, flour: 145, oil_sunflower: 28 },
    },
    {
        name: "Запеканка с КБЖУ на 100 г",
        language: "ru",
        text: `Творожная запеканка ПП, 4 порции. КБЖУ на 100 г: 110 ккал, белки 13, жиры 4, углеводы 6. Творог 5% 600 г, яйца 2 шт, манка 40 г, подсластитель по вкусу. Всё смешать блендером, вылить в форму, запекать 35 минут при 180 градусах.`,
        categories: ["Breakfast", "Desserts", "Baking"],
        wrongTags: ["vegan", "noBake"],
        servings: 4,
        // 740 г × 110 ккал / 4 порции
        calories: 204,
    },
    {
        name: "Том ям",
        language: "ru",
        text: `Том ям с креветками на 3 порции: креветки очищенные 300 г, шампиньоны 200 г, кокосовое молоко 200 мл, куриный бульон 700 мл, паста том ям 2 ст. л., лайм 1 шт., рыбный соус 1 ст. л., чили 2 шт., кинза. Бульон довести до кипения, добавить пасту и грибы, варить 5 минут. Добавить креветки, кокосовое молоко и чили, варить 3 минуты. Заправить соком лайма и рыбным соусом.`,
        categories: ["Soups", "Seafood"],
        tags: ["spicy"],
        wrongTags: ["vegan"],
        servings: 3,
        grams: { shrimp: 300, mushrooms: 200, coconut_milk: 194, broth_chicken: 700, fish_sauce: 18, lemon_juice: 30, chili: 30 },
    },
    {
        name: "Компот",
        language: "ru",
        text: `Компот из вишни. Вишня 500 г, сахар 150 г, вода 2 литра. Воду вскипятить, положить вишню и сахар, варить 5 минут, дать настояться. 8 стаканов.`,
        categories: ["Drinks"],
        wrongTags: ["sugarFree", "spicy"],
        servings: 8,
        grams: { cherry_sour: 500, sugar: 150 },
    },
    {
        name: "Хумус",
        language: "ru",
        text: `Хумус на 6 порций: нут варёный или консервированный 400 г, тахини 80 г, сок одного лимона, 2 зубчика чеснока, 3 ст. л. оливкового масла, зира, соль. Всё пробить в блендере до гладкости, при подаче полить маслом.`,
        categories: ["Snacks", "Veg", "Sauces"],
        tags: ["vegan"],
        servings: 6,
        grams: { chickpeas_canned: 400, tahini: 80, lemon_juice: 40, garlic: 8, oil_olive: 41 },
    },
    {
        name: "Плов",
        language: "ru",
        text: `Плов с бараниной, 8 порций. Баранина 800 г (мякоть), рис 700 г, морковь 700 г, лук 3 шт., масло растительное 150 мл, чеснок 1 головка, зира, барбарис, соль. Мясо обжарить в масле, добавить лук и морковь соломкой, залить водой и тушить 40 минут. Всыпать рис, залить водой на палец выше и томить 30 минут.`,
        categories: ["Meat", "Porridge"],
        wrongTags: ["vegan", "quick", "noBake"],
        servings: 8,
        grams: { lamb: 800, rice: 700, carrot: 700, onion: 300, oil_sunflower: 138, garlic: 40 },
    },
    {
        name: "Панкейки, английский текст",
        language: "en",
        text: `Fluffy buttermilk pancakes, serves 4. 2 cups all-purpose flour, 3 tablespoons sugar, 2 teaspoons baking powder, 2 cups buttermilk, 2 large eggs, 4 tablespoons melted butter. Whisk the dry ingredients, stir in the wet ones, cook on a griddle 2 minutes per side.`,
        categories: ["Breakfast", "Baking", "Desserts"],
        wrongTags: ["vegan", "sugarFree"],
        servings: 4,
        grams: { flour: 250, sugar: 38, baking_powder: 9, buttermilk: 490, egg: 100, butter: 57 },
    },
];
