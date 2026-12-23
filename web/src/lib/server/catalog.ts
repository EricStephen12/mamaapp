import 'server-only';
import { getCulinaryRegion, type CulinaryRegion } from '@/lib/countries';
import { pickOneRandomPlaceholder, pickRandomPlaceholders } from '@/lib/placeholders';
import type { GoalId, GoalOption, MealItem, MealPeriod } from '@/lib/types';

/**
 * SERVER-ONLY REGIONAL CATALOG.
 * Used for instant 0ms geo-aware cold-start SSR before/alongside live OpenRouter AI dishes.
 * Every dish uses randomized food photography placeholders (never static local hero placeholders)
 * and resolves live TikTok cooking clips via /api/video.
 */
export const GOALS: GoalOption[] = [
  { id: 'muscle_gym', label: 'Gym Muscle', shortLabel: 'Gym Muscle', note: 'High protein recovery meals' },
  { id: 'curves_glutes', label: 'Curves & Hips', shortLabel: 'Curves & Hips', note: 'Protein paired with slow carbs' },
  { id: 'reduce_weight', label: 'Slim & Debloat', shortLabel: 'Slim', note: 'Light, filling, high-satiety plates' },
  { id: 'clear_skin', label: 'Clear Skin', shortLabel: 'Clear Skin', note: 'Omega-rich fish, greens, low grease' },
  { id: 'add_weight', label: 'Clean Bulk', shortLabel: 'Clean Bulk', note: 'Dense real-food calories' },
  { id: 'balanced', label: 'Daily Energy', shortLabel: 'Balanced', note: 'Steady meals with zero crash' },
];

interface RegionalCatalogMeal extends Omit<MealItem, 'video' | 'poster' | 'author'> {
  /** If set, shown specifically to visitors in these culinary regions. If omitted, universal. */
  regions?: CulinaryRegion[];
}

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

