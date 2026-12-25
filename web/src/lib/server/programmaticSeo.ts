import 'server-only';
import {
  formatLocalMealCost,
  SUPPORTED_COUNTRIES,
} from '@/lib/countries';
import type { CountryConfig, GoalId, MealItem, MealPeriod } from '@/lib/types';
import {
  getAllCatalogMeals,
  getGoalLabel,
  getMealsForGoal,
} from './catalog';

/* ============================================================================
 * 1. STAPLE INGREDIENT HUBS (/ingredients/[slug] — 36 High-Volume Ingredients)
 * ========================================================================== */

export interface IngredientSeoHub {
  slug: string;
  name: string;
  matchTerms: string[];
  defaultGoal: GoalId;
  proteinNote: string;
  budgetTip: string;
  pairings: string[];
}

export const INGREDIENT_HUBS: IngredientSeoHub[] = [
  {
    slug: 'eggs',
    name: 'Eggs',
    matchTerms: ['egg'],
    defaultGoal: 'balanced',
    proteinNote: '~6g complete protein + choline & healthy fats per large egg',
    budgetTip: 'A carton of eggs is the fastest, cheapest 10-minute dinner protein on earth.',
    pairings: ['Eggs + Ripe Plantain', 'Eggs + Jasmine Rice', 'Eggs + Avocado Sourdough', 'Eggs + Spiced Tomatoes'],
  },
  {
    slug: 'chicken-breast',
    name: 'Chicken Breast',
    matchTerms: ['chicken breast', 'chicken'],
    defaultGoal: 'muscle_gym',
    proteinNote: '~31g lean protein per 100g cooked',
    budgetTip: 'Dice or butterfly thin so it sears juicy in 5 minutes without drying out.',
    pairings: ['Chicken + Greek Yogurt Tzatziki', 'Chicken + Sun-Dried Tomato Pasta', 'Chicken + Rice & Broccoli', 'Chicken + Suya Spice'],
  },
  {
    slug: 'chicken-thighs',
    name: 'Chicken Thighs',
    matchTerms: ['chicken thigh', 'chicken'],
    defaultGoal: 'curves_glutes',
    proteinNote: '~26g juicy protein per 100g — virtually impossible to overcook',
    budgetTip: 'Usually 25–35% cheaper than chicken breast and way more flavorful in one-pan bowls.',
    pairings: ['Honey Chipotle Chicken + Rice', 'Jerk Chicken + Rice & Beans', 'Garlic Butter Chicken + Sweet Potato', 'Air Fryer Crispy Thighs'],
  },
  {
    slug: 'salmon',
    name: 'Salmon',
    matchTerms: ['salmon'],
    defaultGoal: 'clear_skin',
    proteinNote: '~25g protein + skin-calming EPA/DHA Omega-3 fatty acids',
    budgetTip: 'Cube salmon into bite-sized pieces before searing or air-frying so it cooks in 5 minutes.',
    pairings: ['Crispy Salmon + Avocado Rice', 'Honey Lemon Salmon + Asparagus', 'Teriyaki Salmon + Cucumber', 'Salmon + Greens'],
  },
  {
    slug: 'canned-tuna',
    name: 'Canned Tuna',
    matchTerms: ['tuna'],
    defaultGoal: 'reduce_weight',
    proteinNote: '~28g ultra-lean zero-prep protein per tin',
    budgetTip: 'Mix canned tuna with Greek yogurt, sriracha, or lemon olive oil instead of heavy mayo.',
    pairings: ['Spicy Tuna + Crispy Rice & Nori', 'Tuna + Chickpea Feta Salad', 'Tuna + Warm Pasta & Capers', 'Tuna + Avocado Toast'],
  },
  {
    slug: 'ground-beef',
    name: 'Ground Beef',
    matchTerms: ['ground beef', 'beef', 'steak'],
    defaultGoal: 'muscle_gym',
    proteinNote: '~26g iron- & zinc-rich protein per 100g',
    budgetTip: 'Browns in 5 minutes flat — unbeatable for Korean beef bowls and viral smash-burger tacos.',
    pairings: ['Gochujang Beef + Jammy Egg Rice', 'Smash Burger Tortilla Tacos', 'Beef + Broccoli Stir-Fry', 'Beef + Sweet Potato Bowl'],
  },
  {
    slug: 'ground-turkey',
    name: 'Ground Turkey & Lean Turkey',
    matchTerms: ['turkey'],
    defaultGoal: 'reduce_weight',
    proteinNote: '~29g lean protein with low saturated fat',
    budgetTip: 'Bloom cumin, smoked paprika, and garlic in the pan so lean turkey tastes bold and rich.',
    pairings: ['Turkey Taco Skillet + Black Beans', 'Peppered Grilled Turkey + Jollof Spaghetti', 'Turkey + Zucchini Skillet', 'Turkey Meatball Rice Bowl'],
  },
  {
    slug: 'shrimp-and-prawns',
    name: 'Shrimp & Prawns',
    matchTerms: ['shrimp', 'prawn'],
    defaultGoal: 'reduce_weight',
    proteinNote: '~24g pure protein for barely 100 calories per 100g',
    budgetTip: 'Keep a bag of frozen peeled shrimp in the freezer — thaws under cold water in 3 minutes.',
    pairings: ['Garlic Prawn Chilli Linguine', 'Garlic Shrimp + Zucchini Noodles', 'Cajun Shrimp + Rice Skillet', 'Honey Garlic Shrimp + Broccoli'],
  },
  {
    slug: 'mackerel-and-titus-fish',
    name: 'Mackerel & Titus Fish',
    matchTerms: ['mackerel', 'titus', 'tilapia', 'fish'],
    defaultGoal: 'clear_skin',
    proteinNote: 'Rich complete protein + one of the highest natural Omega-3 profiles',
    budgetTip: 'Half the price of imported salmon with even more Omega-3 glow benefits.',
    pairings: ['Asaro Yam Porridge + Peppered Titus', 'Grilled Tilapia + Waakye', 'Air Fryer Spiced Mackerel + Plantain', 'Steamed Fish + Greens'],
  },
  {
    slug: 'sardines',
    name: 'Sardines',
    matchTerms: ['sardine', 'fish'],
    defaultGoal: 'clear_skin',
    proteinNote: '~25g protein + Omega-3s, vitamin D, and calcium in one pantry tin',
    budgetTip: 'Mash with lemon juice, black pepper, and chili flakes on toasted sourdough for a 5-minute glow lunch.',
    pairings: ['Sardine + Avocado Lemon Sourdough', 'Peppered Sardine + Egg Scramble', 'Sardine + Warm Jollof Rice', 'Sardine + Crisp Cucumber Salad'],
  },
  {
    slug: 'tofu',
    name: 'Tofu',
    matchTerms: ['tofu'],
    defaultGoal: 'reduce_weight',
    proteinNote: '~17g complete plant protein + calcium per serving',
    budgetTip: 'Toss pressed tofu cubes in 1 tsp cornstarch before pan-searing for crispy takeaway texture.',
    pairings: ['Crispy Garlic Tofu + Broccoli', 'Spicy Peanut Tofu + Noodles', 'Gochujang Glazed Tofu + Rice', 'Tofu + Mixed Veggie Stir-Fry'],
  },
  {
    slug: 'paneer',
    name: 'Paneer',
    matchTerms: ['paneer', 'cheese'],
    defaultGoal: 'muscle_gym',
    proteinNote: '~18–22g slow-digesting vegetarian protein per serving',
    budgetTip: 'Char paneer cubes in spiced yogurt on high heat for 4 minutes so they stay soft inside.',
    pairings: ['Tandoori Paneer + Chickpea Wrap', 'Palak Spinach Paneer + Roti', 'Chilli Garlic Paneer Stir-Fry', 'Paneer + Bell Pepper Rice Bowl'],
  },
  {
    slug: 'chickpeas',
    name: 'Chickpeas',
    matchTerms: ['chickpea', 'bean'],
    defaultGoal: 'clear_skin',
    proteinNote: '~15g plant protein + 12g prebiotic gut-friendly fiber per cup',
    budgetTip: 'One canned pantry staple turns into Mediterranean salads or creamy 15-minute curries.',
    pairings: ['Chickpea + Spinach Turmeric Curry', 'Mediterranean Chickpea + Feta Salad', 'Crispy Air-Fryer Spiced Chickpeas', 'Chickpea + Roasted Sweet Potato'],
  },
  {
    slug: 'black-beans',
    name: 'Beans & Black Beans',
    matchTerms: ['bean', 'waakye'],
    defaultGoal: 'curves_glutes',
    proteinNote: '~15g protein + slow-release complex carbs & iron per cup',
    budgetTip: 'Pair beans with rice, corn, or plantain to form a complete muscle-building amino acid profile.',
    pairings: ['Black Beans + Chicken Street Corn Bowl', 'Sweet Potato + Black Bean Enchilada Skillet', 'Waakye Rice & Beans + Fish', 'Honey Beans + Ripe Plantain'],
  },
  {
    slug: 'greek-yogurt',
    name: 'Greek Yogurt',
    matchTerms: ['yogurt'],
    defaultGoal: 'muscle_gym',
    proteinNote: '~17–20g protein + gut probiotics per cup',
    budgetTip: 'Doubles as high-protein breakfast bowls AND savory garlic sauces in place of heavy mayo or cream.',
    pairings: ['Turkish Eggs Cilbir + Garlic Yogurt', 'Greek Chicken + Tzatziki Bowl', 'Overnight Chia Berry Yogurt Jar', 'Sriracha Yogurt Salmon Drizzle'],
  },
  {
    slug: 'cottage-cheese',
    name: 'Cottage Cheese',
    matchTerms: ['cottage cheese', 'cream cheese', 'cheese'],
    defaultGoal: 'muscle_gym',
    proteinNote: '~25g casein & whey protein per cup',
    budgetTip: 'Blend cottage cheese smooth into pancake batter or pasta sauces — zero curds, pure creamy protein.',
    pairings: ['Cottage Cheese Berry Blender Pancakes', 'Creamy High-Protein Tomato Pasta', 'Savory Cottage Cheese + Avocado Toast', 'Scrambled Eggs + Cottage Cheese'],
  },
  {
    slug: 'rice',
    name: 'Rice',
    matchTerms: ['rice', 'jollof', 'waakye'],
    defaultGoal: 'balanced',
    proteinNote: 'Clean, gluten-free energy base that pairs with every protein',
    budgetTip: 'Day-old fridge rice makes the crispiest 10-minute high-protein fried rice and salmon bowls.',
    pairings: ['Chipotle Honey Chicken Rice Bowl', 'Crispy Salmon Avocado Rice', 'Smoky Party Jollof & Chicken', 'Loaded 3-Egg Chicken Fried Rice'],
  },
  {
    slug: 'ripe-plantain',
    name: 'Ripe Plantain (Dodo)',
    matchTerms: ['plantain', 'dodo'],
    defaultGoal: 'curves_glutes',
    proteinNote: 'Potassium-rich slow carbs that fuel workouts and curb sweet cravings naturally',
    budgetTip: 'Pan-sear or air-fry brushed with 1 tsp oil instead of deep-frying in a cup of oil.',
    pairings: ['Dodo & Peppered Eggs', 'Plantain + Grilled Chicken & Beans', 'Double Plantain, 3 Eggs & Avocado', 'Jerk Chicken + Rice & Plantain'],
  },
  {
    slug: 'sweet-potato',
    name: 'Sweet Potato',
    matchTerms: ['sweet potato'],
    defaultGoal: 'curves_glutes',
    proteinNote: 'Slow-digesting carbs + skin-glowing beta-carotene & vitamin C',
    budgetTip: 'Dice into small 1.5cm cubes so they roast or skillet-steam tender in 10 minutes instead of 45.',
    pairings: ['Garlic Steak Bites + Sweet Potato Bowl', 'Sweet Potato + Black Bean Egg Skillet', 'Roasted Sweet Potato + Salmon', 'Air Fryer Sweet Potato + Chicken'],
  },
  {
    slug: 'rolled-oats',
    name: 'Rolled Oats',
    matchTerms: ['oat'],
    defaultGoal: 'add_weight',
    proteinNote: '~10g protein + beta-glucan fiber per cup before toppings',
    budgetTip: 'Blend oats into pancake batter, soak overnight with berries, or simmer with peanut butter & milk.',
    pairings: ['Peanut Butter Banana Whole-Milk Oats', 'Cottage Cheese Oat Pancakes', 'Overnight Chia Berry Oats', 'Chocolate Protein Oats'],
  },
  {
    slug: 'pasta',
    name: 'Pasta & Spaghetti',
    matchTerms: ['pasta', 'linguine', 'spaghetti', 'penne', 'rigatoni'],
    defaultGoal: 'balanced',
    proteinNote: '~13g protein per 100g dry pasta — reaches 42g+ when tossed with chicken or prawns',
    budgetTip: 'Save 1/3 cup starchy pasta water to emulsify glossy restaurant sauces without heavy cream.',
    pairings: ['15-Minute Marry Me Chicken Pasta', 'Garlic Prawn Chilli Linguine', 'Creamy Garlic Butter Chicken Pasta', 'Party Jollof Spaghetti & Turkey'],
  },
  {
    slug: 'noodles',
    name: 'Noodles',
    matchTerms: ['noodle', 'zucchini'],
    defaultGoal: 'balanced',
    proteinNote: '8-minute base — upgrade instant or rice noodles with 2 eggs, chicken, or tofu',
    budgetTip: 'Ditch half the sodium packet and whisk peanut butter, soy, garlic, and chili oil with hot noodle water.',
    pairings: ['Peanut Sesame Noodles & 2 Fried Eggs', 'Garlic Shrimp Zucchini Noodles', 'Spicy Chili Garlic Chicken Noodles', 'Crispy Tofu Stir-Fry Noodles'],
  },
  {
    slug: 'sourdough-bread',
    name: 'Sourdough & Bread',
    matchTerms: ['sourdough', 'bread', 'brioche', 'toast'],
    defaultGoal: 'balanced',
    proteinNote: 'Fermented sourdough is gentler on digestion and lower glycemic than white bread',
    budgetTip: 'Freeze sliced sourdough loaf and pop 2 slices straight into the pan or toaster whenever needed.',
    pairings: ['Avocado Sourdough & Jammy Eggs', '10-Minute Sardine Lemon Sourdough', 'Spiced Shakshuka & Crusty Toast', 'High-Protein Cinnamon French Toast'],
  },
  {
    slug: 'potatoes',
    name: 'Potatoes',
    matchTerms: ['potato'],
    defaultGoal: 'reduce_weight',
    proteinNote: 'Ranked #1 highest food on the human Satiety Index per calorie when boiled or air-fried',
    budgetTip: 'Par-microwave diced baby potatoes for 3 minutes, then crisp in a skillet or air fryer for 6 minutes.',
    pairings: ['Air Fryer Garlic Parmesan Chicken & Potatoes', 'Smash Burger Roasted Potato Bowl', 'Crispy Herb Potatoes & Eggs', 'Lemon Fish & Baby Potatoes'],
  },
  {
    slug: 'yam',
    name: 'Yam',
    matchTerms: ['yam', 'asaro'],
    defaultGoal: 'balanced',
    proteinNote: 'Hearty complex carbohydrate rich in potassium, manganese, and steady energy',
    budgetTip: 'One tuber stretches across 4+ filling home meals — simmer into velvety Asaro porridge with fish & greens.',
    pairings: ['Asaro Yam Porridge & Peppered Fish', 'Boiled Yam & Egg Tomato Sauce', 'Roasted Yam Cubes & Grilled Chicken', 'Yam Pepper Soup With Fish'],
  },
  {
    slug: 'avocado',
    name: 'Avocado',
    matchTerms: ['avocado'],
    defaultGoal: 'clear_skin',
    proteinNote: 'Monounsaturated healthy fats + vitamin E that keep skin supple and hormones balanced',
    budgetTip: 'Half an avocado upgrades any simple egg, rice, or chicken plate into a cafe-level bowl.',
    pairings: ['Avocado Sourdough & Jammy Eggs', 'Crispy Salmon Avocado Rice Bowl', 'Suya Chicken & Egg Avocado Bowl', 'Double Plantain, Eggs & Avocado'],
  },
  {
    slug: 'spinach-and-greens',
    name: 'Spinach & Leafy Greens',
    matchTerms: ['spinach', 'greens', 'sukuma', 'kale', 'rocket', 'lettuce'],
    defaultGoal: 'clear_skin',
    proteinNote: 'Packed with folate, iron, magnesium, vitamin C, and skin-brightening chlorophyll',
    budgetTip: 'Stir baby spinach into warm pasta, rice, eggs, or curry right as you turn off the heat — zero extra pan.',
    pairings: ['Chickpea Spinach Turmeric Curry', 'Marry Me Chicken & Spinach Pasta', 'Sukuma Wiki Greens & Lean Beef', 'Garlic Salmon & Wilted Greens'],
  },
  {
    slug: 'broccoli',
    name: 'Broccoli & Green Veg',
    matchTerms: ['broccoli', 'asparagus', 'green'],
    defaultGoal: 'reduce_weight',
    proteinNote: 'High volume, sulforaphane antioxidants, and fiber for minimal calories',
    budgetTip: 'Char florets dry in a hot pan for 3 minutes, then add 2 tbsp water and cover 90 seconds for tender-crisp perfection.',
    pairings: ['Crispy Garlic Tofu & Broccoli', 'Air Fryer Chicken Bites & Broccoli', 'Honey Lemon Salmon & Asparagus', 'Garlic Beef & Broccoli Bowl'],
  },
  {
    slug: 'tomatoes',
    name: 'Tomatoes',
    matchTerms: ['tomato', 'jollof', 'shakshuka', 'salsa'],
    defaultGoal: 'balanced',
    proteinNote: 'Cooking tomatoes with a teaspoon of olive oil boosts skin-protective lycopene absorption 4x',
    budgetTip: 'Keep canned crushed tomatoes on hand so shakshuka, pasta, and stew bases come together in 8 minutes.',
    pairings: ['Spiced Tomato Shakshuka & Eggs', 'Smoky Party Jollof & Chicken', '15-Minute Sun-Dried Tomato Chicken Pasta', 'Peppered Tomato Egg Scramble'],
  },
  {
    slug: 'bell-peppers',
    name: 'Bell Peppers & Chili',
    matchTerms: ['pepper', 'chili', 'chilli', 'scotch bonnet'],
    defaultGoal: 'balanced',
    proteinNote: 'One red bell pepper contains 2x more collagen-building Vitamin C than an orange',
    budgetTip: 'Slice thin so peppers blister sweet and smoky in under 4 minutes alongside chicken, beef, or shrimp.',
    pairings: ['Cajun Shrimp & Chicken Pepper Rice', 'Fajita Chicken Pepper Bowl', 'Asaro Yam & Red Bell Pepper Base', 'Dodo & Peppered Eggs'],
  },
  {
    slug: 'coconut-milk',
    name: 'Coconut Milk',
    matchTerms: ['coconut', 'curry', 'jerk'],
    defaultGoal: 'clear_skin',
    proteinNote: 'Dairy-free creamy richness that makes curries and island rice deeply satisfying',
    budgetTip: 'Use light coconut milk or half a can (freeze the other half) to keep calories light and flavor huge.',
    pairings: ['Chickpea Spinach Coconut Curry', 'Jamaican Jerk Chicken & Coconut Rice', 'Thai Coconut Chicken Bowl', 'Coconut Berry Chia Oats'],
  },
  {
    slug: 'peanut-butter',
    name: 'Peanut Butter',
    matchTerms: ['peanut', 'suya'],
    defaultGoal: 'add_weight',
    proteinNote: '~8g protein + 190 clean whole-food calories per 2 tbsp',
    budgetTip: 'The ultimate budget clean-bulk hack — stirs into morning oats AND savory 8-minute sesame chili noodles.',
    pairings: ['Peanut Butter Banana Whole-Milk Oats', 'Peanut Sesame Noodles & 2 Fried Eggs', 'Spicy Peanut Tofu Stir-Fry', 'West African Peanut Chicken Stew'],
  },
  {
    slug: 'tortilla-wraps',
    name: 'Tortillas & Wraps',
    matchTerms: ['tortilla', 'wrap', 'roti', 'taco'],
    defaultGoal: 'balanced',
    proteinNote: 'Fast handheld meal carrier — toast 30 seconds in a dry skillet so wraps never tear',
    budgetTip: 'Turn any leftover chicken, minced beef, eggs, or paneer into crispy smash tacos or high-protein wraps.',
    pairings: ['Smash Burger Crispy Tortilla Tacos', 'Tandoori Paneer & Chickpea Wrap', 'Masala Egg Bhurji & Roti', 'Crispy Chicken Caesar Protein Wrap'],
  },
  {
    slug: 'lentils',
    name: 'Lentils',
    matchTerms: ['lentil', 'bean', 'chickpea'],
    defaultGoal: 'reduce_weight',
    proteinNote: '~18g plant protein + 15g filling fiber per cooked cup — no soaking needed',
    budgetTip: 'Red split lentils cook from dry to creamy spiced dal in 12 minutes flat for pennies per bowl.',
    pairings: ['15-Minute Red Lentil Garlic Dal', 'Lentil & Spinach Glow Soup', 'Spiced Lentils & Jammy Eggs', 'Lentil Taco Rice Skillet'],
  },
  {
    slug: 'mushrooms',
    name: 'Mushrooms',
    matchTerms: ['mushroom', 'pasta', 'garlic'],
    defaultGoal: 'reduce_weight',
    proteinNote: 'Rich umami meatiness for only 22 calories per cup',
    budgetTip: 'Sear sliced mushrooms undisturbed for 4 minutes before salting so they brown golden instead of steaming.',
    pairings: ['Garlic Mushroom & Spinach Chicken Skillet', 'Mushroom & Jammy Egg Sourdough', 'Creamy Garlic Mushroom Pasta', 'Beef & Mushroom Rice Bowl'],
  },
  {
    slug: 'garlic-and-ginger',
    name: 'Garlic & Fresh Ginger',
    matchTerms: ['garlic', 'ginger'],
    defaultGoal: 'clear_skin',
    proteinNote: 'Anti-inflammatory aromatic duo that makes clean low-oil home food taste addictive',
    budgetTip: 'Grate fresh ginger and garlic in the final 60 seconds of searing so they never burn bitter.',
    pairings: ['Crispy Garlic Tofu & Broccoli', 'Honey Ginger Garlic Salmon', 'Garlic Prawn Chilli Linguine', 'Korean Garlic Ginger Beef Bowl'],
  },
];

