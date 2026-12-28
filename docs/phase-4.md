# Phase 4 · Food and water

**December 28, 2026 · v0.4.0** · [Open Tempo](https://andycheng233.github.io/fitness_app/)

## Start here

1. Open your existing installation online and let the new version download. Close all Tempo windows, reopen and check Settings for **Ready offline**. Keep this installation and its data. Export a backup before switching phones.
2. Open **Food → Nutrition goals** to set any calorie, macro or water targets you want. You can skip setup and log immediately.
3. Tap **Log food** on Today or the plus next to a meal on Food. Search common foods, select a brand in Brands, create a food from a label, or use Quick calories. Check the displayed unit and quantity before adding.
4. Switch days with the arrows or tap the date. Tap a meal item to change its portion, change the meal or delete it. The copy icon brings another day’s meal into the selected meal.
5. Tap **Save as recipe** under a meal, or **New recipe** to start with individual ingredients. Set the total yield. **Log food → Recipes** lets you reuse, favorite or edit the recipe.
6. Add water with the preset buttons or choose **Manage** for an exact amount, edits or removal. Tap the water total on Today to open the water log.
7. Use **Food → Weekly nutrition** or **Progress → Nutrition trends** to compare weeks. Wait for **Synced** before switching devices.

## 4A · Profile and targets

- Daily calorie, protein, carbohydrate, fat and hydration goals are optional and dated. Changes begin today. The current weight and goal weight fields share the existing weight tracker. Changing the current weight records today’s weigh-in.
- The optional adult maintenance preview uses the [2023 Dietary Reference Intakes for Energy](https://www.ncbi.nlm.nih.gov/books/NBK591021/), height in cm and weight converted to kg. The example macro split uses 25% protein, 45% carbohydrate and 30% fat. Applying the estimate fills editable fields. Save explicitly to accept.
- The estimate is for adults 19 and older who are not pregnant or breastfeeding. It is approximate. The saved goal and preferred pace are reference fields. Tempo does not prescribe a deficit, surplus or water goal.

## 4B · Diary and water

- Breakfast, lunch, dinner and snacks support quick calories, labels, edits, deletion and backdating. Entries save a local date, zone, portion and copy of the nutrition values. Changing a saved food or recipe leaves previous meals unchanged.
- A dash indicates unknown macros. A plus after a number indicates a partial total. Grams and ounces convert by weight. Milliliters and US fluid ounces convert by volume. Servings use the conversion on the selected food.
- Water logs are separate from food. Each drink is stored in milliliters and can be displayed in either unit.

## 4C · Search

- Source data is a dated snapshot of [USDA FoodData Central](https://fdc.nal.usda.gov/download-datasets/) under [CC0](https://fdc.nal.usda.gov/api-guide/). The local search covers 13,224 common foods from SR Legacy (April 2018) and FNDDS (2021–2023). The brand index covers 829,371 products from 48,304 brands in the October 2026 branded release. Verify against the package because names, portion sizes and formulas change.
- This implementation uses static data instead of a live API. Common foods and the brand index install with the app. Selecting a brand fetches one compressed group of products from GitHub Pages, cached on demand. First use of a group requires connectivity. A browser cache eviction or app update may require another download. Favorites, logged foods and recipes keep their own copies.
- The app searches on the device. The static host receives file requests without search text. No USDA credentials, new Supabase table, Edge Function or paid service is needed. Barcode scanning was deferred.
- To reproduce the catalog, download the three matching CSV archives, keep them outside the repository and run `python3 scripts/food_catalog.py /path/to/archives` from the repository root. The generator reads USDA nutrient IDs for calories, protein, carbohydrates and fat, joins portions, omits discontinued products and unusable records, and groups matching brand records. A future refresh should change the versioned data directory in the generator, client, service worker and build configuration together.

## 4D · Meals and recipes

Ingredient quantities and serving yield determine per-serving totals. A saved recipe can be added with one tap from the diary, or opened to choose a different quantity and meal. Recent foods, favorites, recipes and manual entries are available offline.

## 4E · Weekly review

The Monday–Sunday chart shows daily calorie intake, the target in effect that day and recorded body weight. Tap a day for details. Weekly totals, daily averages, macro energy distribution, water, calorie target consistency and training versus non-training comparisons use logged days only. The consistency band is within 10% of the user’s calorie target. Unknown macros are excluded from affected averages. Partial days can lower averages.

## 4F · Sync and continuity

- Food logging counts once per local date toward the existing daily streak. Water alone does not earn a streak. Weekly training goals still count completed workouts only.
- Entries, saved foods, recipes, hydration and dated profiles use the existing device log, signed-in sync and JSON backup. Independent changes merge by entry ID or profile day. Competing edits to one entry pause sync for review. Backups contain private data. An older backup can replace the nutrition log after confirmation.
- Existing installations require no account or database migration. A signed-in account continues to sync the full private log, so very long histories will eventually need smaller per-entry updates.

## Verification and limitations

All 25 automated tests passed locally. Checks cover the production build, local database policies, an offline upgrade with an active workout, phone and desktop layouts, unit conversion, targets, missing macros, four meals, water edits, recipe portions, meal copying, catalog caching, streaks, backup restore and two-device merge behavior. Browser tests use synthetic data and isolated Chrome profiles with simulated account responses. Physical phones, real account sync across devices and individual grocery label coverage remain field checks.