const GOAL_MEALS: Record<GoalId, RegionalCatalogMeal[]> = {
  balanced: [
    // --- North America (US / Canada) ---
    {
      id: 'us-bal-1',
      regions: ['north_america'],
      title: 'Chipotle Honey Chicken Rice Bowl',
      tag: 'Weeknight Favorite · ~38g Protein',
      time: 16,
      estCostUsd: 3.4,
      timeOfDay: 'dinner',
      mamaTip: 'Char the chicken thigh pieces undisturbed for 4 minutes so the honey-chipotle glaze caramelizes.',
      ingredients: [['Chicken Thighs or Breast', '200g'], ['Jasmine Rice', '1 cup'], ['Avocado & Corn Salsa', '3/4 cup'], ['Chipotle & Honey', '1 tbsp']],
      steps: ['Sear seasoned diced chicken in a hot pan for 6 mins until charred at the edges.', 'Glaze with honey, chipotle, and lime juice for 90 seconds.', 'Spoon over warm rice with avocado and corn salsa.'],
    },
    {
      id: 'us-bal-2',
      regions: ['north_america', 'uk_europe_anz'],
      title: 'Avocado Sourdough & Jammy Eggs',
      tag: 'Clean Morning · 8 min',
      time: 8,
      estCostUsd: 2.3,
      timeOfDay: 'morning',
      mamaTip: 'Boil eggs exactly 6.5 minutes and shock in cold water for a bright jammy yolk.',
      ingredients: [['Sourdough Bread', '2 slices'], ['Ripe Avocado', '1/2'], ['Eggs', '2 large'], ['Chili Flakes & Lemon', '1 tsp']],
      steps: ['Simmer eggs gently for 6.5 mins, peel, and halve.', 'Smash avocado with lemon and sea salt over toasted sourdough, then top with jammy eggs.'],
    },
    {
      id: 'us-bal-3',
      regions: ['north_america'],
      title: 'Crispy Salmon Avocado Rice Bowl',
      tag: 'Viral Bowl · Omega-3',
      time: 14,
      estCostUsd: 4.1,
      timeOfDay: 'lunch',
      mamaTip: 'Cube the salmon before searing so every bite gets crispy golden edges in half the time.',
      ingredients: [['Salmon Fillet', '170g'], ['Warm Rice', '1 cup'], ['Cucumber & Avocado', '1 cup'], ['Sriracha Yogurt Drizzle', '1 tbsp']],
      steps: ['Cube salmon, toss with garlic and soy, and sear 5 mins until crisp.', 'Layer warm rice, cucumber, avocado, and salmon cubes; finish with light spicy yogurt drizzle.'],
    },
    {
      id: 'us-bal-4',
      regions: ['north_america'],
      title: 'Turkey Taco Skillet Bowl',
      tag: '1 Pan · 15 min',
      time: 15,
      estCostUsd: 3.1,
      timeOfDay: 'dinner',
      mamaTip: 'Squeeze fresh lime right off the burner to wake up the cumin and chili spices.',
      ingredients: [['Lean Ground Turkey', '190g'], ['Black Beans & Corn', '3/4 cup'], ['Pico de Gallo & Avocado', '1/2 cup'], ['Taco Spices & Lime', '1 tbsp']],
      steps: ['Brown ground turkey with cumin, paprika, and garlic for 7 mins.', 'Fold in warm black beans and corn for 3 mins, then top with fresh pico and avocado.'],
    },
    // --- Africa (Nigeria / Ghana / Kenya / South Africa) ---
    {
      id: 'web-bal-1',
      regions: ['africa'],
      title: 'Dodo & Peppered Eggs',
      tag: 'Everyday Fuel · 1 Pan',
      time: 10,
      estCostUsd: 1.9,
      timeOfDay: 'morning',
      mamaTip: 'Sweet golden plantain + savory peppered eggs never misses.',
      ingredients: [['Ripe Plantain', '1 medium'], ['Eggs', '2 large'], ['Scotch Bonnet, Tomato & Onion', '1/2 cup']],
      steps: ['Brown plantain coins for 4 mins until golden.', 'Scramble peppered eggs gently alongside for 3 mins.'],
    },
    {
      id: 'web-bal-4',
      regions: ['africa'],
      title: 'Smoky Jollof Rice & Grilled Chicken',
      tag: '1 Pot Classic · Balanced',
      time: 22,
      estCostUsd: 3.1,
      timeOfDay: 'lunch',
      mamaTip: 'Low steam under foil traps the smoky party-jollof aroma.',
      ingredients: [['Parboiled Rice', '1.25 cups'], ['Seasoned Chicken', '200g'], ['Roasted Tomato Pepper Base', '1 cup']],
      steps: ['Sear seasoned chicken for 8 mins until golden.', 'Simmer rice inside the reduced tomato-pepper base under tight foil for 15 mins.'],
    },
    {
      id: 'af-bal-3',
      regions: ['africa'],
      title: 'Asaro Yam Porridge & Peppered Fish',
      tag: 'Home Comfort · 1 Pot',
      time: 20,
      estCostUsd: 2.7,
      timeOfDay: 'dinner',
      mamaTip: 'Leave half the yam chunks whole while mashing the rest for thick velvety sauce.',
      ingredients: [['Puna Yam', '300g cubed'], ['Mackerel or Titus Fish', '150g'], ['Red Bell Pepper, Tomato & Spinach', '1 cup']],
      steps: ['Simmer cubed yam with blended pepper-onion base for 14 mins until tender.', 'Fold in flaked seasoned fish and fresh greens for 3 mins.'],
    },
    // --- UK / Europe / Australia ---
    {
      id: 'eu-bal-1',
      regions: ['uk_europe_anz'],
      title: 'Garlic Prawn Chilli Linguine',
      tag: '12 min · Bistro Plate',
      time: 12,
      estCostUsd: 3.7,
      timeOfDay: 'dinner',
      mamaTip: 'Toss the pasta directly in the garlicky prawn pan with a splash of pasta water and lemon.',
      ingredients: [['King Prawns', '160g'], ['Linguine', '110g'], ['Garlic, Chilli & Lemon', '1 tbsp'], ['Rocket or Parsley', '1 handful']],
      steps: ['Boil linguine 8 mins in salted water.', 'Sear prawns with sliced garlic and chilli 3 mins, then toss with pasta, lemon juice, and herbs.'],
    },
    {
      id: 'eu-bal-2',
      regions: ['uk_europe_anz', 'mena'],
      title: 'Spiced Tomato Shakshuka & Sourdough',
      tag: '1 Pan · Cozy Brunch',
      time: 14,
      estCostUsd: 2.4,
      timeOfDay: 'morning',
      mamaTip: 'Cover the skillet for the final 2 minutes so the egg whites set while yolks stay runny.',
      ingredients: [['Eggs', '3 large'], ['Crushed Tomatoes & Red Pepper', '1.25 cups'], ['Cumin, Paprika & Garlic', '1 tsp'], ['Crusty Sourdough', '1 slice']],
      steps: ['Simmer tomatoes, diced pepper, garlic, and cumin for 7 mins until thick.', 'Crack eggs into wells, cover 3 mins, and serve with toasted sourdough.'],
    },
    // --- South Asia (India / Pakistan) ---
    {
      id: 'in-bal-1',
      regions: ['south_asia'],
      title: 'Masala Egg Bhurji & Whole-Wheat Roti',
      tag: '10 min · Street Classic',
      time: 10,
      estCostUsd: 1.6,
      timeOfDay: 'morning',
      mamaTip: 'Finish with fresh coriander and a squeeze of lime right as the eggs turn creamy.',
      ingredients: [['Eggs', '3 large'], ['Onion, Tomato & Green Chilli', '3/4 cup'], ['Turmeric & Garam Masala', '1 tsp'], ['Warm Roti', '2']],
      steps: ['Sauté finely chopped onion, chilli, and tomato with spices for 4 mins.', 'Scramble eggs softly for 2 mins and serve hot with roti.'],
    },
    {
      id: 'in-bal-2',
      regions: ['south_asia'],
      title: 'Tandoori Chicken & Cucumber Raita Bowl',
      tag: '~38g Protein · Balanced',
      time: 18,
      estCostUsd: 2.8,
      timeOfDay: 'dinner',
      mamaTip: 'Yogurt + Kashmiri chilli marinade keeps chicken tender even on a fast stovetop sear.',
      ingredients: [['Chicken Thigh or Breast', '200g'], ['Basmati Rice', '1 cup'], ['Yogurt Cucumber Raita', '1/2 cup'], ['Tandoori Spices & Lemon', '1 tbsp']],
      steps: ['Toss chicken in spiced yogurt and sear 7 mins in a hot skillet.', 'Serve beside fluffy basmati rice and cool cucumber raita.'],
    },
    // --- MENA (UAE / Saudi / Egypt / Morocco) ---
    {
      id: 'me-bal-1',
      regions: ['mena'],
      title: 'Chicken Shawarma Rice & Fattoush Bowl',
      tag: 'Halal · ~37g Protein',
      time: 16,
      estCostUsd: 3.3,
      timeOfDay: 'dinner',
      mamaTip: 'Warm cumin, coriander, and lemon give real rotisserie shawarma aroma in one skillet.',
      ingredients: [['Chicken Strips', '200g'], ['Yellow Spiced Rice', '1 cup'], ['Cucumber, Tomato & Sumac', '1 cup'], ['Garlic Yogurt Sauce', '1.5 tbsp']],
      steps: ['Sear shawarma-spiced chicken strips on high heat for 6 mins.', 'Assemble over warm spiced rice with crisp cucumber-tomato salad and garlic yogurt.'],
    },
    // --- LatAm & Caribbean (Brazil / Mexico / Jamaica / Trinidad) ---
    {
      id: 'la-bal-1',
      regions: ['latam_caribbean'],
      title: 'Carne Asada Taco Bowl & Guacamole',
      tag: '15 min · Fresh & Bold',
      time: 15,
      estCostUsd: 3.5,
      timeOfDay: 'dinner',
      mamaTip: 'Slice seared steak against the grain after a 2-minute rest for melt-in-your-mouth bites.',
      ingredients: [['Citrus-Marinated Steak', '180g'], ['Cilantro Lime Rice', '1 cup'], ['Black Beans & Pico', '3/4 cup'], ['Avocado', '1/2']],
      steps: ['Sear steak 3 mins per side over high heat, rest, and slice thin.', 'Build bowl with cilantro rice, black beans, pico de gallo, and fresh avocado.'],
    },
    // --- Universal Global Favorites ---
    {
      id: 'web-bal-2',
      title: '10-Min Egg Fried Rice',
      tag: 'Quick Meal · 1 Pan',
      time: 10,
      estCostUsd: 1.8,
      timeOfDay: 'lunch',
      mamaTip: 'High heat + fast tossing gives real wok flavor at home.',
      ingredients: [['Cooked Rice', '1 cup'], ['Eggs', '3 large'], ['Spring Onion & Peas', '1/2 cup'], ['Soy & Sesame', '1 tbsp']],
      steps: ['Scramble eggs fast over high heat for 2 mins.', 'Stir-fry rice, veggies, and soy sauce for 4 mins.'],
    },
    {
      id: 'web-bal-3',
      title: 'Garlic Chili Oil Noodles & Crisp Egg',
      tag: 'Fast Comfort · 6 min',
      time: 6,
      estCostUsd: 1.5,
      timeOfDay: 'late_night',
      mamaTip: 'Pour hot oil over minced garlic and chili flakes for instant aroma.',
      ingredients: [['Noodles', '1 pack'], ['Eggs', '2'], ['Garlic, Soy & Chili Oil', '1 tbsp']],
      steps: ['Boil noodles 3 mins and drain.', 'Toss with garlic chili oil and top with crispy fried eggs.'],
    },
    {
      id: 'web-bal-5',
      title: 'Honey Garlic Glazed Chicken',
      tag: 'Weeknight Hero · ~36g Protein',
      time: 15,
      estCostUsd: 2.9,
      timeOfDay: 'dinner',
      mamaTip: 'Serve with steamed greens or rice depending on how hungry you are.',
      ingredients: [['Chicken Breast or Thigh', '200g'], ['Garlic & Ginger', '1 tbsp'], ['Honey & Light Soy', '1 tbsp']],
      steps: ['Sear chicken cubes 6 mins until crisp.', 'Glaze with garlic, ginger, soy, and honey for 2 mins.'],
    },
    {
      id: 'web-bal-6',
      title: 'Spiced Tomato & Herb Eggs',
      tag: 'Light Morning · 1 Pan',
      time: 11,
      estCostUsd: 1.7,
      timeOfDay: 'morning',
      mamaTip: 'Juicy tomatoes keep the eggs tender without heavy butter.',
      ingredients: [['Eggs', '3 large'], ['Ripe Tomatoes', '1 cup'], ['Onion & Fresh Herbs', '1/2 cup']],
      steps: ['Simmer diced tomato and onion 5 mins.', 'Fold in seasoned eggs for 3 mins.'],
    },
    {
      id: 'web-bal-7',
      title: 'Garlic Butter Herb Pasta',
      tag: '1 Pan · Cozy Dinner',
      time: 12,
      estCostUsd: 2.1,
      timeOfDay: 'dinner',
      mamaTip: 'Do not brown the garlic too dark — golden keeps it sweet.',
      ingredients: [['Pasta', '130g'], ['Garlic & Butter', '1 tbsp'], ['Parmesan or Herbs', '1 tbsp']],
      steps: ['Boil pasta 9 mins until tender.', 'Emulsify with golden garlic butter and starchy pasta water.'],
    },
    {
      id: 'web-bal-8',
      title: 'Pan-Seared Salmon & Garlic Greens',
      tag: 'Clean Energy · Omega-3',
      time: 15,
      estCostUsd: 3.9,
      timeOfDay: 'dinner',
      mamaTip: 'Zero afternoon crash — clean protein and bright lemon greens.',
      ingredients: [['Salmon Fillet', '160g'], ['Spinach or Broccolini', '2 cups'], ['Garlic & Lemon', '1 tbsp']],
      steps: ['Sear salmon 4 mins each side.', 'Sauté greens briefly with garlic and lemon.'],
    },
  ],

  clear_skin: [
    {
      id: 'web-skin-1',
      title: 'Grilled Salmon & Avocado Glow Bowl',
      tag: 'Low-Grease · Omega-3',
      time: 15,
      estCostUsd: 3.8,
      timeOfDay: 'lunch',
      mamaTip: 'Keep the grill heat steady and squeeze fresh lemon right before eating.',
      ingredients: [['Salmon or Mackerel', '160g'], ['Ripe Avocado', '1/2'], ['Cucumber, Tomato & Greens', '1.5 cups'], ['Lemon', '1/2']],
      steps: ['Season fish with garlic, lemon, and salt; sear 4–5 mins per side.', 'Build a clean bowl with greens, tomato, cucumber, and avocado.', 'Top with warm flaked fish and fresh lemon juice.'],
    },
    {
      id: 'us-skin-1',
      regions: ['north_america', 'uk_europe_anz'],
      title: 'Matcha Berry Chia Yogurt Parfait',
      tag: 'Low-Glycemic · Skin Glow',
      time: 5,
      estCostUsd: 2.4,
      timeOfDay: 'morning',
      mamaTip: 'Low-sugar berries + probiotics calm gut-triggered breakouts.',
      ingredients: [['Unsweetened Greek or Coconut Yogurt', '1 cup'], ['Blueberries & Strawberries', '3/4 cup'], ['Chia & Pumpkin Seeds', '1 tbsp']],
      steps: ['Layer chilled yogurt with fresh berries.', 'Top with zinc-rich pumpkin seeds and chia.'],
    },
    {
      id: 'web-skin-2',
      title: 'Spiced Tomato & Spinach Eggs',
      tag: 'Clean Oil · Lycopene',
      time: 12,
      estCostUsd: 1.8,
      timeOfDay: 'morning',
      mamaTip: 'One teaspoon of olive oil is plenty — cooked tomatoes boost skin-protecting lycopene.',
      ingredients: [['Eggs', '3 large'], ['Fresh Tomato', '1 cup'], ['Baby Spinach', '2 cups'], ['Onion', '1/4 medium']],
      steps: ['Wilt tomato, onion, and spinach lightly in 1 tsp olive oil for 4 mins.', 'Add whisked seasoned eggs and fold gently for 3 mins until softly set.'],
    },
    {
      id: 'web-skin-3',
      regions: ['africa'],
      title: 'Catfish Ginger Pepper Soup',
      tag: 'Oil-Free Broth · Glow',
      time: 20,
      estCostUsd: 3.2,
      timeOfDay: 'dinner',
      mamaTip: 'Zero frying oil and fresh ginger broth calm inflammation fast.',
      ingredients: [['Fresh Catfish', '2 steaks'], ['Pepper Soup Spice', '1 tbsp'], ['Scent Leaf & Fresh Ginger', '1 handful']],
      steps: ['Simmer cleaned catfish with onions, ginger, and spice for 15 mins.', 'Finish with fresh scent leaf and serve steaming hot.'],
    },
    {
      id: 'us-skin-2',
      regions: ['north_america', 'uk_europe_anz', 'mena', 'south_asia', 'latam_caribbean'],
      title: 'Lemon Herb Cod & Roasted Sweet Potato',
      tag: 'Oil-Light · Beta-Carotene',
      time: 18,
      estCostUsd: 3.6,
      timeOfDay: 'dinner',
      mamaTip: 'Sweet potato beta-carotene + clean white fish supports clear, hydrated skin.',
      ingredients: [['White Fish or Cod Fillet', '170g'], ['Sweet Potato Cubes', '1 cup'], ['Spinach & Lemon', '1.5 cups'], ['Extra-Virgin Olive Oil', '1 tsp']],
      steps: ['Roast or pan-steam sweet potato cubes 12 mins until tender.', 'Bake or sear fish with lemon and herbs 7 mins; plate over wilted greens.'],
    },
    {
      id: 'web-skin-4',
      title: 'Roasted Sweet Potato & Chickpea Greens',
      tag: 'Beta-Carotene · Vegan',
      time: 16,
      estCostUsd: 1.9,
      timeOfDay: 'lunch',
      mamaTip: 'Sweet potato + avocado helps your skin absorb vitamin A naturally.',
      ingredients: [['Sweet Potato', '1 large'], ['Avocado', '1/2 ripe'], ['Spinach & Chickpeas', '1.5 cups'], ['Olive Oil & Lemon', '1 tbsp']],
      steps: ['Cook cubed sweet potato for 12 mins until fork-tender.', 'Toss warm chickpeas and wilted greens with lemon and olive oil, then plate with avocado.'],
    },
    {
      id: 'web-skin-5',
      title: 'Unsweetened Yogurt & Berry Chia Bowl',
      tag: 'Gut & Glow · No Cook',
      time: 5,
      estCostUsd: 2.3,
      timeOfDay: 'morning',
      mamaTip: 'Unsweetened yogurt keeps blood sugar steady so breakouts stay quiet.',
      ingredients: [['Unsweetened Yogurt', '1 cup'], ['Mixed Berries', '1/2 cup'], ['Chia or Flax Seeds', '1 tbsp']],
      steps: ['Spoon chilled unsweetened yogurt into a bowl.', 'Top with berries and chia seeds — zero refined sugar spike.'],
    },
    {
      id: 'web-skin-6',
      title: 'Steamed Mackerel & Cucumber Herb Salad',
      tag: 'Omega-3 · Light Dinner',
      time: 14,
      estCostUsd: 2.8,
      timeOfDay: 'dinner',
      mamaTip: 'Steaming keeps omega-3 fats intact instead of oxidizing in hot fry oil.',
      ingredients: [['Mackerel or Salmon Fillet', '160g'], ['Crisp Cucumber', '1 medium'], ['Lemon & Olive Oil', '1 tbsp']],
      steps: ['Steam or bake fish for 10 mins with lemon and herbs.', 'Toss sliced cucumber, tomato, and greens lightly and plate together.'],
    },
    {
      id: 'web-skin-7',
      title: 'Warm Ginger Turmeric Lentil Cup',
      tag: 'Calm Skin · Late Night',
      time: 12,
      estCostUsd: 1.5,
      timeOfDay: 'late_night',
      mamaTip: 'Light on digestion before sleep with zero dairy or grease.',
      ingredients: [['Cooked Red Lentils', '1 cup'], ['Fresh Ginger & Turmeric', '1 tsp'], ['Baby Spinach', '1 cup']],
      steps: ['Simmer lentils with grated ginger, turmeric, and water for 8 mins.', 'Fold in spinach for 2 mins until wilted.'],
    },
  ],

  reduce_weight: [
    {
      id: 'web-slim-1',
      title: 'Pan-Seared Salmon & Lemon Greens',
      tag: '~380 kcal · High Satiety',
      time: 15,
      estCostUsd: 3.8,
      timeOfDay: 'dinner',
      mamaTip: 'High protein + leafy volume keeps late-night cravings quiet.',
      ingredients: [['Salmon Fillet', '160g'], ['Garlic & Greens', '2 cups'], ['Lemon', '1/2']],
      steps: ['Sear salmon lightly 4 mins per side.', 'Flash-sauté greens with garlic and lemon juice for 2 mins.'],
    },
    {
      id: 'us-slim-1',
      regions: ['north_america', 'uk_europe_anz'],
      title: 'Garlic Lime Shrimp & Zucchini Skillet',
      tag: '~310 kcal · ~36g Protein',
      time: 10,
      estCostUsd: 3.6,
      timeOfDay: 'dinner',
      mamaTip: 'Shrimp is almost pure lean protein — huge plate volume for barely 300 calories.',
      ingredients: [['Peeled Shrimp / Prawns', '200g'], ['Zucchini & Bell Pepper', '2 cups'], ['Garlic, Chili & Lime', '1 tbsp']],
      steps: ['Sauté sliced zucchini and bell pepper on high heat for 4 mins so they stay crisp.', 'Toss in garlic-seasoned shrimp for 3 mins until pink and finish with fresh lime.'],
    },
    {
      id: 'in-slim-1',
      regions: ['south_asia'],
      title: 'Tandoori Grilled Chicken Tikka Salad',
      tag: '~340 kcal · High Protein',
      time: 15,
      estCostUsd: 2.5,
      timeOfDay: 'dinner',
      mamaTip: 'Spiced yogurt marinade gives bold smoky flavor with almost zero oil.',
      ingredients: [['Chicken Breast Cubes', '190g'], ['Cucumber, Onion & Greens', '2 cups'], ['Spiced Yogurt & Lemon', '2 tbsp']],
      steps: ['Sear spiced yogurt-marinated chicken in a non-stick skillet for 7 mins.', 'Toss over crisp cucumber, tomato, greens, and mint-lemon dressing.'],
    },
    {
      id: 'web-slim-2',
      title: 'Spiced Tomato Poached Eggs',
      tag: '~22g Protein · Light',
      time: 12,
      estCostUsd: 1.7,
      timeOfDay: 'morning',
      mamaTip: 'Skip heavy bread and let the thick tomato-pepper base fill you up.',
      ingredients: [['Eggs', '3 large'], ['Tomatoes', '1 cup'], ['Bell Pepper & Onion', '1/2 cup']],
      steps: ['Cook diced tomato and onion down in 1 tsp oil for 5 mins.', 'Poach or scramble eggs softly into the sauce for 3 mins.'],
    },
    {
      id: 'web-slim-3',
      regions: ['africa'],
      title: 'Catfish Pepper Soup',
      tag: 'Fast Debloat · Broth',
      time: 20,
      estCostUsd: 3.1,
      timeOfDay: 'dinner',
      mamaTip: 'Lean fish + warm pepper broth fills your stomach for under 320 kcal.',
      ingredients: [['Fresh Catfish', '2 steaks'], ['Pepper Soup Spice', '1 tbsp'], ['Scent Leaf', '1 handful']],
      steps: ['Simmer fish with aromatics and spice 15 mins.', 'Serve steaming hot — zero frying oil.'],
    },
    {
      id: 'web-slim-4',
      title: 'Crisp Grilled Chicken Lettuce Wraps',
      tag: '~35g Protein · Low-Carb',
      time: 12,
      estCostUsd: 2.6,
      timeOfDay: 'lunch',
      mamaTip: 'Crunchy lettuce swaps out 300 kcal of tortilla wraps effortlessly.',
      ingredients: [['Chicken Breast', '180g'], ['Crisp Lettuce Leaves', '6 large'], ['Cucumber & Lime', '1/2 cup']],
      steps: ['Sear spiced chicken strips for 6 mins until cooked through.', 'Spoon into lettuce cups with crunchy cucumber and lime juice.'],
    },
    {
      id: 'web-slim-5',
      title: 'Mediterranean Chickpea & Cucumber Bowl',
      tag: 'Fiber Rich · Debloat',
      time: 8,
      estCostUsd: 1.6,
      timeOfDay: 'lunch',
      mamaTip: 'Fiber + lemon keeps bloating down all afternoon.',
      ingredients: [['Chickpeas', '1 cup'], ['Cucumber & Cherry Tomato', '1.5 cups'], ['Lemon & Fresh Herbs', '1 tbsp']],
      steps: ['Rinse chickpeas and toss with diced cucumber, tomato, and herbs.', 'Dress with fresh lemon juice, black pepper, and a pinch of salt.'],
    },
    {
      id: 'web-slim-6',
      title: 'Spinach & Bell Pepper Egg Omelette',
      tag: 'Lean Late-Night · 6 min',
      time: 6,
      estCostUsd: 1.4,
      timeOfDay: 'late_night',
      mamaTip: 'Kills midnight hunger without sitting heavy overnight.',
      ingredients: [['Eggs', '2 whole + 1 white'], ['Bell Pepper & Spinach', '1 cup'], ['Black Pepper', '1 pinch']],
      steps: ['Sauté pepper and spinach 2 mins in a non-stick pan.', 'Pour beaten eggs over and fold after 2 mins.'],
    },
  ],

  muscle_gym: [
    {
      id: 'us-gym-1',
      regions: ['north_america', 'uk_europe_anz', 'latam_caribbean'],
      title: 'Garlic Butter Steak Bites & Crispy Potatoes',
      tag: '~46g Protein · Post-Lift',
      time: 16,
      estCostUsd: 4.4,
      timeOfDay: 'dinner',
      mamaTip: 'Pat steak cubes bone-dry so they crust in 90 seconds without overcooking.',
      ingredients: [['Sirloin Steak Cubes', '200g'], ['Baby Potatoes', '200g'], ['Garlic & Herb Butter', '1 tbsp'], ['Green Beans', '1 cup']],
      steps: ['Par-cook halved baby potatoes 6 mins, then crisp in pan 4 mins.', 'Sear seasoned steak cubes on blazing heat 3 mins and toss with garlic herb butter.'],
    },
    {
      id: 'af-gym-1',
      regions: ['africa'],
      title: 'Suya-Spiced Beef & Jollof Quinoa Rice',
      tag: '~45g Protein · Muscle Fuel',
      time: 18,
      estCostUsd: 3.4,
      timeOfDay: 'dinner',
      mamaTip: 'Lean beef strips tossed in yaji spice give massive protein without deep frying.',
      ingredients: [['Lean Beef Strips', '210g'], ['Rice', '1 cup'], ['Suya Spice, Onion & Tomato', '3/4 cup']],
      steps: ['Sear suya-rubbed beef strips on high heat for 5 mins.', 'Serve beside warm rice and fresh sliced tomato, onion, and cucumber.'],
    },
    {
      id: 'web-gym-1',
      title: 'Honey Garlic Seared Chicken Breast',
      tag: '~40g Protein · Lean',
      time: 15,
      estCostUsd: 2.9,
      timeOfDay: 'dinner',
      mamaTip: 'High-heat sear locks juices inside lean chicken breast.',
      ingredients: [['Chicken Breast', '220g'], ['Garlic & Ginger', '1 tbsp'], ['Light Soy & Honey', '1 tbsp']],
      steps: ['Sear diced chicken on high heat for 6 mins until golden.', 'Toss with garlic, ginger, soy, and a touch of honey for 2 mins.'],
    },
    {
      id: 'web-gym-2',
      title: 'Seared Salmon & Garlic Rice Bowl',
      tag: '~36g Protein · Recovery',
      time: 15,
      estCostUsd: 3.9,
      timeOfDay: 'lunch',
      mamaTip: 'Omega-3s speed up sore muscle recovery after heavy sets.',
      ingredients: [['Salmon Fillet', '180g'], ['Greens & Warm Rice', '1.5 cups'], ['Garlic', '2 cloves']],
      steps: ['Pan-sear salmon 4 mins each side.', 'Serve with garlic greens and warm rice post-workout.'],
    },
    {
      id: 'web-gym-3',
      title: '3-Egg High-Protein Chicken Fried Rice',
      tag: '~38g Protein · Post-Gym',
      time: 11,
      estCostUsd: 2.4,
      timeOfDay: 'lunch',
      mamaTip: 'Day-old chilled rice fries clean in minutes without clumping.',
      ingredients: [['Diced Chicken & 3 Eggs', '150g + 3'], ['Cooked Rice', '1 cup'], ['Spring Onion & Soy', '1/2 cup']],
      steps: ['Sear diced chicken 4 mins and scramble eggs alongside.', 'Toss in rice, spring onion, and a splash of soy sauce for 3 mins.'],
    },
    {
      id: 'web-gym-4',
      title: 'Steak & 3-Egg Morning Power Plate',
      tag: '~44g Protein · Iron',
      time: 12,
      estCostUsd: 4.2,
      timeOfDay: 'morning',
      mamaTip: 'Let the steak rest 3 minutes so juices stay in the meat.',
      ingredients: [['Lean Beef Steak', '180g'], ['Eggs', '3 large'], ['Tomatoes & Black Pepper', '1/2 cup']],
      steps: ['Sear seasoned steak 3 mins per side and rest 3 mins.', 'Cook 3 eggs in the warm pan and plate together.'],
    },
    {
      id: 'web-gym-5',
      title: 'High-Protein Garlic Chicken Pasta',
      tag: '~42g Protein · Refuel',
      time: 16,
      estCostUsd: 2.8,
      timeOfDay: 'dinner',
      mamaTip: 'Save 2 spoons of starchy pasta water to make a glossy sauce.',
      ingredients: [['Chicken Breast', '200g'], ['Pasta', '100g'], ['Garlic, Spinach & Herbs', '1 cup']],
      steps: ['Boil pasta 9 mins until al dente.', 'Sear diced chicken 6 mins and toss together with garlic, spinach, and pasta water.'],
    },
    {
      id: 'web-gym-6',
      regions: ['africa'],
      title: 'Dodo & 4-Egg Scramble',
      tag: '~30g Protein · Morning',
      time: 12,
      estCostUsd: 2.1,
      timeOfDay: 'morning',
      mamaTip: 'Pull eggs off the burner slightly glossy so they never turn rubbery.',
      ingredients: [['Eggs', '4 large'], ['Ripe Plantain', '1 medium'], ['Pepper & Onion', '1/2 cup']],
      steps: ['Brown plantain coins gently for 4 mins.', 'Cook seasoned 4-egg scramble with diced pepper and onion for 3 mins.'],
    },
    {
      id: 'web-gym-7',
      title: 'Greek Yogurt & Peanut Protein Bowl',
      tag: '~28g Casein · Late Night',
      time: 4,
      estCostUsd: 2.0,
      timeOfDay: 'late_night',
      mamaTip: 'Slow-digesting yogurt protein feeds muscle repair overnight.',
      ingredients: [['Thick Greek Yogurt', '1.25 cups'], ['Natural Peanut Butter', '1 tbsp'], ['Sliced Banana', '1/2']],
      steps: ['Swirl peanut butter into thick Greek yogurt.', 'Top with sliced banana and a pinch of cinnamon.'],
    },
  ],

  curves_glutes: [
    {
      id: 'us-curve-1',
      regions: ['north_america', 'uk_europe_anz', 'latam_caribbean'],
      title: 'Glazed Salmon, Sweet Potato & Avocado Bowl',
      tag: '~36g Protein · Glute Fuel',
      time: 17,
      estCostUsd: 4.0,
      timeOfDay: 'dinner',
      mamaTip: 'Healthy fats + slow sweet-potato carbs refill leg-day glycogen cleanly.',
      ingredients: [['Salmon Fillet', '175g'], ['Roasted Sweet Potato', '1 large'], ['Ripe Avocado', '1/2'], ['Spinach & Honey Mustard', '1 cup']],
      steps: ['Cook cubed sweet potato 12 mins until caramelized.', 'Sear salmon 4 mins per side and assemble bowl with avocado and greens.'],
    },
    {
      id: 'web-curve-1',
      regions: ['africa', 'latam_caribbean'],
      title: 'Sweet Plantain & 3-Egg Scramble',
      tag: 'Protein + Slow Carbs',
      time: 10,
      estCostUsd: 2.0,
      timeOfDay: 'morning',
      mamaTip: 'Plantain carbs + whole eggs fuel lower-body training sessions.',
      ingredients: [['Ripe Plantain', '1 large'], ['Eggs', '3 large'], ['Pepper & Onion', '1/2 cup']],
      steps: ['Brown plantain coins gently for 4 mins.', 'Cook seasoned eggs with diced pepper and onion for 3 mins.'],
    },
    {
      id: 'web-curve-2',
      title: 'Honey Garlic Chicken & Jasmine Rice',
      tag: '~38g Protein · Leg-Day Fuel',
      time: 15,
      estCostUsd: 3.0,
      timeOfDay: 'lunch',
      mamaTip: 'Eat within 90 minutes after lower-body training for best recovery.',
      ingredients: [['Chicken Thigh or Breast', '200g'], ['Warm Jasmine Rice', '1.25 cups'], ['Garlic & Honey Soy', '1 tbsp']],
      steps: ['Sear seasoned chicken for 6 mins until golden.', 'Glaze with garlic-honey sauce and pair with warm rice.'],
    },
    {
      id: 'web-curve-3',
      regions: ['africa'],
      title: 'Jollof Rice & Roast Chicken',
      tag: 'Recovery Fuel · ~36g Protein',
      time: 20,
      estCostUsd: 3.2,
      timeOfDay: 'dinner',
      mamaTip: 'Keep chicken portion generous so protein matches the rice.',
      ingredients: [['Rice', '1.25 cups'], ['Roast Chicken', '200g'], ['Tomato Pepper Base', '1 cup']],
      steps: ['Brown seasoned chicken for 8 mins.', 'Simmer rice inside the reduced tomato base for 15 mins.'],
    },
    {
      id: 'web-curve-4',
      title: 'Seared Salmon & Creamy Sweet Potato Mash',
      tag: 'Healthy Fats + Carbs',
      time: 18,
      estCostUsd: 3.9,
      timeOfDay: 'dinner',
      mamaTip: 'Healthy fats support hormones while sweet potato restores muscle fullness.',
      ingredients: [['Salmon Fillet', '170g'], ['Sweet Potato', '1 large'], ['Olive Oil & Herbs', '1 tbsp']],
      steps: ['Boil sweet potato 12 mins and mash smooth with olive oil.', 'Sear salmon 4 mins per side and plate on top.'],
    },
    {
      id: 'web-curve-5',
      title: 'Peanut Butter Banana Protein Oats',
      tag: 'Dense Morning Fuel',
      time: 7,
      estCostUsd: 1.6,
      timeOfDay: 'morning',
      mamaTip: 'Add a pinch of sea salt to make the peanut butter and banana pop.',
      ingredients: [['Rolled Oats', '3/4 cup'], ['Peanut Butter', '2 tbsp'], ['Ripe Banana & Milk', '1 + 1 cup']],
      steps: ['Simmer oats in milk or plant milk for 5 mins.', 'Swirl in peanut butter and top with sliced banana.'],
    },
    {
      id: 'web-curve-6',
      title: 'Creamy Garlic Parmesan Chicken Pasta',
      tag: 'Post-Leg-Day · 14 min',
      time: 14,
      estCostUsd: 2.9,
      timeOfDay: 'late_night',
      mamaTip: 'Easy extra calories and protein when you still need to hit your daily target.',
      ingredients: [['Pasta', '130g'], ['Grilled Chicken', '170g'], ['Garlic, Butter & Parmesan', '1.5 tbsp']],
      steps: ['Boil pasta 9 mins and reserve a splash of water.', 'Toss with garlic butter, parmesan, and warm sliced chicken.'],
    },
  ],

  add_weight: [
    {
      id: 'us-bulk-1',
      regions: ['north_america', 'uk_europe_anz'],
      title: 'Smash Burger Rice & Sweet Potato Bowl',
      tag: '~740 kcal · Clean Surplus',
      time: 15,
      estCostUsd: 3.8,
      timeOfDay: 'dinner',
      mamaTip: 'All the burger flavor with real rice, avocado, and zero fast-food seed oil crash.',
      ingredients: [['Ground Beef (85/15)', '200g'], ['Warm Rice or Roasted Potatoes', '1.25 cups'], ['Cheddar, Pickles & Avocado', '1/2 cup']],
      steps: ['Press seasoned beef flat in a hot skillet and sear 5 mins until crusty.', 'Serve over warm rice with melted cheddar, diced pickles, and avocado.'],
    },
    {
      id: 'web-bulk-1',
      regions: ['africa'],
      title: 'Smoky Jollof Rice, Chicken & Avocado',
      tag: '~690 kcal · Dense Fuel',
      time: 20,
      estCostUsd: 3.3,
      timeOfDay: 'lunch',
      mamaTip: 'Sliced avocado on the side adds an effortless +160 clean calories.',
      ingredients: [['Rice', '1.5 cups'], ['Chicken', '220g'], ['Tomato Base & Half Avocado', '1 cup']],
      steps: ['Sear seasoned chicken for 8 mins until browned.', 'Steam rice in tomato base 15 mins and plate with sliced avocado.'],
    },
    {
      id: 'web-bulk-2',
      title: 'Creamy Garlic Butter Chicken Pasta',
      tag: '~680 kcal · Calorie-Rich',
      time: 14,
      estCostUsd: 2.8,
      timeOfDay: 'dinner',
      mamaTip: 'Pasta digests smoothly so you stay hungry for your next meal.',
      ingredients: [['Pasta', '150g'], ['Seared Chicken', '180g'], ['Garlic, Olive Oil & Butter', '1.5 tbsp']],
      steps: ['Boil pasta 9 mins and save a splash of water.', 'Toss with golden garlic butter and sliced seared chicken.'],
    },
    {
      id: 'web-bulk-3',
      regions: ['africa', 'latam_caribbean'],
      title: 'Double Plantain, 3 Eggs & Avocado',
      tag: '~640 kcal · Bulk Morning',
      time: 12,
      estCostUsd: 2.3,
      timeOfDay: 'morning',
      mamaTip: 'Ripe plantains pack clean calorie density without junk grease.',
      ingredients: [['Ripe Plantains', '2 medium'], ['Eggs', '3 large'], ['Avocado', '1/2']],
      steps: ['Pan-sear plantain slices for 4 mins until deeply golden.', 'Serve beside soft scrambled eggs and sliced avocado.'],
    },
    {
      id: 'web-bulk-4',
      title: 'Loaded Chicken & 3-Egg Fried Rice',
      tag: '~710 kcal · Mass Builder',
      time: 14,
      estCostUsd: 2.8,
      timeOfDay: 'lunch',
      mamaTip: 'Drizzle 1 tsp sesame or olive oil at the end for extra clean calories.',
      ingredients: [['Cooked Rice', '1.5 cups'], ['Eggs', '3 large'], ['Diced Chicken', '180g']],
      steps: ['Brown diced chicken for 6 mins.', 'Add eggs, rice, and veggies; stir-fry 4 mins on high heat.'],
    },
    {
      id: 'web-bulk-5',
      title: 'Peanut Sesame Noodles & 2 Fried Eggs',
      tag: '~630 kcal · Late Surplus',
      time: 8,
      estCostUsd: 2.0,
      timeOfDay: 'late_night',
      mamaTip: 'Peanut butter + chili oil + 2 eggs packs 28g protein in 8 minutes.',
      ingredients: [['Noodles', '1.5 packs'], ['Eggs', '2 large'], ['Peanut Butter, Soy & Chili Oil', '1.5 tbsp']],
      steps: ['Boil noodles 3 mins and reserve 2 tbsp hot water.', 'Whisk peanut butter, soy, and chili oil into sauce, toss noodles, and top with 2 fried eggs.'],
    },
    {
      id: 'web-bulk-6',
      title: 'Peanut Butter Banana Whole-Milk Oats',
      tag: '~650 kcal · Easy Surplus',
      time: 6,
      estCostUsd: 1.6,
      timeOfDay: 'morning',
      mamaTip: 'Creamy oats go down easy even when your morning appetite is low.',
      ingredients: [['Rolled Oats', '1 cup'], ['Whole Milk or Oat Milk', '1.25 cups'], ['Peanut Butter', '2 tbsp'], ['Banana', '1']],
      steps: ['Simmer oats in milk 5 mins.', 'Stir in peanut butter and banana for clean dense calories.'],
    },
  ],
};