export function getIngredientHubBySlug(slug: string): IngredientSeoHub | null {
  return INGREDIENT_HUBS.find((i) => i.slug === slug) || null;
}

export function getRecipesForIngredient(
  hub: IngredientSeoHub,
  photoPool?: string[]
): { goal: GoalId; goalLabel: string; meal: MealItem; slug: string }[] {
  const all = getAllCatalogMeals(photoPool);
  const seen = new Set<string>();
  const matched = all.filter(({ meal }) => {
    if (seen.has(meal.title.toLowerCase())) return false;
    const hay = `${meal.title} ${meal.ingredients.map((i) => i[0]).join(' ')}`.toLowerCase();
    const hit = hub.matchTerms.some((term) => hay.includes(term.toLowerCase()));
    if (hit) seen.add(meal.title.toLowerCase());
    return hit;
  });
  return matched.length > 0 ? matched : all.slice(0, 8);
}

/* ============================================================================
 * 2. COUNTRY & CUISINE MEAL PLANNER HUBS (/cuisines/[slug] — All 34 Countries)
 * ========================================================================== */

export interface CountrySeoHub {
  slug: string;
  country: CountryConfig;
  deliveryApp: string;
  typicalDeliveryCost: string;
  homeMealAvgCost: string;
  localStaples: string[];
}