function hydrateMeal(raw: RegionalCatalogMeal, posterUrl: string): MealItem {
  return {
    id: raw.id,
    title: raw.title,
    tag: raw.tag,
    time: raw.time,
    estCostUsd: raw.estCostUsd,
    timeOfDay: raw.timeOfDay,
    video: '',
    poster: posterUrl,
    author: '',
    mamaTip: raw.mamaTip,
    ingredients: raw.ingredients.map((pair) => [pair[0], pair[1]] as [string, string]),
    steps: [...raw.steps],
    source: 'catalog',
  };
}

export function isGoalId(value: string | null | undefined): value is GoalId {
  return Boolean(value && Object.prototype.hasOwnProperty.call(GOAL_MEALS, value));
}

export function isMealPeriod(value: string | null | undefined): value is MealPeriod {
  return (
    value === 'all' ||
    value === 'morning' ||
    value === 'lunch' ||
    value === 'dinner' ||
    value === 'late_night'
  );
}

export function getGoalLabel(goal: GoalId): string {
  return GOALS.find((g) => g.id === goal)?.label ?? 'Daily Energy';
}

export function getMealsForGoal(
  goal: GoalId,
  period: MealPeriod = 'all',
  countryId = 'US',
  extraPlaceholders?: string[]
): MealItem[] {
  const region = getCulinaryRegion(countryId);
  const allForGoal = GOAL_MEALS[goal] || GOAL_MEALS.balanced;

  // Keep only dishes that are either tagged for the visitor's region OR universal (no regions field)
  const regionMatched = allForGoal.filter(
    (m) => !m.regions || m.regions.includes(region)
  );
  const basePool = regionMatched.length > 0 ? regionMatched : allForGoal;

  const periodFiltered =
    period === 'all' ? basePool : basePool.filter((m) => m.timeOfDay === period);
  const effectivePool = periodFiltered.length > 0 ? periodFiltered : basePool;

  // Put region-specific signature dishes toward the front, shuffled freshly per visit!
  const regionalHits = shuffleArray(
    effectivePool.filter((m) => m.regions && m.regions.includes(region))
  );
  const universalHits = shuffleArray(effectivePool.filter((m) => !m.regions));
  const ordered = [...regionalHits, ...universalHits];

  const placeholders = pickRandomPlaceholders(ordered.length, extraPlaceholders);
  return ordered.map((m, idx) => hydrateMeal(m, placeholders[idx]));
}

export function findMealById(
  dishId: string,
  extraPlaceholders?: string[]
): { goal: GoalId; meal: MealItem } | null {
  for (const goal of Object.keys(GOAL_MEALS) as GoalId[]) {
    const idx = GOAL_MEALS[goal].findIndex((m) => m.id === dishId);
    if (idx >= 0) {
      const match = GOAL_MEALS[goal][idx];
      const pool =
        extraPlaceholders && extraPlaceholders.length > 0
          ? extraPlaceholders
          : pickRandomPlaceholders(12);
      // Deterministic vivid food photo per dish ID for consistent social previews & SEO indexing
      let hash = 0;
      for (let i = 0; i < match.id.length; i++) {
        hash = (hash * 31 + match.id.charCodeAt(i)) >>> 0;
      }
      const poster = pool[hash % pool.length] || pickOneRandomPlaceholder(extraPlaceholders);
      return {
        goal,
        meal: hydrateMeal(match, poster),
      };
    }
  }
  return null;
}

export function getAllCatalogMeals(
  extraPlaceholders?: string[]
): { goal: GoalId; goalLabel: string; meal: MealItem }[] {
  const pool =
    extraPlaceholders && extraPlaceholders.length > 0
      ? extraPlaceholders
      : pickRandomPlaceholders(24);
  const out: { goal: GoalId; goalLabel: string; meal: MealItem }[] = [];
  let cursor = 0;
  for (const goal of Object.keys(GOAL_MEALS) as GoalId[]) {
    const goalLabel = getGoalLabel(goal);
    for (const raw of GOAL_MEALS[goal]) {
      const poster = pool[cursor % pool.length];
      cursor += 1;
      out.push({
        goal,
        goalLabel,
        meal: hydrateMeal(raw, poster),
      });
    }
  }
  return out;
}