export function slugifyCountryName(name: string): string {
  return name
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function deliveryAppForCountry(id: string): string {
  switch (id) {
    case 'NG':
      return 'Chowdeck or Glovo';
    case 'GB':
    case 'IE':
    case 'FR':
    case 'IT':
    case 'NL':
    case 'AE':
      return 'Deliveroo or Uber Eats';
    case 'US':
    case 'CA':
    case 'AU':
      return 'DoorDash or Uber Eats';
    case 'GH':
      return 'Bolt Food';
    case 'KE':
    case 'CI':
    case 'MA':
      return 'Glovo';
    case 'ZA':
      return 'Mr D or Uber Eats';
    case 'IN':
      return 'Zomato or Swiggy';
    case 'DE':
      return 'Lieferando';
    case 'BR':
      return 'iFood';
    default:
      return 'delivery apps';
  }
}

function localStaplesForCountry(id: string): string[] {
  if (['NG', 'GH', 'CM', 'SN', 'CI'].includes(id)) {
    return ['Eggs', 'Ripe Plantain', 'Parboiled Rice', 'Chicken', 'Titus / Mackerel Fish', 'Yam', 'Beans', 'Spinach'];
  }
  if (['KE', 'TZ', 'UG', 'RW', 'ET'].includes(id)) {
    return ['Eggs', 'Lean Beef', 'Chicken', 'Collard Greens (Sukuma)', 'Rice', 'Beans', 'Avocado', 'Tomatoes'];
  }
  if (['ZA'].includes(id)) {
    return ['Chicken Breast', 'Eggs', 'Lean Mince', 'Rice', 'Sweet Potato', 'Spinach', 'Avocado', 'Beans'];
  }
  if (['IN', 'PK'].includes(id)) {
    return ['Eggs', 'Paneer', 'Chicken', 'Chickpeas', 'Lentils (Dal)', 'Basmati Rice', 'Whole-Wheat Roti', 'Spinach'];
  }
  if (['JM', 'TT', 'BR', 'MX'].includes(id)) {
    return ['Chicken Thighs', 'Rice & Beans', 'Eggs', 'Ripe Plantain', 'Avocado', 'Bell Peppers', 'Sweet Potato', 'Lime'];
  }
  return ['Eggs', 'Chicken Breast', 'Salmon', 'Jasmine Rice', 'Sourdough', 'Greek Yogurt', 'Avocado', 'Baby Spinach'];
}

export function getAllCountrySeoHubs(): CountrySeoHub[] {
  return SUPPORTED_COUNTRIES.map((country) => ({
    slug: slugifyCountryName(country.name),
    country,
    deliveryApp: deliveryAppForCountry(country.id),
    typicalDeliveryCost: formatLocalMealCost(16.5, country.id),
    homeMealAvgCost: formatLocalMealCost(2.9, country.id),
    localStaples: localStaplesForCountry(country.id),
  }));
}

export function getCountrySeoHubBySlug(slug: string): CountrySeoHub | null {
  const norm = (slug || '').trim().toLowerCase();
  return (
    getAllCountrySeoHubs().find(
      (h) => h.slug === norm || h.country.id.toLowerCase() === norm
    ) || null
  );
}

/* ============================================================================
 * 3. TIKTOK-DISCOVER LONG-TAIL SEARCH IDEAS (/ideas/[slug] — 76 High-Intent Pages)
 * ========================================================================== */

export interface DiscoverIdeaPage {
  slug: string;
  title: string;
  h1: string;
  eyebrow: string;
  description: string;
  goal: GoalId;
  period: MealPeriod;
  filterTerm?: string;
  countryHint?: string;
  keywords: string[];
  bullets: string[];
  faqs: { q: string; a: string }[];
}

const GOAL_TIME_MATRIX: DiscoverIdeaPage[] = (() => {
  const goalConfigs: {
    goal: GoalId;
    slugPrefix: string;
    name: string;
    benefit: string;
    macroTag: string;
  }[] = [
    {
      goal: 'muscle_gym',
      slugPrefix: 'high-protein-gym',
      name: 'High-Protein & Gym Muscle',
      benefit: 'muscle recovery and lean strength',
      macroTag: '35g–48g protein',
    },
    {
      goal: 'reduce_weight',
      slugPrefix: 'weight-loss-slim',
      name: 'Weight Loss & Slim Debloat',
      benefit: 'high-satiety fat loss without starving',
      macroTag: '300–430 kcal · high volume',
    },
    {
      goal: 'curves_glutes',
      slugPrefix: 'curves-and-glutes',
      name: 'Curves, Hips & Glutes',
      benefit: 'lower-body training recovery with protein + slow carbs',
      macroTag: '32g–42g protein + slow carbs',
    },
    {
      goal: 'clear_skin',
      slugPrefix: 'clear-skin-glow',
      name: 'Clear Skin & Anti-Inflammatory',
      benefit: 'calm, glowing skin with Omega-3s and low grease',
      macroTag: 'Omega-3 · antioxidant rich',
    },
    {
      goal: 'add_weight',
      slugPrefix: 'clean-bulk-high-calorie',
      name: 'Clean Bulk & Healthy Weight Gain',
      benefit: 'dense whole-food calorie surplus with zero junk crash',
      macroTag: '630–780 kcal · whole foods',
    },
    {
      goal: 'balanced',
      slugPrefix: 'quick-healthy-everyday',
      name: 'Balanced Everyday Energy',
      benefit: 'steady focus and zero afternoon slump',
      macroTag: '10–20 min · budget friendly',
    },
  ];

  const periods: {
    period: Exclude<MealPeriod, 'all'>;
    slugSuffix: string;
    timeWord: string;
    minutesNote: string;
  }[] = [
    {
      period: 'morning',
      slugSuffix: 'breakfast-ideas',
      timeWord: 'Breakfast',
      minutesNote: '5 to 10 minutes before work or class',
    },
    {
      period: 'lunch',
      slugSuffix: 'lunch-ideas',
      timeWord: 'Lunch',
      minutesNote: '10 to 15 minutes with zero midday crash',
    },
    {
      period: 'dinner',
      slugSuffix: 'dinner-recipes',
      timeWord: 'Dinner',
      minutesNote: '12 to 20 minutes in one pan after a long day',
    },
    {
      period: 'late_night',
      slugSuffix: 'late-night-meals',
      timeWord: 'Late-Night',
      minutesNote: 'under 10 minutes when late hunger hits',
    },
  ];

  const pages: DiscoverIdeaPage[] = [];
  for (const g of goalConfigs) {
    for (const p of periods) {
      const slug = `${g.slugPrefix}-${p.slugSuffix}`;
      pages.push({
        slug,
        title: `${g.name} ${p.timeWord} Ideas (${g.macroTag})`,
        h1: `${g.name} ${p.timeWord} plates ready in ${p.minutesNote}.`,
        eyebrow: `${getGoalLabel(g.goal)} · ${p.timeWord} Video Feed`,
        description: `Swipe real ${p.timeWord.toLowerCase()} cooking videos tuned for ${g.benefit} (${g.macroTag}). Instant 1-screen recipes, local grocery cost, and live ingredient swaps on Mama Dish.`,
        goal: g.goal,
        period: p.period,
        keywords: [
          `${g.name.toLowerCase()} ${p.timeWord.toLowerCase()}`,
          `easy ${p.timeWord.toLowerCase()} for ${getGoalLabel(g.goal).toLowerCase()}`,
          `${g.macroTag} ${p.timeWord.toLowerCase()} recipes`,
          `quick ${p.timeWord.toLowerCase()} meal planner`,
        ],
        bullets: [
          `Every ${p.timeWord.toLowerCase()} dish is tuned for ${g.benefit} (${g.macroTag})`,
          `Ready in ${p.minutesNote} using everyday supermarket ingredients`,
          'Open any dish in the vertical video feed with built-in step countdown timers',
        ],
        faqs: [
          {
            q: `What is a fast ${g.name.toLowerCase()} ${p.timeWord.toLowerCase()} I can make right now?`,
            a: `Tap "Watch Live Video Feed" above to swipe ${p.timeWord.toLowerCase()} clips pre-filtered for ${getGoalLabel(g.goal)}, or tap Pick Dice so Mama chooses one winner in 3 seconds.`,
          },
          {
            q: 'Can I swap ingredients if my kitchen is missing something?',
            a: 'Yes! Open Ask Mama inside any recipe card and type what you have — she gives you an instant swap that keeps your macros on track.',
          },
        ],
      });
    }
  }
  return pages;
})();

const VIRAL_LONG_TAIL_IDEAS: DiscoverIdeaPage[] = [
  {
    slug: 'lazy-healthy-dinner-ideas',
    title: 'Lazy Healthy Dinner Ideas — Zero-Effort 10-Minute Meals',
    h1: 'Too tired to cook? Lazy healthy dinners ready in 10 minutes.',
    eyebrow: 'Zero Effort · 1 Pan · Beats Takeout',
    description: 'Exhausted after work or class? These lazy healthy dinners take 8–12 minutes in one pan with minimal chopping and almost zero dishes.',
    goal: 'balanced',
    period: 'dinner',
    keywords: ['lazy healthy dinner ideas', 'dinners when too tired to cook', '10 minute healthy dinners', 'easy lazy girl dinner'],
    bullets: ['Under 12 minutes from stove to plate', '1 skillet or air fryer — no pile of pots in the sink', '4x cheaper and faster than waiting on delivery'],
    faqs: [{ q: 'What is the easiest healthy dinner when I have zero energy?', a: '2–3 eggs with avocado toast, a 10-minute crispy tuna rice bowl, or air-fryer garlic chicken bites give you 30g+ protein with almost zero prep.' }],
  },
  {
    slug: 'meals-when-fridge-is-almost-empty',
    title: 'What to Cook When Your Fridge Is Almost Empty — AI Pantry Recipes',
    h1: 'Think there’s nothing to eat at home? Let Mama check your fridge.',
    eyebrow: 'AI Fridge Scanner · Pantry Staple Magic',
    description: 'Turn 2 eggs, half an onion, canned tuna, oats, or leftover rice into a real hot meal. Snap your fridge with Mama Vision AI or browse pantry-staple recipes.',
    goal: 'balanced',
    period: 'all',
    keywords: ['what to cook with empty fridge', 'meals with pantry staples only', 'no groceries dinner ideas', 'cook with what I have app'],
    bullets: ['Built around shelf-stable heroes: eggs, rice, pasta, tins, oats, frozen veg', 'Use Mama Vision camera scan to detect leftover ingredients instantly', 'Zero grocery store trip needed tonight'],
    faqs: [{ q: 'How can I find a recipe using only 3 ingredients I have left?', a: 'Open Mama Dish, tap Scan > Fridge / Ingredients (or Keypad), enter your 3 items, and your video feed immediately re-orders around them.' }],
  },
  {
    slug: 'broke-college-student-high-protein-meals',
    title: 'Broke College Student High-Protein Meals — Cheap Dorm & Apartment Food',
    h1: 'Hit 35g+ protein per meal on a broke student grocery budget.',
    eyebrow: 'Student Budget · High Protein · 1 Burner Friendly',
    description: 'Cheap high-protein student meals using eggs, canned tuna, chicken thighs, rice, oats, beans, and frozen greens — priced in your local currency.',
    goal: 'muscle_gym',
    period: 'all',
    keywords: ['broke college student meals high protein', 'cheap gym meals for students', 'student budget meal planner', 'cheap protein recipes'],
    bullets: ['Designed for 1 burner, 1 pan, or a dorm air fryer', 'Uses highest protein-per-dollar staples (eggs, tuna, thighs, beans, oats)', 'Tracks your weekly student food budget automatically'],
    faqs: [{ q: 'What are the cheapest high-protein foods for students?', a: 'Whole eggs, chicken thighs, canned tuna/sardines, Greek yogurt, peanut butter, oats, and black beans/lentils deliver the most protein per dollar.' }],
  },
  {
    slug: 'air-fryer-high-protein-meals',
    title: 'Air Fryer High-Protein Meals — Crispy 12-Minute Gym Recipes',
    h1: 'Crispy 12-minute Air Fryer meals packing 35g–48g protein.',
    eyebrow: 'Air Fryer Gear · Crispy Without Deep-Frying',
    description: 'Put your air fryer to work with garlic parmesan chicken bites, honey lemon salmon, suya chicken strips, and crispy tofu bowls.',
    goal: 'muscle_gym',
    period: 'dinner',
    filterTerm: 'air-fry',
    keywords: ['air fryer high protein meals', 'healthy air fryer dinner recipes', 'air fryer chicken breast bites', 'air fryer salmon 12 minutes'],
    bullets: ['Crisp golden edges using 1 tsp oil instead of deep-frying', 'Hands-free 9–12 minute cooking while you shower after the gym', 'Set Kitchen Gear to Air Fryer in Mama Dish Taste settings'],
    faqs: [{ q: 'Can I filter Mama Dish to prioritize Air Fryer recipes?', a: 'Yes! Open Profile > Taste and tap Air Fryer under Kitchen Gear.' }],
  },
  {
    slug: 'air-fryer-weight-loss-dinners',
    title: 'Air Fryer Weight Loss Dinners — Low-Calorie Crispy Meals Under 400 kcal',
    h1: 'Crispy comfort food under 400 calories straight from your air fryer.',
    eyebrow: 'Slim & Debloat · Air Fryer · Low Oil',
    description: 'Cut 250+ calories of cooking oil per meal without losing crunch. Swipe light, high-protein air-fryer dinners that keep you full all evening.',
    goal: 'reduce_weight',
    period: 'dinner',
    keywords: ['air fryer weight loss recipes', 'low calorie air fryer dinners', 'healthy air fryer meals for fat loss'],
    bullets: ['Saves 200–300 hidden oil calories per dinner automatically', 'High protein + veggie volume stops late-night cravings', 'Zero smoky kitchen or greasy pan scrubbing'],
    faqs: [{ q: 'Is air frying good for weight loss?', a: 'Yes — air frying achieves crisp, roasted texture with a light 1-teaspoon mist of oil instead of tablespoons of pan oil.' }],
  },
  {
    slug: 'one-pan-dinners-zero-cleanup',
    title: 'One-Pan Dinners With Zero Cleanup — Fast Skillet Meals',
    h1: 'One pan. Fifteen minutes. Almost nothing to wash after dinner.',
    eyebrow: '1-Pan Kitchen Gear · Weeknight Lifesaver',
    description: 'Every single dish here cooks in one skillet or pot from start to finish so you spend your evening relaxing, not scrubbing dishes.',
    goal: 'balanced',
    period: 'dinner',
    keywords: ['one pan dinner ideas', 'one skillet healthy meals', 'no dishes dinner recipes', 'one pot 15 minute meals'],
    bullets: ['Protein, aromatics, and carbs finish together in one skillet', 'Built-in step timers guide you through every stage', 'Default 1-Pan filter available inside Mama Dish'],
    faqs: [{ q: 'How do one-pan meals stay flavorful quickly?', a: 'Searing seasoned protein first builds golden fond in the pan, which instantly flavors your rice, pasta, greens, or eggs.' }],
  },
  {
    slug: 'no-cook-high-protein-lunches',
    title: 'No-Cook High-Protein Lunches — 5-Minute Desk & Work Meals',
    h1: 'No stove? Assemble a 30g+ protein lunch in 5 minutes flat.',
    eyebrow: 'Zero Cooking · Office, Dorm & Hot-Weather Friendly',
    description: 'Mediterranean tuna chickpea feta bowls, crispy nori tuna cups, overnight protein berry jars, and sardine avocado toasts.',
    goal: 'reduce_weight',
    period: 'lunch',
    filterTerm: 'tuna',
    keywords: ['no cook high protein lunch', 'cold healthy lunch ideas for work', '5 minute high protein meals no stove'],
    bullets: ['Ready in 5–7 minutes with zero stove or microwave', 'Great for office lunches, hot summer days, and dorm rooms', 'High protein + fiber prevents the 3 PM sugar crash'],
    faqs: [{ q: 'How do I hit 30g protein without cooking?', a: 'Combine canned tuna or salmon, Greek yogurt, cottage cheese, chickpeas, feta, seeds, or pre-boiled eggs.' }],
  },
  {
    slug: 'halal-high-protein-meal-plan',
    title: 'Halal High-Protein Meal Plan & Quick Recipes — Mama Dish',
    h1: '100% Halal-friendly high-protein meals ready in 15 minutes.',
    eyebrow: 'Halal Filter Built-In · Zero Pork or Alcohol',
    description: 'Tap the Halal chip in Mama Dish Taste settings for clean, high-protein chicken, beef, lamb, fish, egg, and legume recipes with zero pork or alcohol ingredients.',
    goal: 'muscle_gym',
    period: 'all',
    keywords: ['halal high protein meals', 'halal meal planner app', 'halal gym recipes easy', 'quick halal dinner ideas'],
    bullets: ['1-tap Halal dietary filter excludes pork, bacon, ham, and cooking alcohol', 'Includes global favorites: suya chicken, shakshuka, wraps, curries, and steak bowls', 'Full macro & budget tracking included free'],
    faqs: [{ q: 'Does Mama Dish have a strict Halal filter?', a: 'Yes — select Halal in Profile > Taste (or during 10-second Welcome Setup) and every non-halal ingredient is strictly excluded from your feed.' }],
  },
  {
    slug: 'dairy-free-clear-skin-meals',
    title: 'Dairy-Free Clear Skin Meals — Low-Glycemic Anti-Inflammatory Recipes',
    h1: 'Calm breakouts and bloat with delicious dairy-free glow plates.',
    eyebrow: 'Dairy-Free + Clear Skin · Omega-3 & Greens',
    description: 'Cutting dairy for your skin or digestion? Swipe creamy coconut-turmeric curries, crispy salmon avocado bowls, peppered fish, and jammy egg plates with zero dairy.',
    goal: 'clear_skin',
    period: 'all',
    keywords: ['dairy free clear skin diet', 'acne friendly dinner recipes', 'dairy free anti inflammatory meals', 'hormonal acne meal plan'],
    bullets: ['Zero milk, cheese, cream, or whey triggers', 'Uses avocado, olive oil, tahini, and light coconut milk for richness', 'High in zinc, selenium, vitamin E, and Omega-3s'],
    faqs: [{ q: 'Can I combine Clear Skin goal with Dairy-Free on Mama Dish?', a: 'Yes — choose Clear Skin as your goal and toggle Dairy-Free in Profile > Taste so every video matches both.' }],
  },
  {
    slug: 'dairy-free-high-protein-dinners',
    title: 'Dairy-Free High-Protein Dinners — 35g+ Protein Without Whey or Cheese',
    h1: 'Hit 40g protein per dinner with zero cheese, milk, or whey.',
    eyebrow: 'Lactose-Free Muscle Fuel · Clean Digestion',
    description: 'Build lean muscle without dairy bloat using seared chicken, steak bites, salmon, shrimp, eggs, tofu, and beans.',
    goal: 'muscle_gym',
    period: 'dinner',
    keywords: ['dairy free high protein meals', 'lactose free gym meals', 'high protein dinners without cheese'],
    bullets: ['Easy on digestion with zero lactose bloat', '35g–48g complete whole-food protein per plate', 'Bold herb, citrus, garlic, chili, and spice glazes'],
    faqs: [{ q: 'What sauces replace cream and cheese in high-protein dinners?', a: 'Lemon-garlic olive oil, honey-chipotle, gochujang-soy, chimichurri herbs, salsa, and blended pepper reductions add huge flavor without dairy.' }],
  },
  {
    slug: 'gluten-free-15-minute-dinners',
    title: 'Gluten-Free 15-Minute Dinners — Naturally Gluten-Free Whole Meals',
    h1: 'Naturally gluten-free dinners ready in 15 minutes.',
    eyebrow: 'Gluten-Free Filter · Rice, Potato, Plantain & Corn Bases',
    description: 'No expensive processed gluten-free substitutes needed — cook naturally gluten-free rice bowls, sweet potato skillets, salmon & greens, yam dishes, and corn tacos.',
    goal: 'balanced',
    period: 'dinner',
    keywords: ['gluten free 15 minute dinners', 'naturally gluten free meal planner', 'easy gluten free weeknight recipes'],
    bullets: ['Built on naturally gluten-free whole carbs: rice, potatoes, sweet potato, yam, plantain, oats', '1-tap Gluten-Free toggle inside Profile > Taste', 'Fast 1-pan prep with everyday grocery items'],
    faqs: [{ q: 'Are rice and potato bowls naturally gluten-free?', a: 'Yes! Whole rice, potatoes, sweet potatoes, plantains, yams, eggs, meats, fish, and vegetables are naturally gluten-free (just use tamari in place of wheat soy sauce).' }],
  },
  {
    slug: 'vegetarian-30g-protein-meals',
    title: 'Vegetarian 30g+ Protein Meals — Fast Meatless Muscle & Satiety',
    h1: 'Meatless meals that still hit 30g+ of real, filling protein.',
    eyebrow: 'Vegetarian Filter · Eggs, Greek Yogurt, Paneer, Tofu & Beans',
    description: 'Stop eating low-protein vegetarian plates that leave you hungry an hour later. Combine eggs, Greek yogurt, cottage cheese, paneer, tofu, chickpeas, and lentils.',
    goal: 'muscle_gym',
    period: 'all',
    keywords: ['vegetarian 30g protein meals', 'high protein vegetarian meal planner', 'meatless gym meals fast'],
    bullets: ['Smart protein stacking hits 28g–38g protein without meat', '10–15 minute cook times', '1-tap Vegetarian filter built into Mama Dish'],
    faqs: [{ q: 'How do vegetarians hit 30g+ protein in one quick meal?', a: 'Stack two vegetarian protein sources together — like 2 eggs + Greek yogurt (Cilbir), cottage cheese + oats + eggs (pancakes), or paneer + chickpeas.' }],
  },
  {
    slug: 'vegan-high-protein-budget-meals',
    title: 'Vegan High-Protein Budget Meals — 15-Minute Plant-Based Recipes',
    h1: '100% plant-based, high-protein, and friendly on your wallet.',
    eyebrow: 'Vegan Filter · Tofu, Chickpeas, Black Beans, Lentils & Peanut',
    description: 'Crispy garlic tofu stir-fries, chickpea spinach coconut curries, black bean sweet potato skillets, and peanut noodles — zero animal products, maximum flavor.',
    goal: 'balanced',
    period: 'all',
    filterTerm: 'tofu',
    keywords: ['vegan high protein budget meals', 'cheap plant based dinner ideas', '15 minute vegan protein recipes'],
    bullets: ['Uses affordable supermarket staples instead of pricey fake meats', 'Rich in plant protein, iron, and gut-healthy fiber', 'Toggle Vegan in Profile > Taste for a 100% plant-based video feed'],
    faqs: [{ q: 'Does Mama Dish support a 100% Vegan video feed?', a: 'Yes — tap Vegan in Taste settings and Mama excludes all meat, fish, eggs, dairy, and honey automatically.' }],
  },
  {
    slug: 'post-workout-40g-protein-meals',
    title: 'Post-Workout 40g Protein Meals — Fast Anabolic Recovery Plates',
    h1: 'Just finished training? Cook 40g+ protein in under 15 minutes.',
    eyebrow: 'Anabolic Window · High Protein + Glycogen Refill',
    description: 'Refuel after lifting or cardio with fast-digesting carbs and 40g+ complete protein: chicken rice bowls, Korean beef & eggs, steak bites, and protein pancakes.',
    goal: 'muscle_gym',
    period: 'dinner',
    keywords: ['40g protein meals post workout', 'after gym dinner ideas fast', 'muscle recovery meal recipes'],
    bullets: ['Optimal 1:1 to 1.5:1 carb-to-protein recovery ratio', 'Faster than driving to a fast-casual bowl shop', 'Saves $12–$18 every single training day'],
    faqs: [{ q: 'What is the best meal to eat right after the gym?', a: 'A meal with 35g–45g complete protein (chicken, lean beef, eggs, fish, or tofu) paired with clean carbs like jasmine rice, potatoes, oats, or fruit.' }],
  },
  {
    slug: 'leg-day-glute-recovery-meals',
    title: 'Leg Day & Glute Growth Meals — Protein + Slow-Carb Recipes',
    h1: 'Train glutes hard? Feed them the protein and carbs they need to grow.',
    eyebrow: 'Curves & Hips · Post-Leg-Day Nutrition',
    description: 'Glutes are the largest muscle group in your body — starving after leg day kills your progress. Swipe steak & sweet potato, salmon rice, and chicken black bean bowls.',
    goal: 'curves_glutes',
    period: 'dinner',
    keywords: ['meals for glute growth', 'what to eat after leg day', 'curves and hips diet plan', 'glute building dinner ideas'],
    bullets: ['35g+ protein paired with slow carbs (sweet potato, rice, plantain, oats)', 'Supports lean lower-body muscle recovery without junk bloat', 'Track your weekly consistency streak right on the calendar'],
    faqs: [{ q: 'Can you grow glutes while undereating carbs?', a: 'Hard lower-body training needs carbs to fuel heavy sets and spare protein for muscle repair. Slow carbs + 30g+ protein is the sweet spot.' }],
  },
  {
    slug: 'gut-friendly-anti-bloat-meals',
    title: 'Gut-Friendly Anti-Bloat Meals — Wake Up Flat & Energized',
    h1: 'Light, warm, gut-friendly dinners that banish heavy evening bloat.',
    eyebrow: 'Slim & Debloat · Ginger, Potassium & Light Oil',
    description: 'Ditch excess sodium and deep-fried takeout oils. Cook ginger-turmeric broths, grilled fish, zucchini shrimp, and potassium-rich avocado & greens.',
    goal: 'reduce_weight',
    period: 'dinner',
    keywords: ['anti bloat dinner recipes', 'debloat meals for flat stomach', 'gut friendly easy dinners', 'low sodium healthy meals'],
    bullets: ['Potassium-rich ingredients flush excess water retention overnight', 'Fresh ginger, turmeric, lemon, and herbs soothe digestion', 'Zero heavy seed-oil frying'],
    faqs: [{ q: 'What foods help reduce bloating fast?', a: 'Potassium-rich foods (avocado, leafy greens, sweet potato, salmon), fresh ginger, cucumber, Greek yogurt probiotics, and plenty of water.' }],
  },
  {
    slug: 'tiktok-viral-salmon-rice-bowl',
    title: 'TikTok Viral Crispy Salmon Rice Bowl Recipe (14 Minutes, High-Protein)',
    h1: 'Make the viral TikTok Salmon Avocado Rice Bowl in 14 minutes.',
    eyebrow: 'Viral TikTok Hit · Omega-3 + 36g Protein',
    description: 'Skip heavy mayo — cube fresh salmon for crispy golden edges in 5 minutes, layer over warm rice with avocado & cucumber, and drizzle with spicy sriracha yogurt.',
    goal: 'clear_skin',
    period: 'lunch',
    filterTerm: 'salmon',
    keywords: ['tiktok salmon rice bowl recipe', 'viral salmon avocado rice bowl healthy', 'emily mariko salmon rice high protein'],
    bullets: ['Crispier and faster by cubing salmon before searing', 'Light sriracha-yogurt swap saves 160 calories vs mayo', 'Watch the video and cook step-by-step in Mama Dish'],
    faqs: [{ q: 'Can I make the viral salmon rice bowl with leftover salmon or canned salmon?', a: 'Yes! Flake leftover cooked salmon with warm rice under a damp paper towel, or crisp fresh cubed salmon in 5 minutes.' }],
  },
  {
    slug: 'tiktok-marry-me-chicken-healthy',
    title: 'Viral 15-Minute Marry Me Chicken Pasta (Light High-Protein Version)',
    h1: 'Creamy viral Marry Me Chicken Pasta — lightened up for weeknights.',
    eyebrow: 'Viral TikTok Comfort · 38g Protein · 15 Mins',
    description: 'All the garlicky sun-dried tomato creamy magic of viral Marry Me Chicken, made in 15 minutes without a pint of heavy whipping cream.',
    goal: 'balanced',
    period: 'dinner',
    filterTerm: 'marry me',
    keywords: ['healthy marry me chicken pasta', '15 minute marry me chicken recipe', 'high protein marry me chicken tiktok'],
    bullets: ['Uses light cream cheese + starchy pasta water for silky sauce', 'Packed with seared chicken breast and wilted baby spinach', 'Ready in 15 minutes flat'],
    faqs: [{ q: 'How do you make Marry Me Chicken lighter without losing creaminess?', a: 'Emulsify 2 tablespoons of light cream cheese or Greek yogurt with hot starchy pasta water and sun-dried tomato oil.' }],
  },
  {
    slug: 'tiktok-smash-burger-tacos-high-protein',
    title: 'Viral Smash Burger Tacos (High-Protein, 12-Minute Skillet Recipe)',
    h1: 'Crispy lacy-edge Smash Burger Tacos in 12 minutes at home.',
    eyebrow: 'Viral TikTok Hit · 36g Protein · Faster Than Drive-Thru',
    description: 'Press seasoned lean beef straight onto mini tortillas, sear meat-side down for crispy burger edges, and top with pickles, lettuce, and light burger yogurt sauce.',
    goal: 'balanced',
    period: 'dinner',
    filterTerm: 'smash burger',
    keywords: ['viral smash burger tacos recipe', 'high protein smash burger tacos', 'healthy big mac tacos tiktok'],
    bullets: ['Cooks in 4.5 minutes per batch in a regular skillet', 'Lean 90/10 beef + Greek yogurt burger sauce keeps macros clean', 'Guaranteed crowd-pleaser that kills fast-food cravings'],
    faqs: [{ q: 'Do raw beef smash tacos cook all the way through?', a: 'Yes — because you smash a thin layer of beef directly onto the tortilla, searing meat-side down for 3.5 minutes cooks it completely with crispy edges.' }],
  },
  {
    slug: 'tiktok-turkish-eggs-cilbir',
    title: 'Viral Turkish Eggs (Cilbir) With Garlic Greek Yogurt — 10-Minute Recipe',
    h1: 'Turn 2 eggs and Greek yogurt into an unforgettable 10-minute brunch.',
    eyebrow: 'Viral Brunch · 26g Protein · 10 Minutes',
    description: 'Runny eggs over cool garlicky Greek yogurt finished with warm smoked-paprika olive oil and crusty toasted sourdough.',
    goal: 'balanced',
    period: 'morning',
    filterTerm: 'turkish',
    keywords: ['turkish eggs cilbir recipe', 'viral yogurt eggs breakfast tiktok', 'high protein savory greek yogurt eggs'],
    bullets: [' Greek yogurt base sneaks +14g extra protein under your eggs', 'Ready in 10 minutes with 5 simple ingredients', 'Feels like a $19 cafe brunch for ~$2 at home'],
    faqs: [{ q: 'Can I make Turkish eggs with soft-boiled or fried eggs instead of poached?', a: 'Absolutely — 6.5-minute jammy boiled eggs or crispy-edge sunny-side eggs taste just as good over the garlic yogurt.' }],
  },
  {
    slug: 'tiktok-cottage-cheese-high-protein-recipes',
    title: 'Viral Cottage Cheese High-Protein Recipes — Pancakes, Pasta & Toast',
    h1: 'Hate cottage cheese texture? Blend it for effortless 36g-protein meals.',
    eyebrow: 'High-Protein Hack · Smooth Blender Magic',
    description: 'Once blended smooth, cottage cheese tastes like rich ricotta or diner pancake batter while packing 25g of muscle-building protein per cup.',
    goal: 'muscle_gym',
    period: 'morning',
    filterTerm: 'cottage',
    keywords: ['tiktok cottage cheese pancakes', 'blended cottage cheese high protein recipes', 'cottage cheese oat pancakes'],
    bullets: ['20 seconds in a blender removes 100% of curds', 'Makes fluffy 36g-protein berry oat pancakes with zero protein-powder chalkiness', 'Also melts into creamy high-protein tomato pasta sauces'],
    faqs: [{ q: 'Can I substitute Greek yogurt if I do not have cottage cheese?', a: 'Yes — thick Greek yogurt works 1-for-1 in blender oat pancakes and savory sauces.' }],
  },
  {
    slug: 'healthy-nigerian-weight-loss-meal-plan',
    title: 'Healthy Nigerian Weight Loss Meals — Slim Down Eating Real Naija Food',
    h1: 'Lose weight eating real Nigerian flavors — no bland foreign salads required.',
    eyebrow: 'Nigeria · Slim & Debloat · Naira Budget Friendly',
    description: 'Smart portioned Jollof & grilled chicken, peppered Titus fish & greens, boiled plantain & egg sauce, suya chicken bowls, and okro/efo with lean protein.',
    goal: 'reduce_weight',
    period: 'all',
    countryHint: 'NG',
    keywords: ['nigerian weight loss meal plan', 'healthy nigerian food for fat loss', 'low calorie nigerian dinners', 'naija weight loss timetable'],
    bullets: ['Uses everyday Nigerian market staples priced in Naira (₦)', 'Cuts excess palm/vegetable oil by 70% while keeping authentic pepper & spice', 'High protein from Titus fish, chicken, turkey, eggs, and beans'],
    faqs: [{ q: 'Can I eat Jollof rice or swallow and still lose weight?', a: 'Yes! The secret is cooking with 1–2 teaspoons of oil instead of a cup, keeping rice/swallow to one fist-sized portion, and doubling the grilled chicken, fish, and vegetables.' }],
  },
  {
    slug: 'high-protein-nigerian-gym-meals',
    title: 'High-Protein Nigerian Gym Meals — Build Muscle With Local Naija Food',
    h1: '40g+ protein Nigerian meals to build lean muscle without imported supplements.',
    eyebrow: 'Nigeria · Gym Muscle · Real Market Protein',
    description: 'Suya chicken & egg avocado bowls, grilled turkey & Jollof spaghetti, Asaro & Titus fish, honey beans & plantain, and 4-egg sardine scrambles.',
    goal: 'muscle_gym',
    period: 'all',
    countryHint: 'NG',
    keywords: ['high protein nigerian meals for bodybuilding', 'nigerian gym diet food', 'cheap protein foods in nigeria', 'muscle building nigerian food'],
    bullets: ['Zero expensive whey powder required — real chicken, turkey, Titus fish, eggs, sardines, and beans', 'Priced accurately for Nigerian weekly grocery budgets in ₦', 'Fast 15-to-22 minute prep times'],
    faqs: [{ q: 'What are the most affordable high-protein foods in Nigeria?', a: 'Crates of eggs, frozen chicken/turkey cutlets, Titus/mackerel fish, sardines, beans (ewa), groundnuts, and soy/tofu (wara).' }],
  },
  {
    slug: 'budget-nigerian-student-food-timetable',
    title: 'Budget Nigerian Student Food Timetable — Fast 1-Burner Meals in Naira',
    h1: 'Eat rich, balanced meals in school without going broke mid-month.',
    eyebrow: 'Student Budget · 1 Burner · Naira Tracker',
    description: 'Smart student meals using eggs, rice, spaghetti, plantain, beans, sardines, and yam — plus smart ordering guides when you eat out on campus.',
    goal: 'balanced',
    period: 'all',
    countryHint: 'NG',
    keywords: ['nigerian student food timetable on a budget', 'cheap meals to cook in hostel nigeria', '15 minute nigerian student recipes'],
    bullets: ['All recipes work on a single gas burner or hotplate', 'Tracks your weekly Naira spend automatically across home meals & orders', 'Auto-merges your saved dishes into a 1-tap Market List'],
    faqs: [{ q: 'How can a student in Nigeria balance budget and healthy eating every week?', a: 'Keep staples like eggs, rice, beans, spaghetti, oats, and pepper base handy for 15-minute plates, and use Mama Smart Order guides on busy exam nights.' }],
  },
  {
    slug: 'ghanaian-healthy-meal-ideas',
    title: 'Healthy Ghanaian Meal Planner & Quick Recipes (Priced in GH₵)',
    h1: 'Authentic Ghanaian flavors tuned for fitness, glow, and your GH₵ budget.',
    eyebrow: 'Ghana · Waakye, Tilapia, Plantain & Eggs',
    description: 'Swipe Waakye & grilled tilapia, red-red beans & seared plantain, spiced egg stews, and high-protein chicken bowls priced in Ghanaian Cedis.',
    goal: 'balanced',
    period: 'all',
    countryHint: 'GH',
    keywords: ['healthy ghanaian meals', 'ghana meal planner app', 'weight loss ghanaian food', 'high protein ghana recipes'],
    bullets: ['Priced natively in Ghanaian Cedis (GH₵)', 'Balances beloved local staples with lean grilled fish, chicken, and eggs', 'Includes both 15-minute home recipes and Smart Order tips when eating out'],
    faqs: [{ q: 'Does Mama Dish support Ghanaian Cedis (GH₵)?', a: 'Yes! Select Ghana (or just visit from Ghana) and all weekly budgets and plate costs show in GH₵ automatically.' }],
  },
  {
    slug: 'kenyan-budget-meal-planner',
    title: 'Kenyan Meal Planner & Quick Home Recipes (Priced in KSh)',
    h1: 'Everyday Kenyan meals tuned for energy, muscle, and KSh planning.',
    eyebrow: 'Kenya · Sukuma Wiki, Beef, Ugali, Eggs & Beans',
    description: 'Quick Sukuma Wiki & lean beef ugali, high-protein egg & avocado plates, chapati wraps, and pilau bowls — priced in Kenyan Shillings.',
    goal: 'balanced',
    period: 'all',
    countryHint: 'KE',
    keywords: ['kenyan meal planner', 'healthy kenyan dinner ideas', 'budget meals in nairobi ksh', 'quick kenyan recipes'],
    bullets: ['Native Kenyan Shilling (KSh) weekly budget tracker', '15–20 minute weeknight recipes with local market staples', 'Works whether you cook at home or snap plates you ordered out'],
    faqs: [{ q: 'Does Mama Dish detect visitors in Kenya automatically?', a: 'Yes — visitors in Kenya see KSh pricing and East African staples right from the first swipe.' }],
  },
  {
    slug: 'south-african-high-protein-budget-meals',
    title: 'South African High-Protein & Quick Meals (Priced in Rand)',
    h1: 'Zesty South African home meals & smart order picks in Rand.',
    eyebrow: 'South Africa · Peri-Peri Chicken, Steak, Eggs & Chakalaka',
    description: 'Peri-peri grilled chicken salads, lean mince rice bowls, steak & sweet potato, and 10-minute high-protein breakfasts — tracked in Rand (R).',
    goal: 'muscle_gym',
    period: 'all',
    countryHint: 'ZA',
    keywords: ['south african budget meals', 'high protein meals south africa rand', 'healthy dinner ideas south africa'],
    bullets: ['Native South African Rand (R) budget & per-plate costs', '15-minute 1-pan and air-fryer recipes (load-shedding friendly speed!)', 'Full AI fridge scanner included'],
    faqs: [{ q: 'Can I track my weekly grocery budget in Rand (ZAR)?', a: 'Yes — Mama Dish prices every plate and weekly budget natively in Rand for South Africa.' }],
  },
  {
    slug: 'caribbean-high-protein-home-cooking',
    title: 'Healthy Caribbean & Jamaican High-Protein Recipes — Jerk, Rice & Plantain',
    h1: 'Bold island flavor, high protein, and weeknight speed.',
    eyebrow: 'Caribbean Soul · Jerk Chicken, Rice & Peas, Plantain & Fish',
    description: 'Air-fried or skillet-charred Jerk chicken thighs, coconut-thyme rice & kidney beans, seared plantain, and peppered fish tuned for your body goal.',
    goal: 'curves_glutes',
    period: 'dinner',
    countryHint: 'JM',
    keywords: ['healthy caribbean recipes', 'high protein jamaican jerk chicken bowl', 'caribbean meal planner'],
    bullets: ['Authentic scotch bonnet, thyme, allspice, ginger, and lime flavor', 'Smart oil control keeps macros clean for gym, curves, or fat loss', 'Ready in ~20 minutes on a weeknight'],
    faqs: [{ q: 'Is jerk chicken good for muscle and weight loss?', a: 'Grilled or air-fried jerk chicken is one of the best fitness meals on earth — massive spice flavor with almost zero added sugar or oil calories.' }],
  },
  {
    slug: 'indian-high-protein-dinner-ideas',
    title: 'High-Protein Indian Home Meals — Fast Paneer, Egg, Chicken & Dal Recipes',
    h1: 'Hit your daily protein target with 15-minute Indian home cooking.',
    eyebrow: 'South Asia · Masala Egg Bhurji, Tandoori Paneer, Chickpea Curry',
    description: 'Both vegetarian and non-veg high-protein Indian meals: Masala Egg Bhurji, Tandoori Paneer chickpea wraps, chicken tikka bowls, and turmeric dal.',
    goal: 'muscle_gym',
    period: 'all',
    countryHint: 'IN',
    keywords: ['high protein indian dinner ideas', 'indian vegetarian gym meals', 'quick 15 minute indian recipes healthy'],
    bullets: ['Supports both Vegetarian and chicken/egg/fish preferences', 'Native Indian Rupee (₹) pricing when browsing from India', 'Light oil tadka methods keep digestion light'],
    faqs: [{ q: 'How can I increase protein in everyday Indian meals?', a: 'Center your plate around paneer, eggs (bhurji/boiled), Greek yogurt/dahi, soya/tofu, chickpeas, lentils, or grilled chicken tikka alongside 1–2 rotis.' }],
  },
  {
    slug: 'mediterranean-15-minute-diet-meals',
    title: '15-Minute Mediterranean Diet Meals — Olive Oil, Fish, Greens & Chickpeas',
    h1: 'The world’s healthiest eating style — simplified to 15 minutes.',
    eyebrow: 'Mediterranean · Heart, Skin & Longevity',
    description: 'Lemon-oregano chicken tzatziki bowls, garlic prawn linguine, chickpea feta salads, shakshuka eggs, and crispy olive-oil salmon.',
    goal: 'clear_skin',
    period: 'all',
    keywords: ['15 minute mediterranean diet recipes', 'easy mediterranean dinner ideas', 'mediterranean high protein bowls'],
    bullets: ['Extra-virgin olive oil, fish, herbs, lemon, legumes, and Greek yogurt', 'Ranked #1 eating pattern for skin glow and steady energy', 'Zero complicated chef steps'],
    faqs: [{ q: 'Is the Mediterranean diet expensive?', a: 'Not when you use pantry staples like canned chickpeas, tins of tuna/sardines, eggs, tomatoes, garlic, lemon, and seasonal greens.' }],
  },
  {
    slug: 'korean-inspired-high-protein-bowls',
    title: 'Korean-Inspired High-Protein Rice Bowls — 14-Minute Weeknight Recipes',
    h1: 'Sweet, savory, spicy Korean protein bowls in 14 minutes.',
    eyebrow: 'Gochujang Beef · Crispy Tofu · Jammy Eggs',
    description: 'Brown lean beef, chicken, or crispy tofu with garlic, ginger, soy, and gochujang over steamed rice with crisp cucumber and jammy eggs.',
    goal: 'muscle_gym',
    period: 'dinner',
    filterTerm: 'gochujang',
    keywords: ['korean beef bowl high protein', 'easy gochujang ground beef recipe', 'korean meal prep bowls 15 minutes'],
    bullets: ['40g+ protein in one bowl', 'Cooks in 14 minutes in a single skillet', 'Meal-preps beautifully for 3 days of work lunches'],
    faqs: [{ q: 'What can I swap if I do not have gochujang paste?', a: 'Mix sriracha or chili flakes with soy sauce, a teaspoon of honey, and grated garlic — Ask Mama gives instant swaps for any pantry!' }],
  },
  {
    slug: 'mexican-high-protein-burrito-bowls',
    title: 'High-Protein Burrito & Taco Bowls — 15-Minute Recipe + Smart Order Guide',
    h1: 'Charred honey-chipotle protein bowls — cook in 15 mins or order smart.',
    eyebrow: 'Honey Chipotle Chicken · Turkey Taco Skillet · Street Corn',
    description: 'Charred honey-chipotle chicken, black beans, corn salsa, avocado, and zesty Greek-yogurt lime drizzle — plus how to customize bowls when ordering out.',
    goal: 'muscle_gym',
    period: 'dinner',
    filterTerm: 'chipotle',
    keywords: ['homemade chipotle chicken bowl high protein', 'healthy taco bowl recipe 15 minutes', 'mexican meal prep bowls'],
    bullets: ['38g–46g protein per bowl with real avocado', 'Includes 1-tap Smart Order guide when grabbing burrito bowls on the go', 'Ready in 15–16 minutes at home'],
    faqs: [{ q: 'How do you get charred Chipotle-style chicken flavor at home?', a: 'Use diced chicken thighs in a hot skillet and sear undisturbed for 4 minutes before glazing with honey, chipotle/paprika, garlic, and lime.' }],
  },
  {
    slug: 'stop-ordering-doordash-15-minute-dinners',
    title: '15-Minute Weeknight Dinners & Smart Delivery Order Picks',
    h1: 'Decide dinner in 10 seconds — cook in 14 minutes or order smart for your goal.',
    eyebrow: 'Zero Decision Fatigue · Cook Fast or Order Smart',
    description: 'End the 30-minute dinner scroll. Swipe sizzling 15-minute skillet recipes when you want to cook, or flip to Mama Smart Order guides when ordering delivery.',
    goal: 'balanced',
    period: 'dinner',
    countryHint: 'US',
    keywords: ['15 minute weeknight dinners', 'what to eat for dinner tonight', 'healthy delivery order ideas and quick recipes'],
    bullets: ['10 to 16 minutes total cook time on nights you cook at home', '1-tap Smart Order guide + 3-second Plate Snap on nights you order delivery', 'Weekly Streak Shield keeps your consistency alive all week'],
    faqs: [{ q: 'Can I log food delivery and restaurant meals in Mama Dish?', a: 'Yes! Mama Dish supports both 15-minute home cooking and ordering delivery — snap your delivery bowl or tap Log Smart Order to keep your goal ring climbing.' }],
  },
  {
    slug: 'stop-ordering-chowdeck-cook-at-home',
    title: '15-Minute Nigerian Weeknight Dinners & Smart Order Guide (Naira)',
    h1: 'Hot Nigerian dinners decided in 10 seconds — cook fast or order smart.',
    eyebrow: 'Nigeria Meal Companion · Real Naira Tracking',
    description: '10-minute Dodo & peppered eggs, Suya chicken bowls, Jollof spaghetti, and peppered fish — with Smart Order tweaks for busy Lagos evenings.',
    goal: 'balanced',
    period: 'dinner',
    countryHint: 'NG',
    keywords: ['quick dinner ideas nigeria', '15 minute nigerian meals', 'healthy nigerian food planner naira'],
    bullets: ['Cook in 12–15 mins with home staples or flip to Order Smart on busy nights', 'Auto-merges saved recipes into a WhatsApp-ready Market List', 'Tracks your weekly Naira food budget effortlessly'],
    faqs: [{ q: 'What is the fastest Nigerian dinner after evening traffic?', a: '10-minute Dodo & peppered eggs, 12-minute sardine egg stir-fry rice, or ordering grilled peppered fish/chicken with plantain and water.' }],
  },
  {
    slug: 'stop-ordering-deliveroo-quick-uk-dinners',
    title: '15-Minute UK Fakeaway Dinners & Smart Takeaway Picks (£ GBP)',
    h1: 'Decide UK weeknight dinners in seconds — 15-minute recipes or smart orders.',
    eyebrow: 'UK Meal Companion · Priced in £ GBP',
    description: 'Garlic prawn chilli linguine, crispy smash-burger tacos, peri-peri chicken bowls, and chickpea curry — ready in 12–15 minutes or logged when ordering in.',
    goal: 'balanced',
    period: 'dinner',
    countryHint: 'GB',
    keywords: ['healthy fakeaway recipes uk', 'quick 15 minute dinners uk', 'healthy takeaway order ideas uk'],
    bullets: ['Priced natively in £ GBP for UK grocery & meal planning', 'Supports both 15-minute home cooking and 3-second takeaway plate snaps', 'Zero subscription required to swipe, plan, and build your Market List'],
    faqs: [{ q: 'Does Mama Dish show UK prices in Pounds (£)?', a: 'Yes — UK visitors automatically get £ GBP weekly budgets and per-meal cost estimates.' }],
  },
  {
    slug: 'pcos-friendly-low-glycemic-dinners',
    title: 'Low-Glycemic Hormone-Friendly Meals — Protein, Fiber & Healthy Fats',
    h1: 'Steady blood sugar, zero crash: protein + fiber + healthy fat plates.',
    eyebrow: 'Blood-Sugar Steady · Anti-Inflammatory',
    description: 'Pair 30g+ protein with non-starchy greens, olive oil, avocado, salmon, eggs, and slow-digesting legumes or sweet potato.',
    goal: 'clear_skin',
    period: 'all',
    keywords: ['low glycemic dinner ideas', 'pcos friendly high protein recipes', 'blood sugar friendly meals easy'],
    bullets: ['Avoids naked refined carbs that spike insulin and crash energy', 'Rich in Omega-3 fish, fiber, magnesium, and healthy fats', 'Dairy-Free and Gluten-Free toggles ready in 1 tap'],
    faqs: [{ q: 'What makes a meal low-glycemic and hormone-friendly?', a: 'Leading every meal with 25g–35g protein, colorful fibrous vegetables, and healthy fats (olive oil, avocado, salmon, nuts/seeds) before slow carbs.' }],
  },
  {
    slug: 'meal-prep-bowls-that-dont-get-soggy',
    title: 'High-Protein Meal Prep Bowls That Still Taste Fresh on Day 4',
    h1: 'Meal-prep lunches you’ll actually look forward to eating.',
    eyebrow: '2x Portion Scaler · Reheats Like Fresh',
    description: 'Greek chicken tzatziki bowls, Korean gochujang beef rice, honey-chipotle chicken thighs, and chickpea curry — engineered not to dry out or turn soggy.',
    goal: 'muscle_gym',
    period: 'lunch',
    keywords: ['meal prep bowls that dont get soggy', 'high protein lunch meal prep easy', '4 day work lunch meal prep'],
    bullets: ['Tap 2x inside any Mama Dish recipe to double portions effortlessly', 'Uses juicy thighs, ground beef, and sauces that reheat tender', 'Saves 3+ hours and $60+ every work week'],
    faqs: [{ q: 'How do I double a recipe on Mama Dish for tomorrow’s lunch?', a: 'Open any dish’s Recipe drawer and tap "2x" — every ingredient measurement scales automatically.' }],
  },
  {
    slug: 'work-from-home-10-minute-lunches',
    title: '10-Minute Work-From-Home Lunches — Beat the 2 PM Brain Fog',
    h1: 'Cook a fresh WFH lunch between Zoom calls in 10 minutes flat.',
    eyebrow: '10 Minutes · High Focus · Zero Food Coma',
    description: 'Avocado sourdough & jammy eggs, crispy nori tuna bowls, Turkish eggs, and Mediterranean chickpea salads — fast enough for a 20-minute break.',
    goal: 'balanced',
    period: 'lunch',
    keywords: ['10 minute work from home lunch ideas', 'healthy quick wfh lunch', 'lunches that dont make you sleepy'],
    bullets: ['5 to 12 minutes total prep + cook time', 'Balanced protein & fiber prevent post-lunch drowsiness', 'Uses 1 pan or 1 mixing bowl'],
    faqs: [{ q: 'Why do heavy lunches cause afternoon tiredness?', a: 'Large refined-carb or greasy delivery lunches spike and crash blood glucose. A 10-minute high-protein + fiber plate keeps afternoon focus sharp.' }],
  },
  {
    slug: 'couple-dinner-ideas-at-home-fast',
    title: '20-Minute Date-Night & Couple Dinners at Home (2x Portion Ready)',
    h1: 'Restaurant-worthy dinner for two at home in under 20 minutes.',
    eyebrow: 'Tap 2x Portions · Bistro Vibes on a Home Budget',
    description: 'Garlic prawn chilli linguine, 15-minute Marry Me Chicken pasta, honey-lemon salmon & asparagus, and garlic steak bites — tap 2x to cook for two.',
    goal: 'balanced',
    period: 'dinner',
    keywords: ['easy dinner ideas for two at home', 'quick date night dinner 20 minutes', 'bistro meals for couples cheap'],
    bullets: ['1-tap 2x portion scaler doubles all measurements instantly', 'Feels special enough for Friday night at 1/5th the restaurant bill', 'Step-by-step countdown timers make cooking together stress-free'],
    faqs: [{ q: 'Do Mama Dish recipes scale for 2 people?', a: 'Yes! Every recipe drawer has a 1x / 2x toggle right above the ingredients list.' }],
  },
  {
    slug: 'canned-fish-gourmet-10-minute-meals',
    title: 'Tinned & Canned Fish Recipes — 10-Minute Tuna, Sardine & Salmon Meals',
    h1: 'Turn a $2 tin of tuna or sardines into a 10-minute gourmet plate.',
    eyebrow: 'Tinned Fish Trend · Omega-3 + 28g Protein',
    description: 'Sardine avocado lemon sourdough, viral crispy tuna cucumber nori bowls, Mediterranean tuna chickpea salad, and warm lemon-caper tuna pasta.',
    goal: 'clear_skin',
    period: 'lunch',
    filterTerm: 'sardine',
    keywords: ['tinned fish dinner ideas', 'healthy canned sardine recipes', 'canned tuna bowl tiktok'],
    bullets: ['Shelf-stable protein always ready in your cupboard', 'Packed with Omega-3s for skin glow and brain health', 'Ready in 7–10 minutes'],
    faqs: [{ q: 'How do you make canned sardines or tuna taste fresh and bright?', a: 'Drain the tin oil/water and hit the fish immediately with fresh lemon or lime juice, cracked black pepper, chili flakes, and fresh herbs or cucumber.' }],
  },
  {
    slug: 'high-protein-egg-dinner-ideas',
    title: 'Eggs for Dinner — 12-Minute High-Protein Egg Meal Ideas',
    h1: 'Eggs aren’t just for 8 AM. Make a 25g+ protein egg dinner tonight.',
    eyebrow: '10–14 Minutes · Budget Superstar',
    description: 'Spiced tomato shakshuka, Dodo & peppered eggs, loaded 3-egg fried rice, peanut sesame noodles with 2 crispy eggs, and sweet-potato black-bean egg skillets.',
    goal: 'balanced',
    period: 'dinner',
    filterTerm: 'egg',
    keywords: ['eggs for dinner ideas', 'high protein egg dinner recipes', 'cheap egg meals for dinner'],
    bullets: ['Fastest hot protein in your kitchen (cooks in 3–6 minutes)', 'Pairs effortlessly with rice, toast, plantain, noodles, or tomatoes', 'Costs under $2.50 per serving almost everywhere'],
    faqs: [{ q: 'How do I get 30g protein in an egg dinner?', a: 'Use 3 whole eggs (~18g) paired with Greek yogurt, black beans, sourdough, a scoop of chicken/tuna, or peanut noodles to easily pass 30g+.' }],
  },
  {
    slug: 'ramadan-suhoor-and-iftar-high-protein-meals',
    title: 'Healthy Suhoor & Iftar High-Protein Meals — Sustained Fasting Energy',
    h1: 'Suhoor & Iftar plates built for steady hydration, energy, and zero crash.',
    eyebrow: '100% Halal Ready · Slow Carbs + Lean Protein',
    description: 'Slow-release oats, Greek yogurt, eggs & avocado for Suhoor, and hydrating grilled chicken, fish, rice, and date-friendly balanced plates for Iftar.',
    goal: 'balanced',
    period: 'all',
    keywords: ['healthy suhoor high protein ideas', 'quick balanced iftar recipes', 'halal ramadan meal planner'],
    bullets: ['Slow carbs + protein at Suhoor keep hunger calm for hours', 'Gentle, low-grease Iftar plates avoid post-fast stomach heaviness', '1-tap Halal filter built into Mama Dish'],
    faqs: [{ q: 'What is the best Suhoor meal to stay full all day?', a: 'Combine slow-digesting oats or sourdough with eggs, Greek yogurt, avocado, chia seeds, and potassium-rich banana or berries — and avoid salty fried foods.' }],
  },
  {
    slug: 'free-ai-meal-planner-and-recipe-app',
    title: 'Best Free AI Meal Planner, Fridge Scanner & Food Video App — Mama Dish',
    h1: 'Meet Mama Dish: Food TikTok meets an AI Chef in your pocket.',
    eyebrow: 'Free Web & Mobile App · 34 Countries · Synced Everywhere',
    description: 'Decide breakfast, lunch, or dinner in 10 seconds. Swipe vertical cooking videos tuned to your goal & budget, scan your fridge with AI, ask Mama for swaps, and track your streak.',
    goal: 'balanced',
    period: 'all',
    keywords: ['free AI meal planner app', 'best recipe app with videos', 'tiktok style recipe app', 'AI kitchen assistant app'],
    bullets: ['100% free food video feed, 1-screen recipes, Pick Dice, and streak calendar', 'AI Camera Scanner for both cooked plates and raw fridge ingredients', 'Works instantly in your browser, as a Home Screen PWA, or on Android'],
    faqs: [
      { q: 'Is Mama Dish free to use?', a: 'Yes! Swiping the goal-tuned food video feed, cooking from 1-screen recipes, rolling the Pick Dice, saving plates, and using daily free AI scans & Mama chats are free.' },
      { q: 'Does my account sync between the Mama Dish website and mobile app?', a: 'Yes — sign in once and your saved plates, preferences, budget, and cooked meal streak sync across web and mobile.' },
    ],
  },
];

export const DISCOVER_IDEA_PAGES: DiscoverIdeaPage[] = [
  ...VIRAL_LONG_TAIL_IDEAS,
  ...GOAL_TIME_MATRIX,
];

export function getDiscoverIdeaBySlug(slug: string): DiscoverIdeaPage | null {
  return DISCOVER_IDEA_PAGES.find((p) => p.slug === slug) || null;
}

export function getMealsForDiscoverIdea(
  idea: DiscoverIdeaPage,
  visitorCountry: string,
  photoPool?: string[]
): MealItem[] {
  const effectiveCountry = idea.countryHint || visitorCountry;
  const base = getMealsForGoal(idea.goal, idea.period, effectiveCountry, photoPool);
  if (!idea.filterTerm) return base.slice(0, 9);

  const term = idea.filterTerm.toLowerCase();
  const all = getAllCatalogMeals(photoPool).map((e) => e.meal);
  const exactHits = all.filter((m) =>
    `${m.title} ${m.tag} ${m.steps.join(' ')} ${m.ingredients.map((i) => i[0]).join(' ')}`
      .toLowerCase()
      .includes(term)
  );
  const merged: MealItem[] = [];
  const seen = new Set<string>();
  for (const m of [...exactHits, ...base]) {
    const k = m.title.toLowerCase();
    if (seen.has(k)) continue;
    seen.add(k);
    merged.push(m);
  }
  return merged.slice(0, 9);
}
