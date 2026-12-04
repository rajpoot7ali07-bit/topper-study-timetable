import { uid } from './id.js'
import { formatClock } from './time.js'
import { getPhoto, isPhotoData } from './photoStore.js'

/**
 * Diet + Eating: a practical Pakistani food table, a daily meal plan and log, an
 * estimated lean-bulk target and a body-progress log.
 *
 * Every value here is an estimate from ordinary food-composition averages, not a
 * measurement of the food in front of you, and never medical advice.
 */

export const FOOD_GROUPS = [
  { id: 'protein', label: 'Protein', icon: '🍗' },
  { id: 'dairy', label: 'Dairy', icon: '🥛' },
  { id: 'carbs', label: 'Energy', icon: '🍚' },
  { id: 'fruitveg', label: 'Fruit & veg', icon: '🥬' },
  { id: 'fats', label: 'Healthy fats', icon: '🥜' },
  { id: 'drinks', label: 'Drinks', icon: '🥤' },
]

export const GROUP_LABEL = FOOD_GROUPS.reduce((map, group) => {
  map[group.id] = group.label
  return map
}, {})

/** Per 100 g (or 100 ml for drinks). Serving is only a convenient default. */
const food = (id, name, group, unit, serving, kcal, protein, carbs, fat) => ({
  id,
  name,
  group,
  unit,
  servingLabel: serving[0],
  servingGrams: serving[1],
  kcal,
  protein,
  carbs,
  fat,
})

const KNOWN_FOODS = [
  // protein
  food('egg', 'Eggs', 'protein', 'g', ['1 egg (50 g)', 50], 155, 13, 1.1, 11),
  food('chicken-breast', 'Chicken breast, cooked', 'protein', 'g', ['100 g', 100], 165, 31, 0, 3.6),
  food('chicken-curry', 'Chicken curry, homemade', 'protein', 'g', ['1 bowl (200 g)', 200], 180, 15, 4, 12),
  food('fish-rohu', 'Fish (rohu), cooked', 'protein', 'g', ['1 piece (100 g)', 100], 97, 17, 0, 2.5),
  food('beef-lean', 'Lean beef, cooked', 'protein', 'g', ['100 g', 100], 250, 26, 0, 15),
  food('daal', 'Daal, cooked', 'protein', 'g', ['1 bowl (200 g)', 200], 116, 9, 20, 0.4),
  food('chana', 'Chana (boiled)', 'protein', 'g', ['1 bowl (150 g)', 150], 164, 8.9, 27, 2.6),
  food('chana-chaat', 'Chana chaat, homemade', 'protein', 'g', ['1 bowl (150 g)', 150], 145, 7, 21, 4),
  food('rajma', 'Rajma, cooked', 'protein', 'g', ['1 bowl (150 g)', 150], 127, 8.7, 22.8, 0.5),
  food('lobia', 'Beans / lobia, cooked', 'protein', 'g', ['1 bowl (150 g)', 150], 116, 7.6, 20, 0.5),
  food('paneer', 'Paneer, where available', 'protein', 'g', ['50 g', 50], 296, 20, 3.4, 22),
  // dairy
  food('milk', 'Milk, full fat', 'dairy', 'ml', ['1 glass (250 ml)', 250], 61, 3.2, 4.8, 3.3),
  food('dahi', 'Yogurt / dahi', 'dairy', 'g', ['1 bowl (150 g)', 150], 60, 3.5, 4.7, 3.3),
  food('lassi', 'Lassi, unsweetened', 'dairy', 'ml', ['1 glass (250 ml)', 250], 50, 3, 4, 2),
  food('banana-smoothie', 'Banana and milk smoothie', 'dairy', 'ml', ['1 glass (300 ml)', 300], 74, 2.8, 12, 1.6),
  // energy
  food('roti', 'Roti / chapati', 'carbs', 'g', ['1 roti (40 g)', 40], 297, 11, 46, 7.5),
  food('rice', 'Rice, cooked', 'carbs', 'g', ['1 plate (200 g)', 200], 130, 2.7, 28, 0.3),
  food('oats', 'Oats', 'carbs', 'g', ['4 tbsp (40 g)', 40], 389, 17, 66, 7),
  food('potato', 'Potatoes, boiled', 'carbs', 'g', ['1 medium (150 g)', 150], 87, 2, 20, 0.1),
  food('sweet-potato', 'Sweet potatoes', 'carbs', 'g', ['1 medium (150 g)', 150], 86, 1.6, 20, 0.1),
  // fats
  food('peanut-butter', 'Peanut butter', 'fats', 'g', ['1 tbsp (15 g)', 15], 588, 25, 20, 50),
  food('peanuts', 'Peanuts', 'fats', 'g', ['small handful (25 g)', 25], 567, 26, 16, 49),
  food('almonds', 'Almonds and other nuts', 'fats', 'g', ['small handful (20 g)', 20], 579, 21, 22, 50),
  food('olive-oil', 'Olive oil', 'fats', 'ml', ['1 tbsp (10 ml)', 10], 884, 0, 0, 100),
  food('cooking-oil', 'Cooking oil / ghee, moderate', 'fats', 'ml', ['1 tsp (5 ml)', 5], 900, 0, 0, 100),
  // fruit & veg
  food('apple', 'Apples', 'fruitveg', 'g', ['1 medium (150 g)', 150], 52, 0.3, 14, 0.2),
  food('banana', 'Bananas', 'fruitveg', 'g', ['1 medium (118 g)', 118], 89, 1.1, 23, 0.3),
  food('orange', 'Oranges', 'fruitveg', 'g', ['1 medium (150 g)', 150], 47, 0.9, 12, 0.1),
  food('guava', 'Guava (seasonal)', 'fruitveg', 'g', ['1 medium (150 g)', 150], 68, 2.6, 14, 1),
  food('mango', 'Mango (seasonal)', 'fruitveg', 'g', ['1 medium (150 g)', 150], 60, 0.8, 15, 0.4),
  food('dates', 'Dates', 'fruitveg', 'g', ['2 dates (16 g)', 16], 282, 2.5, 75, 0.4),
  food('spinach', 'Spinach, cooked', 'fruitveg', 'g', ['1 bowl (100 g)', 100], 23, 2.9, 3.6, 0.4),
  food('carrot', 'Carrots', 'fruitveg', 'g', ['1 medium (100 g)', 100], 41, 0.9, 10, 0.2),
  food('cucumber', 'Cucumber', 'fruitveg', 'g', ['1 bowl (100 g)', 100], 15, 0.7, 3.6, 0.1),
  food('tomato', 'Tomatoes', 'fruitveg', 'g', ['1 medium (100 g)', 100], 18, 0.9, 3.9, 0.2),
  food('mixed-veg', 'Mixed seasonal vegetables', 'fruitveg', 'g', ['1 bowl (150 g)', 150], 70, 3, 8, 3),
  food('veg-curry', 'Mixed vegetable curry', 'fruitveg', 'g', ['1 bowl (150 g)', 150], 90, 2.5, 8, 5.5),
  // whole grains, nuts and drinks added in the visual upgrade
  food('bread', 'Whole-grain bread', 'carbs', 'g', ['2 slices (60 g)', 60], 247, 13, 41, 3.4),
  food('pasta', 'Pasta, cooked', 'carbs', 'g', ['1 bowl (200 g)', 200], 158, 5.8, 31, 0.9),
  food('walnuts', 'Walnuts', 'fats', 'g', ['small handful (20 g)', 20], 654, 15, 14, 65),
  food('raisins', 'Raisins', 'fruitveg', 'g', ['1 tbsp (15 g)', 15], 299, 3.1, 79, 0.5),
  food('mixed-nuts', 'Mixed nuts', 'fats', 'g', ['small handful (25 g)', 25], 607, 20, 20, 54),
  food('water', 'Water', 'drinks', 'ml', ['1 glass (250 ml)', 250], 0, 0, 0, 0),
  food('coffee-black', 'Black coffee', 'drinks', 'ml', ['1 cup (240 ml)', 240], 2, 0.3, 0, 0),
  food('coffee-milk', 'Coffee with milk', 'drinks', 'ml', ['1 cup (240 ml)', 240], 25, 1.2, 2.4, 1.2),
  food('coffee-instant', 'Instant coffee', 'drinks', 'ml', ['1 cup (240 ml)', 240], 2, 0.1, 0.3, 0),
  food('coffee-homemade', 'Homemade coffee', 'drinks', 'ml', ['1 cup (240 ml)', 240], 18, 0.9, 2, 0.9),
  food('coffee-decaf', 'Decaf coffee', 'drinks', 'ml', ['1 cup (240 ml)', 240], 2, 0.3, 0, 0),
  // everyday South Asian favourites: tea, snacks, fast food and the pulse split
  food('tea', 'Tea (Chai)', 'drinks', 'ml', ['1 cup (150 ml)', 150], 43, 1.2, 5.8, 1.6),
  food('onion', 'Onion', 'fruitveg', 'g', ['1 small (70 g)', 70], 40, 1.1, 9.3, 0.1),
  food('beet', 'Beet', 'fruitveg', 'g', ['1 medium (100 g)', 100], 43, 1.6, 9.6, 0.2),
  food('daal-general', 'Daal (General Lentils)', 'protein', 'g', ['1 bowl (200 g)', 200], 116, 9, 20, 0.4),
  food('white-chana', 'White Chana', 'protein', 'g', ['1 bowl (150 g)', 150], 164, 8.9, 27, 2.6),
  food('black-chana', 'Black Chana', 'protein', 'g', ['1 bowl (150 g)', 150], 164, 8.9, 27, 2.6),
  food('chicken', 'Chicken', 'protein', 'g', ['1 piece (100 g)', 100], 190, 27, 0, 8),
  food('biryani', 'Biryani', 'carbs', 'g', ['1 plate (250 g)', 250], 190, 7.5, 24, 7),
  food('momos', 'Momos', 'carbs', 'g', ['6 pieces (180 g)', 180], 220, 9, 30, 6),
  food('pistachios', 'Pistachios (Pista)', 'fats', 'g', ['small handful (20 g)', 20], 562, 20, 28, 45),
  food('figs', 'Figs (Anjeer)', 'fruitveg', 'g', ['2 dried figs (40 g)', 40], 249, 3.3, 64, 0.9),
  food('chips', 'Chips', 'carbs', 'g', ['small packet (50 g)', 50], 536, 6.5, 53, 34),
  food('samosas', 'Samosas', 'carbs', 'g', ['1 samosa (60 g)', 60], 262, 5, 30, 13),
  food('zinger-burger', 'Zinger burger', 'carbs', 'g', ['1 burger (250 g)', 250], 232, 10.4, 18, 12),
  food('zinger-shawarma', 'Zinger shawarma', 'carbs', 'g', ['1 wrap (220 g)', 220], 195, 10, 18, 9),
  food('pizza', 'Pizza', 'carbs', 'g', ['2 slices (200 g)', 200], 266, 11, 30, 12),
]

/**
 * The user's own food library, in their 8 sections. Only these foods are
 * offered anywhere in Diet; nothing else is suggested or planned. Ids are the
 * long-standing ones, so existing logs and photos keep pointing at the same
 * food. Display names are the user's.
 */
export const FOOD_SECTIONS = [
  { id: 'drinks-dairy', label: 'Drinks & Dairy', icon: '🥛', foods: [
    ['coffee', 'Coffee'], ['milk', 'Milk'], ['tea', 'Tea (Chai)'], ['water', 'Water'],
  ] },
  { id: 'veg-salad', label: 'Vegetables & Salad', icon: '🥗', foods: [
    ['carrot', 'Carrot'], ['cucumber', 'Cucumber'], ['lobia', 'Beans'], ['onion', 'Onion'],
    ['beet', 'Beet'], ['tomato', 'Tomato'], ['mixed-veg', 'Vegetables (Mixed Vegetables)'],
    ['spinach', 'Saag (Spinach / Leafy Greens)'],
  ] },
  { id: 'pulses', label: 'Pulses & Legumes', icon: '🫘', foods: [
    ['daal', 'Daal'], ['daal-general', 'Daal (General Lentils)'], ['white-chana', 'White Chana'],
    ['black-chana', 'Black Chana'],
  ] },
  { id: 'mains', label: 'Main Meals & Protein', icon: '🍗', foods: [
    ['biryani', 'Biryani'], ['roti', 'Roti / Chapati'], ['chicken', 'Chicken'], ['fish-rohu', 'Fish'],
    ['egg', 'Eggs'], ['momos', 'Momos'],
  ] },
  { id: 'nuts', label: 'Nuts & Dry Fruits', icon: '🌰', foods: [
    ['almonds', 'Almonds (Badam)'], ['walnuts', 'Walnuts (Akhrot)'], ['pistachios', 'Pistachios (Pista)'],
    ['figs', 'Figs (Anjeer)'], ['dates', 'Dates (Khajoor)'], ['peanuts', 'Peanut'],
  ] },
  { id: 'fruits', label: 'Fruits', icon: '🍎', foods: [['banana', 'Banana'], ['apple', 'Apple']] },
  { id: 'snacks', label: 'Snacks', icon: '🥟', foods: [['chips', 'Chips'], ['samosas', 'Samosas']] },
  { id: 'fastfood', label: 'Fast Food', icon: '🍔', foods: [
    ['zinger-burger', 'Zinger burger'], ['zinger-shawarma', 'Zinger shawarma'], ['pizza', 'Pizza'],
  ] },
]

const SECTION_OF = {}
const CURATED_NAME = {}
FOOD_SECTIONS.forEach((section, order) =>
  section.foods.forEach(([id, name]) => {
    SECTION_OF[id] = { id: section.id, order }
    CURATED_NAME[id] = name
  })
)
export const CURATED_FOOD_IDS = Object.keys(CURATED_NAME)

// Plain coffee with milk, as most people make it at home.
const COFFEE_FOOD = food('coffee', 'Coffee', 'drinks', 'ml', ['1 cup (240 ml)', 240], 25, 1.2, 2.4, 1.2)

export const BASE_FOODS = CURATED_FOOD_IDS.map((id) => {
  const known = id === 'coffee' ? COFFEE_FOOD : KNOWN_FOODS.find((entry) => entry.id === id)
  return { ...known, name: CURATED_NAME[id] }
})

/** The section a food belongs to; foods the user added go to their own group. */
export function foodSection(entry) {
  return SECTION_OF[entry?.id] || { id: 'mine', order: FOOD_SECTIONS.length }
}

/** Active foods grouped in the user's section order, plus their own additions. */
export function foodsBySection(diet) {
  const foods = activeFoods(diet)
  const groups = FOOD_SECTIONS.map((section) => ({
    id: section.id,
    label: section.label,
    icon: section.icon,
    foods: section.foods.map(([id]) => foods.find((entry) => entry.id === id)).filter(Boolean),
  }))
  const mine = foods.filter((entry) => !SECTION_OF[entry.id])
  if (mine.length) groups.push({ id: 'mine', label: 'My own foods', icon: '✍', foods: mine })
  return groups.filter((group) => group.foods.length)
}

/** Foods shown in the library and pickers: retired foods stay only for old logs. */
export function activeFoods(diet) {
  return (diet?.foods || []).filter((entry) => !entry.archived)
}

/**
 * Presentation and shopping metadata for the visual library. Nutrition still
 * lives on the food entry itself; this map only adds recognition help and the
 * friendly grocery unit. `image` points at a local photo; when it is missing
 * the card shows the emoji on a clean tile instead of a wrong picture.
 */
export const FOOD_META = {
  egg: { emoji: '🥚', category: 'protein', image: '/foods/egg.jpg', tags: ['affordable', 'quick', 'vegetarian'], grocery: { kind: 'pieces', per: 50, unit: 'eggs' }, description: 'The cheapest complete protein in most kitchens — boiled, fried or as an omelette.', eating: 'Boil and eat with roti, or whisk into an omelette with tomato and onion.', combos: ['Eggs + roti', 'Eggs + potatoes', 'Omelette + bread'] },
  'chicken-breast': { emoji: '🍗', category: 'protein', image: '/foods/chicken.jpg', tags: ['protein-rich'], grocery: { kind: 'weight' }, description: 'Lean, high-protein chicken — grill, pan-fry or add to rice.', eating: 'Grill or pan-fry with a little oil, salt and lemon.', combos: ['Chicken + rice + vegetables', 'Chicken + roti'] },
  'chicken-curry': { emoji: '🍛', category: 'protein', image: '/foods/chicken.jpg', tags: ['protein-rich'], grocery: { kind: 'weight' }, description: 'Homemade chicken curry with yogurt or tomato gravy.', eating: 'With rice or roti and a side of vegetables.', combos: ['Chicken curry + rice', 'Chicken curry + roti'] },
  'fish-rohu': { emoji: '🐟', category: 'protein', image: '/foods/fish.jpg', tags: ['protein-rich'], grocery: { kind: 'weight' }, description: 'Rohu or similar river fish, cooked — light protein with healthy fats.', eating: 'Pan-fry or make a simple curry; eat with rice.', combos: ['Fish + rice', 'Fish + vegetables'] },
  'beef-lean': { emoji: '🥩', category: 'protein', image: '/foods/beef.jpg', tags: ['protein-rich'], grocery: { kind: 'weight' }, description: 'Lean beef, cooked — iron-rich protein for occasional meals.', eating: 'In a thin curry or grilled, with roti and salad.', combos: ['Beef + roti', 'Beef + rice'] },
  daal: { emoji: '🍲', category: 'protein', image: '/foods/daal.jpg', tags: ['affordable', 'vegetarian', 'protein-rich'], grocery: { kind: 'weight' }, description: 'Everyday lentils — cheap protein, fibre and slow carbs.', eating: 'A bowl with roti or rice, and yogurt on the side.', combos: ['Daal + roti + yogurt', 'Daal + rice'] },
  chana: { emoji: '🫘', category: 'protein', image: '/foods/chana.jpg', tags: ['affordable', 'vegetarian', 'protein-rich'], grocery: { kind: 'weight' }, description: 'Boiled chickpeas — filling, cheap and versatile.', eating: 'As chaat with onion and lemon, or with roti.', combos: ['Chana + roti', 'Chana chaat'] },
  'chana-chaat': { emoji: '🥗', category: 'protein', image: '/foods/chana.jpg', tags: ['affordable', 'vegetarian', 'quick'], grocery: { kind: 'weight' }, description: 'Chickpeas tossed with onion, tomato, lemon and spices.', eating: 'As an evening snack or a light lunch.', combos: ['Chana chaat + yogurt'] },
  rajma: { emoji: '🫘', category: 'protein', image: '/foods/rajma.jpg', tags: ['affordable', 'vegetarian', 'protein-rich'], grocery: { kind: 'weight' }, description: 'Red kidney beans — hearty protein and fibre.', eating: 'With rice or roti and a spoon of yogurt.', combos: ['Rajma + rice'] },
  lobia: { emoji: '🫘', category: 'protein', tags: ['affordable', 'vegetarian', 'protein-rich'], grocery: { kind: 'weight' }, description: 'Black-eyed beans, cooked — cheap everyday protein.', eating: 'In a simple curry with roti.', combos: ['Lobia + roti'] },
  paneer: { emoji: '🧀', category: 'protein', tags: ['vegetarian', 'protein-rich'], grocery: { kind: 'weight' }, description: 'Fresh cheese cubes — vegetarian protein and fat.', eating: 'Pan-fry with vegetables or add to curry.', combos: ['Paneer + roti', 'Paneer + vegetables'] },
  milk: { emoji: '🥛', category: 'dairy', image: '/foods/milk.jpg', tags: ['affordable'], grocery: { kind: 'liquid', unit: 'L' }, description: 'Full-fat milk — protein, calcium and easy calories.', eating: 'A glass on its own, with oats, or in coffee.', combos: ['Milk + banana', 'Oats + milk'] },
  dahi: { emoji: '🥣', category: 'dairy', image: '/foods/yogurt.jpg', tags: ['affordable', 'vegetarian'], grocery: { kind: 'weight' }, description: 'Homemade yogurt — protein, probiotics and a cooling side.', eating: 'A bowl with fruit, or alongside daal and roti.', combos: ['Yogurt + banana', 'Daal + roti + yogurt'] },
  lassi: { emoji: '🥤', category: 'drinks', tags: ['affordable', 'vegetarian'], grocery: { kind: 'liquid', unit: 'L' }, description: 'Blended yogurt drink — cooling and easy to digest.', eating: 'Chilled with lunch, unsweetened if possible.', combos: ['Lassi + roti'] },
  'banana-smoothie': { emoji: '🥤', category: 'drinks', tags: ['quick', 'vegetarian'], grocery: { kind: 'liquid', unit: 'L' }, description: 'Banana blended with milk — a quick homemade gainer.', eating: 'After a workout or as a breakfast on busy days.', combos: ['Banana + milk smoothie'] },
  roti: { emoji: '🫓', category: 'carbs', image: '/foods/roti.jpg', tags: ['affordable', 'vegetarian'], grocery: { kind: 'pieces', per: 40, unit: 'rotis' }, description: 'Whole-wheat chapati — the everyday Pakistani staple.', eating: 'With daal, curry, eggs or yogurt.', combos: ['Roti + daal', 'Roti + eggs'] },
  rice: { emoji: '🍚', category: 'carbs', image: '/foods/rice.jpg', tags: ['affordable', 'vegetarian'], grocery: { kind: 'weight' }, description: 'Steamed rice — quick energy around training.', eating: 'With chicken, daal or beans and vegetables.', combos: ['Rice + chicken', 'Rice + rajma'] },
  oats: { emoji: '🥣', category: 'carbs', image: '/foods/oats.jpg', tags: ['affordable', 'quick', 'vegetarian'], grocery: { kind: 'weight' }, description: 'Rolled oats — filling breakfast with slow carbs.', eating: 'Cook with milk, then add banana and a few nuts.', combos: ['Oats + milk + banana'] },
  potato: { emoji: '🥔', category: 'carbs', tags: ['affordable', 'vegetarian'], grocery: { kind: 'pieces', per: 150, unit: 'potatoes' }, description: 'Boiled or lightly fried potatoes — cheap energy.', eating: 'With eggs, or in a simple vegetable curry.', combos: ['Eggs + potatoes'] },
  'sweet-potato': { emoji: '🍠', category: 'carbs', tags: ['affordable', 'vegetarian'], grocery: { kind: 'pieces', per: 150, unit: 'sweet potatoes' }, description: 'Sweet potato — fibre and slow carbs.', eating: 'Boiled or roasted as a snack or side.', combos: ['Sweet potato + yogurt'] },
  bread: { emoji: '🍞', category: 'carbs', image: '/foods/bread.jpg', tags: ['quick', 'vegetarian'], grocery: { kind: 'pieces', per: 30, unit: 'slices' }, description: 'Whole-grain bread — a quick base for eggs or peanut butter.', eating: 'Toast with eggs, or peanut butter and banana.', combos: ['Bread + eggs', 'Bread + peanut butter'] },
  pasta: { emoji: '🍝', category: 'carbs', tags: ['quick', 'vegetarian'], grocery: { kind: 'weight' }, description: 'Pasta — an easy change from rice now and then.', eating: 'With chicken, tomato and vegetables.', combos: ['Pasta + chicken'] },
  'peanut-butter': { emoji: '🥜', category: 'nuts', tags: ['quick', 'vegetarian'], grocery: { kind: 'weight' }, description: 'Peanut butter — calorie-dense and easy to add.', eating: 'On bread or blended into a smoothie.', combos: ['Peanut butter + banana', 'Peanut butter + bread'] },
  peanuts: { emoji: '🥜', category: 'nuts', tags: ['affordable', 'quick', 'vegetarian'], grocery: { kind: 'weight' }, description: 'Roasted peanuts — cheap protein, fat and crunch.', eating: 'A small handful as a snack, not a whole packet.', combos: ['Peanuts + banana'] },
  almonds: { emoji: '🌰', category: 'nuts', tags: ['vegetarian'], grocery: { kind: 'weight' }, description: 'Almonds — healthy fats and a little protein.', eating: 'A small handful with fruit or yogurt.', combos: ['Almonds + yogurt'] },
  walnuts: { emoji: '🌰', category: 'nuts', tags: ['vegetarian'], grocery: { kind: 'weight' }, description: 'Walnuts — omega-3 rich nuts.', eating: 'A few with oats or as a snack.', combos: ['Walnuts + oats'] },
  raisins: { emoji: '🍇', category: 'fruit', tags: ['affordable', 'quick', 'vegetarian'], grocery: { kind: 'weight' }, description: 'Raisins — sweet, quick energy.', eating: 'A spoon with nuts or in oats.', combos: ['Raisins + almonds'] },
  'mixed-nuts': { emoji: '🥜', category: 'nuts', tags: ['quick', 'vegetarian'], grocery: { kind: 'weight' }, description: 'A mix of nuts — easy calorie top-up.', eating: 'A small handful, portioned out.', combos: ['Mixed nuts + fruit'] },
  'olive-oil': { emoji: '🫒', category: 'fats', tags: ['vegetarian'], grocery: { kind: 'liquid', unit: 'L' }, description: 'Olive oil for light cooking and salads.', eating: 'A teaspoon or two; it is calorie-dense.', combos: ['Olive oil + salad'] },
  'cooking-oil': { emoji: '🫙', category: 'fats', tags: ['affordable', 'vegetarian'], grocery: { kind: 'liquid', unit: 'L' }, description: 'Everyday cooking oil or ghee — keep it moderate.', eating: 'Use measured spoons rather than free pouring.', combos: [] },
  apple: { emoji: '🍎', category: 'fruit', image: '/foods/apple.jpg', tags: ['affordable', 'quick', 'vegetarian'], grocery: { kind: 'pieces', per: 150, unit: 'apples' }, description: 'Apple — fibre and a sweet crunch.', eating: 'Whole, or sliced with peanut butter.', combos: ['Apple + peanut butter'] },
  banana: { emoji: '🍌', category: 'fruit', image: '/foods/banana.jpg', tags: ['affordable', 'quick', 'vegetarian'], grocery: { kind: 'pieces', per: 118, unit: 'bananas' }, description: 'Banana — cheap, portable energy and potassium.', eating: 'With milk, oats, or before a workout.', combos: ['Banana + milk', 'Oats + banana'] },
  orange: { emoji: '🍊', category: 'fruit', image: '/foods/orange.jpg', tags: ['affordable', 'quick', 'vegetarian'], grocery: { kind: 'pieces', per: 150, unit: 'oranges' }, description: 'Orange — vitamin C and freshness.', eating: 'Whole fruit rather than juice.', combos: ['Orange + almonds'] },
  guava: { emoji: '🍐', category: 'fruit', tags: ['affordable', 'quick', 'vegetarian'], grocery: { kind: 'pieces', per: 150, unit: 'guavas' }, description: 'Guava — seasonal, high in fibre and vitamin C.', eating: 'Washed, whole, with a pinch of salt.', combos: ['Guava + yogurt'] },
  mango: { emoji: '🥭', category: 'fruit', tags: ['vegetarian'], grocery: { kind: 'pieces', per: 150, unit: 'mangoes' }, description: 'Mango — seasonal sweet fruit.', eating: 'Sliced, in season, in normal portions.', combos: ['Mango + yogurt'] },
  dates: { emoji: '🌴', category: 'fruit', image: '/foods/dates.jpg', tags: ['affordable', 'quick', 'vegetarian'], grocery: { kind: 'weight' }, description: 'Dates — quick natural energy for study or training.', eating: 'Two or three with milk or nuts.', combos: ['Dates + milk', 'Dates + nuts'] },
  spinach: { emoji: '🥬', category: 'vegetables', tags: ['affordable', 'vegetarian'], grocery: { kind: 'weight' }, description: 'Spinach — iron and vitamins, cheap in season.', eating: 'Cooked with daal or lightly sautéed.', combos: ['Spinach + daal'] },
  carrot: { emoji: '🥕', category: 'vegetables', tags: ['affordable', 'quick', 'vegetarian'], grocery: { kind: 'pieces', per: 100, unit: 'carrots' }, description: 'Carrot — crunchy, cheap and versatile.', eating: 'Raw as a snack, or in salad and curry.', combos: ['Carrot + cucumber salad'] },
  cucumber: { emoji: '🥒', category: 'vegetables', tags: ['affordable', 'quick', 'vegetarian'], grocery: { kind: 'pieces', per: 100, unit: 'cucumbers' }, description: 'Cucumber — hydrating salad vegetable.', eating: 'Sliced with lemon, salt and tomato.', combos: ['Cucumber + tomato salad'] },
  tomato: { emoji: '🍅', category: 'vegetables', tags: ['affordable', 'vegetarian'], grocery: { kind: 'pieces', per: 100, unit: 'tomatoes' }, description: 'Tomato — base for curries, salads and omelettes.', eating: 'In salad, or cooked into a simple gravy.', combos: ['Tomato + egg'] },
  'mixed-veg': { emoji: '🥕', category: 'vegetables', image: '/foods/mixedveg.jpg', tags: ['affordable', 'vegetarian'], grocery: { kind: 'weight' }, description: 'Seasonal mixed vegetables — fibre and colour.', eating: 'A bowl with lunch or dinner.', combos: ['Vegetables + chicken + rice'] },
  'veg-curry': { emoji: '🍲', category: 'vegetables', tags: ['affordable', 'vegetarian'], grocery: { kind: 'weight' }, description: 'Home-style mixed vegetable curry.', eating: 'With roti or rice.', combos: ['Vegetable curry + roti'] },
  water: { emoji: '💧', category: 'drinks', tags: ['affordable', 'quick'], grocery: { kind: 'liquid', unit: 'L' }, description: 'Water — the default drink; keep a bottle at your desk.', eating: 'Steadily through the day, not all at once.', combos: [] },
  coffee: { emoji: '☕', category: 'drinks', tags: ['quick'], coffee: true, grocery: { kind: 'liquid', unit: 'L' }, description: 'Coffee with milk — the everyday cup.', eating: 'Before a study block; avoid it late in the day.', combos: ['Coffee + study block'] },
  'coffee-black': { emoji: '☕', category: 'drinks', image: '/foods/coffee.jpg', tags: ['quick'], coffee: true, grocery: { kind: 'liquid', unit: 'L' }, description: 'Black coffee — no milk, no sugar.', eating: 'Before a study block; avoid it late in the day.', combos: ['Coffee + study block'] },
  'coffee-milk': { emoji: '☕', category: 'drinks', tags: ['quick'], coffee: true, grocery: { kind: 'liquid', unit: 'L' }, description: 'Coffee with milk — a little protein and calories.', eating: 'Mid-morning, or with breakfast.', combos: ['Coffee + banana'] },
  'coffee-instant': { emoji: '☕', category: 'drinks', tags: ['affordable', 'quick'], coffee: true, grocery: { kind: 'weight' }, description: 'Instant coffee — quick and cheap.', eating: 'One cup; check how strong you mix it.', combos: [] },
  'coffee-homemade': { emoji: '☕', category: 'drinks', tags: ['quick'], coffee: true, grocery: { kind: 'weight' }, description: 'Homemade brewed coffee with your own milk and sugar.', eating: 'Adjust milk and sugar; keep sugar small.', combos: [] },
  'coffee-decaf': { emoji: '☕', category: 'drinks', tags: ['quick'], coffee: true, grocery: { kind: 'weight' }, description: 'Decaf coffee — the evening option with almost no caffeine.', eating: 'After dinner if you want the ritual without the caffeine.', combos: [] },
  tea: { emoji: '🫖', category: 'drinks', image: '/foods/tea.jpg', tags: ['affordable', 'quick'], grocery: { kind: 'liquid', unit: 'L' }, description: 'Chai with milk — the everyday Pakistani cup, usually with a little sugar.', eating: 'One or two cups a day; keep the sugar small and avoid it late in the evening.', combos: ['Chai + roti', 'Chai + biscuit'] },
  onion: { emoji: '🧅', category: 'vegetables', image: '/foods/onion.jpg', tags: ['affordable', 'quick', 'vegetarian'], grocery: { kind: 'pieces', per: 70, unit: 'onions' }, description: 'Onion — the base of almost every curry and salad.', eating: 'Sliced raw in salad, or fried first when cooking.', combos: ['Onion + tomato salad', 'Onion + daal'] },
  beet: { emoji: '🥗', category: 'vegetables', image: '/foods/beet.jpg', tags: ['affordable', 'vegetarian'], grocery: { kind: 'weight' }, description: 'Beetroot — sweet, earthy and full of colour.', eating: 'Boiled and sliced in salad, or lightly cooked with yogurt.', combos: ['Beet + yogurt'] },
  'daal-general': { emoji: '🍲', category: 'protein', image: '/foods/daal-general.jpg', tags: ['affordable', 'vegetarian', 'protein-rich'], grocery: { kind: 'weight' }, description: 'Plain everyday lentils cooked soft — the simplest daal to build on.', eating: 'A bowl with roti or rice, topped with a little tarka if you like.', combos: ['Daal + roti', 'Daal + rice'] },
  'white-chana': { emoji: '🫘', category: 'protein', image: '/foods/white-chana.jpg', tags: ['affordable', 'vegetarian', 'protein-rich'], grocery: { kind: 'weight' }, description: 'White chickpeas, boiled or in curry — filling and cheap.', eating: 'Boiled with lemon and onion, or as chana curry with roti.', combos: ['White chana + roti', 'White chana chaat'] },
  'black-chana': { emoji: '🫘', category: 'protein', image: '/foods/black-chana.jpg', tags: ['affordable', 'vegetarian', 'protein-rich'], grocery: { kind: 'weight' }, description: 'Kala chana — smaller, darker chickpeas with a nuttier bite.', eating: 'Boiled as a snack with onion and lemon, or in a dry curry.', combos: ['Black chana + roti', 'Black chana chaat'] },
  chicken: { emoji: '🍗', category: 'protein', image: '/foods/chicken.jpg', tags: ['protein-rich'], grocery: { kind: 'weight' }, description: 'Cooked chicken pieces — the everyday protein for rice, roti or salad.', eating: 'Grilled, roasted or in curry; keep the oily gravy moderate.', combos: ['Chicken + rice', 'Chicken + roti + salad'] },
  biryani: { emoji: '🍛', category: 'carbs', image: '/foods/biryani.jpg', tags: ['protein-rich'], grocery: { kind: 'weight' }, description: 'Layered rice with spiced chicken or vegetables — a full meal in one plate.', eating: 'One plate with a side of yogurt or salad; it carries a lot of oil.', combos: ['Biryani + yogurt', 'Biryani + salad'] },
  momos: { emoji: '🥟', category: 'carbs', image: '/foods/momos.jpg', tags: ['quick'], grocery: { kind: 'weight' }, description: 'Steamed dumplings with a vegetable or chicken filling.', eating: 'Steamed with a little chutney; fried momos add a lot of oil.', combos: ['Momos + chutney'] },
  pistachios: { emoji: '🥜', category: 'nuts', image: '/foods/pistachios.jpg', tags: ['quick', 'vegetarian'], grocery: { kind: 'weight' }, description: 'Pistachios — small handfuls of protein, fibre and healthy fat.', eating: 'Shell them yourself so a handful stays a handful.', combos: ['Pistachios + dates'] },
  figs: { emoji: '🫒', category: 'fruit', image: '/foods/figs.jpg', tags: ['quick', 'vegetarian'], grocery: { kind: 'weight' }, description: 'Dried figs (anjeer) — sweet, chewy and full of fibre.', eating: 'Two with milk or nuts; they are calorie-dense.', combos: ['Figs + milk', 'Figs + almonds'] },
  chips: { emoji: '🍟', category: 'carbs', image: '/foods/chips.jpg', tags: ['quick'], grocery: { kind: 'weight' }, description: 'Packet chips — a salty snack, mostly oil and starch.', eating: 'A small packet now and then, not a daily habit.', combos: ['Chips + burger'] },
  samosas: { emoji: '🥟', category: 'carbs', image: '/foods/samosas.jpg', tags: ['affordable'], grocery: { kind: 'pieces', per: 60, unit: 'samosas' }, description: 'Fried pastry with potato or pea filling — a tea-time favourite.', eating: 'One with chai, not the whole plate.', combos: ['Samosa + chai'] },
  'zinger-burger': { emoji: '🍔', category: 'carbs', image: '/foods/zinger-burger.jpg', tags: ['protein-rich'], grocery: { kind: 'pieces', per: 250, unit: 'burgers' }, description: 'Crispy fried chicken burger with sauce and a soft bun.', eating: 'An occasional meal; pair it with water rather than a soft drink.', combos: ['Zinger + salad'] },
  'zinger-shawarma': { emoji: '🌯', category: 'carbs', image: '/foods/zinger-shawarma.jpg', tags: ['protein-rich', 'quick'], grocery: { kind: 'pieces', per: 220, unit: 'wraps' }, description: 'Shawarma wrap with crispy chicken, salad and sauce.', eating: 'Ask for extra salad and less sauce to keep it lighter.', combos: ['Shawarma + water'] },
  pizza: { emoji: '🍕', category: 'carbs', image: '/foods/pizza.jpg', tags: [], grocery: { kind: 'weight' }, description: 'Pizza slices — bread, cheese and topping, rich in calories.', eating: 'Two slices with salad; treat it as a meal, not a snack.', combos: ['Pizza + salad'] },
}

const GROUP_FALLBACK_EMOJI = { protein: '🍗', dairy: '🥛', carbs: '🍚', fruitveg: '🥬', fats: '🥜', drinks: '🥤' }

/** Local photographs for foods whose metadata predates the photo library. */
const FOOD_PHOTOS = {
  lobia: '/foods/lobia.jpg',
  paneer: '/foods/paneer.jpg',
  lassi: '/foods/lassi.jpg',
  'banana-smoothie': '/foods/banana-smoothie.jpg',
  potato: '/foods/potato.jpg',
  'sweet-potato': '/foods/sweet-potato.jpg',
  pasta: '/foods/pasta.jpg',
  'peanut-butter': '/foods/peanut-butter.jpg',
  peanuts: '/foods/peanuts.jpg',
  almonds: '/foods/almonds.jpg',
  walnuts: '/foods/walnuts.jpg',
  raisins: '/foods/raisins.jpg',
  'mixed-nuts': '/foods/mixed-nuts.jpg',
  'olive-oil': '/foods/olive-oil.jpg',
  'cooking-oil': '/foods/cooking-oil.jpg',
  guava: '/foods/guava.jpg',
  mango: '/foods/mango.jpg',
  spinach: '/foods/spinach.jpg',
  carrot: '/foods/carrot.jpg',
  cucumber: '/foods/cucumber.jpg',
  tomato: '/foods/tomato.jpg',
  'veg-curry': '/foods/veg-curry.jpg',
  water: '/foods/water.jpg',
  'coffee-milk': '/foods/coffee-milk.jpg',
  'coffee-instant': '/foods/coffee-instant.jpg',
  'coffee-homemade': '/foods/coffee.jpg',
  'coffee-decaf': '/foods/coffee.jpg',
}

/** A category photo keeps user-created foods visual too. */
const GROUP_PHOTO = { protein: '/foods/chicken.jpg', dairy: '/foods/milk.jpg', carbs: '/foods/rice.jpg', fruitveg: '/foods/mixedveg.jpg', fats: '/foods/mixed-nuts.jpg', drinks: '/foods/coffee.jpg' }

/**
 * Editable pictures: a food can carry its own small photo (saved on this
 * device with the diet data) or hide its picture altogether. The shipped photo
 * is only a starting point, never overwritten.
 */
export const MAX_FOOD_PHOTO_CHARS = 400000

const isFoodPhoto = (value) =>
  typeof value === 'string' &&
  value.length <= MAX_FOOD_PHOTO_CHARS &&
  /^data:image\/(jpeg|png|webp);base64,/.test(value)

/** The photo shipped with a food, before any custom picture is applied. */
export function foodBaseImage() {
  // No stock photos: every food shows a clean placeholder until the user adds
  // their own picture. (FOOD_PHOTOS / GROUP_PHOTO are kept for reference only.)
  return ''
}

/** The user's own photo for a food: IndexedDB first, then an older in-plan copy. */
export function foodPhoto(entry) {
  return getPhoto(entry?.id) || (isFoodPhoto(entry?.photo) ? entry.photo : '')
}

/** Metadata for a food, including user-created foods, without hard-coding ids. */
export function foodMeta(entry) {
  const meta = FOOD_META[entry?.id] || {}
  return {
    emoji: meta.emoji || GROUP_FALLBACK_EMOJI[entry?.group] || '🍽',
    category: meta.category || (entry?.group === 'fruitveg' ? 'vegetables' : entry?.group === 'fats' ? 'nuts' : entry?.group || 'protein'),
    image: foodPhoto(entry),
    section: foodSection(entry).id,
    tags: Array.isArray(meta.tags) ? meta.tags : [],
    coffee: Boolean(meta.coffee),
    description: meta.description || 'Your own food entry — nutrition values come from the amounts you entered.',
    eating: meta.eating || 'Use it the way you normally eat it, and adjust the serving to your plate.',
    combos: Array.isArray(meta.combos) ? meta.combos : [],
    grocery: meta.grocery || { kind: entry?.unit === 'ml' ? 'liquid' : 'weight' },
  }}

/** Filter buckets shown above the visual food library. */
export const FOOD_FILTERS = [
  { id: 'all', label: 'All foods' },
  ...FOOD_SECTIONS.map((section) => ({ id: section.id, label: `${section.icon} ${section.label}`, section: true })),
  { id: 'mine', label: '✍ My own foods', section: true },
]

/** Food-database versions; each migration only adds the foods it introduced. */
export const DIET_VERSION = 5
const ADDED_FOODS_V2 = ['banana-smoothie', 'chana-chaat', 'veg-curry']
const ADDED_FOODS_V3 = [
  'bread', 'pasta', 'walnuts', 'raisins', 'mixed-nuts', 'water',
  'coffee-black', 'coffee-milk', 'coffee-instant', 'coffee-homemade', 'coffee-decaf',
]
// Tea, snacks, fast food and the pulse split requested for the food library.
const ADDED_FOODS_V4 = [
  'tea', 'onion', 'beet', 'daal-general', 'white-chana', 'black-chana', 'chicken',
  'biryani', 'momos', 'pistachios', 'figs', 'chips', 'samosas',
  'zinger-burger', 'zinger-shawarma', 'pizza',
]

export const MEAL_SLOTS = [
  { id: 'breakfast', label: 'Breakfast', icon: '🌅', time: '07:30' },
  { id: 'mid-morning', label: 'Mid-morning snack', icon: '🍎', time: '10:30' },
  { id: 'lunch', label: 'Lunch', icon: '🍛', time: '13:30' },
  { id: 'evening', label: 'Evening snack', icon: '☕', time: '16:30' },
  { id: 'pre-workout', label: 'Pre-workout snack', icon: '🏋️', time: '17:30' },
  { id: 'dinner', label: 'Dinner', icon: '🌙', time: '19:30' },
  { id: 'post-workout', label: 'Post-workout meal', icon: '💪', time: '21:30' },
]

/** Water reminders: gentle in-app nudges that step around study blocks. */
export const DEFAULT_WATER_PLAN = {
  enabled: true,
  everyMins: 90,
  startTime: '08:00',
  endTime: '21:30',
  amountMl: 250,
  skipStudyBlocks: true,
}

const MEAL_IDS = new Set(MEAL_SLOTS.map((meal) => meal.id))

const item = (foodId, grams) => ({ foodId, grams })

/**
 * The suggested day, built only from the user's library. Fast food and packet
 * snacks are never planned as regular meals; they stay in the library to log.
 */
const DEFAULT_MEAL_ITEMS = {
  breakfast: [['egg', 100], ['roti', 80], ['milk', 250]],
  'mid-morning': [['banana', 118], ['almonds', 20]],
  lunch: [['chicken', 150], ['roti', 120], ['mixed-veg', 150], ['cucumber', 100]],
  evening: [['tea', 150], ['apple', 150], ['peanuts', 25]],
  'pre-workout': [['banana', 118], ['dates', 16]],
  dinner: [['daal', 200], ['roti', 80], ['spinach', 100]],
  'post-workout': [['milk', 250], ['banana', 118], ['figs', 40]],
}

export function createDefaultDiet() {
  return {
    profile: {
      age: '',
      sex: '',
      heightCm: '',
      weightKg: '',
      activity: 'moderate',
      workouts: 3,
      goalWeight: '',
      goal: 'lean-bulk',
      preferences: '',
      restrictions: '',
      medical: '',
    },
    targets: { mode: 'estimate', calories: '', protein: '', waterMl: '' },
    version: DIET_VERSION,
    waterPlan: { ...DEFAULT_WATER_PLAN },
    foods: BASE_FOODS.map((entry) => ({ ...entry, base: true })),
    plan: MEAL_SLOTS.map((slot) => ({
      id: slot.id,
      time: slot.time,
      enabled: true,
      note: '',
      items:
        DEFAULT_MEAL_ITEMS[slot.id].map(([foodId, grams]) => item(foodId, grams)),
    })),
    logs: {},
    weights: [],
    weeks: {},
    favourites: [],
    grocery: {
      period: '7',
      from: '',
      to: '',
      budget: '',
      custom: [],
      purchased: {},
      hidden: [],
      overrides: {},
      manual: {},
    },
    coffee: {
      limitMg: 400,
      cutoffHours: 8,
      caution: { pregnant: false, condition: false, sensitive: false },
      schedule: COFFEE_SCHEDULE_SLOTS.map((slot) => ({
        id: slot.id,
        time: slot.defaultTime,
        enabled: slot.id === 'morning',
        optionId: slot.decaf ? 'decaf' : 'milk',
        ml: 240,
      })),
      logs: {},
    },
  }
}

/* ---------------- coffee ---------------- */

export const COFFEE_OPTIONS = [
  { id: 'black', name: 'Black coffee', emoji: '☕', ml: 240, caffeine: 95, kcal: 2, ingredients: 'Ground coffee + hot water', note: 'No milk, no sugar.' },
  { id: 'milk', name: 'Coffee with milk', emoji: '☕', ml: 240, caffeine: 90, kcal: 60, ingredients: 'Coffee, milk, optional sugar', note: 'Milk adds a little protein and calories.' },
  { id: 'instant', name: 'Instant coffee', emoji: '☕', ml: 240, caffeine: 60, kcal: 5, ingredients: 'Instant powder + water or milk', note: 'Caffeine depends on how much powder you use.' },
  { id: 'homemade', name: 'Homemade coffee', emoji: '☕', ml: 240, caffeine: 80, kcal: 45, ingredients: 'Coffee, milk, sugar to taste', note: 'Adjust the milk and sugar yourself.' },
  { id: 'decaf', name: 'Decaf coffee', emoji: '☕', ml: 240, caffeine: 5, kcal: 2, ingredients: 'Decaf coffee + water or milk', note: 'Almost no caffeine — the evening choice.' },
]

export const COFFEE_SCHEDULE_SLOTS = [
  { id: 'morning', label: 'Morning coffee', defaultTime: '07:00' },
  { id: 'pre-study', label: 'Pre-study coffee', defaultTime: '08:00' },
  { id: 'pre-workout', label: 'Pre-workout coffee', defaultTime: '17:00' },
  { id: 'afternoon', label: 'Afternoon coffee', defaultTime: '15:30' },
  { id: 'evening', label: 'Decaf evening', defaultTime: '20:30', decaf: true },
]

export const CAFFEINE_LIMITS = [200, 300, 400]

export function coffeeOption(id) {
  return COFFEE_OPTIONS.find((option) => option.id === id) || COFFEE_OPTIONS[0]
}

/** Estimated caffeine for a cup: the option's reference cup scaled by volume. */
export function coffeeCaffeine(optionId, ml) {
  const option = coffeeOption(optionId)
  const size = Number(ml) > 0 ? Number(ml) : option.ml
  return Math.max(0, Math.round(option.caffeine * (size / option.ml)))
}

export function coffeeLogFor(coffee, dateKey) {
  const list = coffee?.logs?.[dateKey]
  return Array.isArray(list) ? list : []
}

export function coffeeDayTotals(coffee, dateKey) {
  const entries = coffeeLogFor(coffee, dateKey)
  return entries.reduce(
    (total, entry) => {
      total.caffeine += Number(entry.caffeine) || 0
      total.calories += Number(entry.calories) || 0
      total.cups += 1
      return total
    },
    { caffeine: 0, calories: 0, cups: 0 }
  )
}

/** A caution flag means the adult 400 mg reference is not applied silently. */
export function coffeeCaution(diet) {
  const profile = diet?.profile || {}
  const coffee = diet?.coffee || {}
  const flags = coffee.caution || {}
  const age = Number(profile.age)
  const under18 = Number.isFinite(age) && age > 0 && age < 18
  const medical = Boolean(String(profile.medical || '').trim())
  return {
    under18,
    pregnant: Boolean(flags.pregnant),
    condition: Boolean(flags.condition) || medical,
    sensitive: Boolean(flags.sensitive),
    any: under18 || medical || flags.pregnant || flags.condition || flags.sensitive,
  }
}

/** Sleep time from the timetable, falling back to a sensible evening time. */
export function sleepMinutesFor(day) {
  const sleep = day?.slots?.find((slot) => slot.type === 'sleep')
  if (sleep && Number.isFinite(sleep.start)) return sleep.start % 1440
  return 22 * 60 + 30
}

export function coffeeCutoffClock(coffee, day) {
  const hours = Math.min(12, Math.max(0, Number(coffee?.cutoffHours ?? 8)))
  return minutesClock(sleepMinutesFor(day) - hours * 60)
}

/* ---------------- grocery ---------------- */

export function groceryPeriodDays(grocery) {
  const period = grocery?.period || '7'
  if (period === 'custom') {
    const from = grocery?.from
    const to = grocery?.to
    if (isDateKey(from) && isDateKey(to)) {
      const start = new Date(`${from}T12:00:00`)
      const end = new Date(`${to}T12:00:00`)
      const days = Math.round((end - start) / 86400000) + 1
      return Math.min(31, Math.max(1, days))
    }
    return 7
  }
  return period === '1' ? 1 : period === '3' ? 3 : 7
}

/**
 * One combined row per food, summed across every enabled meal. Foods added
 * straight to the list (not to a meal) still get a row, so the extra amount
 * has somewhere to live.
 */
export function aggregateGrocery(diet, days = 7) {
  const totals = new Map()
  ;(diet?.plan || []).forEach((meal) => {
    if (!meal.enabled) return
    ;(meal.items || []).forEach((entry) => {
      const current = totals.get(entry.foodId) || 0
      totals.set(entry.foodId, current + (Number(entry.grams) || 0))
    })
  })
  Object.keys(diet?.grocery?.manual || {}).forEach((foodId) => {
    if (!totals.has(foodId)) totals.set(foodId, 0)
  })
  return [...totals.entries()]
    .map(([foodId, gramsPerDay]) => {
      const food = foodById(diet, foodId)
      if (!food) return null
      return { key: food.id, food, grams: Math.round(gramsPerDay * days) }
    })
    .filter(Boolean)
    .sort((a, b) => a.food.name.localeCompare(b.food.name))
}

/**
 * A friendly shopping unit. Pieces are rounded from the food's own serving
 * weight, liquids become litres, everything else stays in grams or kilograms.
 * Every value is an estimate and is labelled as one in the UI.
 */
export function groceryQuantity(food, grams) {
  const meta = foodMeta(food).grocery
  const amount = Math.max(0, Number(grams) || 0)
  const weightDetail = amount >= 1000 ? `${(amount / 1000).toFixed(1)} kg` : `${Math.round(amount)} g`
  if (meta.kind === 'pieces') {
    const per = Math.max(1, Number(meta.per) || Number(food.servingGrams) || 100)
    return { value: Math.max(1, Math.round(amount / per)), unit: meta.unit || 'pieces', detail: weightDetail }
  }
  if (meta.kind === 'liquid') {
    const litres = amount / 1000
    return litres >= 1
      ? { value: Math.round(litres * 10) / 10, unit: 'L', detail: `${Math.round(amount)} ml` }
      : { value: Math.round(amount), unit: 'ml', detail: 'estimated volume' }
  }
  return amount >= 1000
    ? { value: Math.round(amount / 100) / 10, unit: 'kg', detail: `${Math.round(amount)} g` }
    : { value: Math.round(amount), unit: food.unit === 'ml' ? 'ml' : 'g', detail: 'estimated weight' }
}

const num = (value) => {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0
}

const text = (value, max = 240) => (typeof value === 'string' ? value.slice(0, max) : '')

const isDateKey = (value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)

function normalizeFood(raw) {
  if (!raw || typeof raw !== 'object') return null
  const name = text(raw.name, 80).trim()
  if (!name) return null
  return {
    id: text(raw.id, 60) || uid('food'),
    name,
    group: FOOD_GROUPS.some((group) => group.id === raw.group) ? raw.group : 'protein',
    unit: raw.unit === 'ml' ? 'ml' : 'g',
    servingLabel: text(raw.servingLabel, 60) || '100 g',
    servingGrams: Math.max(1, num(raw.servingGrams) || 100),
    kcal: Math.min(950, num(raw.kcal)),
    protein: Math.min(100, num(raw.protein)),
    carbs: Math.min(100, num(raw.carbs)),
    fat: Math.min(100, num(raw.fat)),
    base: Boolean(raw.base),
    archived: Boolean(raw.archived),
    photo: isFoodPhoto(raw.photo) ? raw.photo : '',
    photoHidden: Boolean(raw.photoHidden),
  }
}

function normalizeItems(list, foodIds) {
  if (!Array.isArray(list)) return []
  return list
    .filter((entry) => entry && foodIds.has(entry.foodId))
    .map((entry) => ({ foodId: entry.foodId, grams: Math.max(1, Math.round(num(entry.grams) || 100)) }))
}

function normalizeWaterPlan(raw) {
  const source = raw && typeof raw === 'object' ? raw : {}
  return {
    enabled: source.enabled !== false,
    everyMins: Math.min(
      240,
      Math.max(30, Math.round(num(source.everyMins) || DEFAULT_WATER_PLAN.everyMins))
    ),
    startTime: /^\d{2}:\d{2}$/.test(source.startTime) ? source.startTime : DEFAULT_WATER_PLAN.startTime,
    endTime: /^\d{2}:\d{2}$/.test(source.endTime) ? source.endTime : DEFAULT_WATER_PLAN.endTime,
    amountMl: Math.min(1000, Math.max(100, Math.round(num(source.amountMl) || DEFAULT_WATER_PLAN.amountMl))),
    skipStudyBlocks: source.skipStudyBlocks !== false,
  }
}

function normalizeFavourites(raw, foodIds) {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((entry) => entry && typeof entry === 'object' && text(entry.name, 60).trim())
    .slice(0, 60)
    .map((entry) => ({
      id: text(entry.id, 60) || uid('fav'),
      name: text(entry.name, 60).trim(),
      items: normalizeItems(entry.items, foodIds),
    }))
    .filter((entry) => entry.items.length)
}

/** A keyed map of positive gram amounts, used by overrides and manual extras. */
function normalizeAmountMap(raw) {
  const result = {}
  if (raw && typeof raw === 'object') {
    Object.entries(raw).forEach(([key, value]) => {
      const grams = num(value)
      if (typeof key === 'string' && grams > 0) result[text(key, 80)] = Math.round(grams)
    })
  }
  return result
}

function normalizeGrocery(raw) {
  const source = raw && typeof raw === 'object' ? raw : {}
  const purchased = {}
  if (source.purchased && typeof source.purchased === 'object') {
    Object.entries(source.purchased).forEach(([key, value]) => {
      if (value === true && typeof key === 'string') purchased[text(key, 80)] = true
    })
  }
  return {
    period: ['1', '3', '7', 'custom'].includes(source.period) ? source.period : '7',
    from: isDateKey(source.from) ? source.from : '',
    to: isDateKey(source.to) ? source.to : '',
    budget: num(source.budget) || '',
    custom: Array.isArray(source.custom)
      ? source.custom
          .filter((entry) => entry && typeof entry === 'object' && text(entry.name, 80).trim())
          .slice(0, 80)
          .map((entry) => ({
            id: text(entry.id, 60) || uid('gr'),
            name: text(entry.name, 80).trim(),
            quantity: text(entry.quantity, 40),
            unit: text(entry.unit, 20),
            note: text(entry.note, 120),
          }))
      : [],
    purchased,
    hidden: Array.isArray(source.hidden)
      ? source.hidden.filter((entry) => typeof entry === 'string').slice(0, 200)
      : [],
    overrides: normalizeAmountMap(source.overrides),
    manual: normalizeAmountMap(source.manual),
  }
}

function normalizeCoffee(raw) {
  const source = raw && typeof raw === 'object' ? raw : {}
  const scheduleSource = Array.isArray(source.schedule) ? source.schedule : []
  const schedule = COFFEE_SCHEDULE_SLOTS.map((slot) => {
    const saved = scheduleSource.find((entry) => entry?.id === slot.id) || null
    return {
      id: slot.id,
      time: /^\d{2}:\d{2}$/.test(saved?.time) ? saved.time : slot.defaultTime,
      enabled: saved ? saved.enabled === true : slot.id === 'morning',
      optionId: COFFEE_OPTIONS.some((option) => option.id === saved?.optionId)
        ? saved.optionId
        : slot.decaf
          ? 'decaf'
          : 'milk',
      ml: Math.min(1000, Math.max(60, Math.round(num(saved?.ml) || 240))),
    }
  })

  const logs = {}
  if (source.logs && typeof source.logs === 'object') {
    Object.entries(source.logs).forEach(([dateKey, list]) => {
      if (!isDateKey(dateKey) || !Array.isArray(list)) return
      logs[dateKey] = list
        .filter((entry) => entry && typeof entry === 'object')
        .slice(-30)
        .map((entry) => {
          const option = coffeeOption(entry.optionId)
          const ml = Math.min(1000, Math.max(30, Math.round(num(entry.ml) || option.ml)))
          const milkMl = Math.min(300, Math.max(0, Math.round(num(entry.milkMl) || 0)))
          const sugarTsp = Math.min(6, Math.max(0, num(entry.sugarTsp) || 0))
          return {
            id: text(entry.id, 60) || uid('cf'),
            optionId: option.id,
            ml,
            milkMl,
            sugarTsp,
            caffeine: Math.min(1000, Math.round(num(entry.caffeine) || coffeeCaffeine(option.id, ml))),
            calories: Math.min(
              2000,
              Math.round(option.kcal * (ml / option.ml) + milkMl * 0.61 + sugarTsp * 16)
            ),
            time: /^\d{2}:\d{2}$/.test(entry.time) ? entry.time : '',
          }
        })
    })
  }

  const caution = source.caution && typeof source.caution === 'object' ? source.caution : {}
  return {
    limitMg: CAFFEINE_LIMITS.includes(Number(source.limitMg)) ? Number(source.limitMg) : 400,
    cutoffHours: Math.min(
      12,
      Math.max(0, Math.round(Number.isFinite(Number(source.cutoffHours)) ? Number(source.cutoffHours) : 8))
    ),
    caution: {
      pregnant: caution.pregnant === true,
      condition: caution.condition === true,
      sensitive: caution.sensitive === true,
    },
    schedule,
    logs,
  }
}

function normalizeDiet(raw) {
  const fallback = createDefaultDiet()
  const source = raw && typeof raw === 'object' ? raw : {}

  const foods = Array.isArray(source.foods)
    ? source.foods.map(normalizeFood).filter(Boolean)
    : fallback.foods
  // An older table gets only the foods this version introduced, once. Other
  // base foods are never re-added, so anything the visitor deleted stays gone.
  const sourceVersion = Number(source.version) || 1
  if (Array.isArray(source.foods) && sourceVersion < DIET_VERSION) {
    const have = new Set(foods.map((entry) => entry.id))
    const added = [
      ...(sourceVersion < 2 ? ADDED_FOODS_V2 : []),
      ...(sourceVersion < 3 ? ADDED_FOODS_V3 : []),
      ...(sourceVersion < 4 ? ADDED_FOODS_V4 : []),
    ]
    BASE_FOODS.filter((entry) => added.includes(entry.id) && !have.has(entry.id)).forEach((entry) =>
      foods.push({ ...entry, base: true })
    )
  }
  // v5: the library becomes exactly the user's own list. Shipped foods that are
  // not on it are retired (hidden, but kept so old logs still add up); the
  // user's list gets its own names and any missing entries; foods the user
  // created themselves are never touched.
  const migrateToCurated = Array.isArray(source.foods) && sourceVersion < 5
  if (migrateToCurated) {
    const curated = new Set(CURATED_FOOD_IDS)
    for (let index = 0; index < foods.length; index += 1) {
      const entry = foods[index]
      if (curated.has(entry.id)) foods[index] = { ...entry, name: CURATED_NAME[entry.id], archived: false, base: true }
      else if (entry.base) foods[index] = { ...entry, archived: true }
    }
    const have = new Set(foods.map((entry) => entry.id))
    BASE_FOODS.filter((entry) => !have.has(entry.id)).forEach((entry) => foods.push(normalizeFood({ ...entry, base: true })))
  }
  const foodIds = new Set(foods.map((entry) => entry.id))

  // A missing meal (an old plan, or a slot added later) starts from the
  // suggested Pakistani plan instead of an empty one.
  const planSource = Array.isArray(source.plan) ? source.plan : []
  const plan = MEAL_SLOTS.map((slot) => {
    const saved = planSource.find((entry) => entry?.id === slot.id) || null
    const suggested = fallback.plan.find((meal) => meal.id === slot.id)
    return {
      id: slot.id,
      time: /^\d{2}:\d{2}$/.test(saved?.time) ? saved.time : slot.time,
      enabled: saved?.enabled !== false,
      note: text(saved?.note, 160),
      // After the v5 move the plan is rebuilt from the user's own foods, since
      // the old plan used foods that are no longer offered.
      items: saved && !migrateToCurated ? normalizeItems(saved.items, foodIds) : suggested.items,
    }
  })

  const logs = {}
  if (source.logs && typeof source.logs === 'object') {
    Object.entries(source.logs).forEach(([dateKey, log]) => {
      if (!isDateKey(dateKey) || !log || typeof log !== 'object') return
      const meals = {}
      if (log.meals && typeof log.meals === 'object') {
        Object.entries(log.meals).forEach(([mealId, meal]) => {
          if (!MEAL_IDS.has(mealId) || !meal || typeof meal !== 'object') return
          meals[mealId] = {
            done: Boolean(meal.done),
            items: normalizeItems(meal.items, foodIds),
          }
        })
      }
      logs[dateKey] = { meals, water: Math.min(8000, Math.round(num(log.water))) }
    })
  }

  const weights = Array.isArray(source.weights)
    ? source.weights
        .filter((entry) => entry && isDateKey(entry.date) && num(entry.kg) > 0)
        .map((entry) => ({
          id: text(entry.id, 60) || uid('wt'),
          date: entry.date,
          kg: Math.round(num(entry.kg) * 10) / 10,
          waist: num(entry.waist) || null,
          arm: num(entry.arm) || null,
          chest: num(entry.chest) || null,
          note: text(entry.note, 160),
        }))
        .slice(-260)
    : []

  const weeks = {}
  if (source.weeks && typeof source.weeks === 'object') {
    Object.entries(source.weeks).forEach(([weekKey, value]) => {
      if (!isDateKey(weekKey)) return
      const workouts = Math.min(21, Math.round(num(value?.workouts)))
      if (workouts > 0) weeks[weekKey] = { workouts }
    })
  }

  const profile = { ...fallback.profile, ...(source.profile || {}) }
  const targets = { ...fallback.targets, ...(source.targets || {}) }

  return {
    profile: {
      age: num(profile.age) || '',
      sex: profile.sex === 'female' ? 'female' : profile.sex === 'male' ? 'male' : '',
      heightCm: num(profile.heightCm) || '',
      weightKg: num(profile.weightKg) || '',
      activity: ['sedentary', 'light', 'moderate', 'high'].includes(profile.activity)
        ? profile.activity
        : 'moderate',
      workouts: Math.min(14, Math.round(num(profile.workouts))),
      goalWeight: num(profile.goalWeight) || '',
      goal: profile.goal === 'maintain' ? 'maintain' : 'lean-bulk',
      preferences: text(profile.preferences, 300),
      restrictions: text(profile.restrictions, 300),
      medical: text(profile.medical, 300),
    },
    version: DIET_VERSION,
    targets: {
      mode: targets.mode === 'manual' ? 'manual' : 'estimate',
      calories: num(targets.calories) || '',
      protein: num(targets.protein) || '',
      waterMl: num(targets.waterMl) || '',
    },
    waterPlan: normalizeWaterPlan(source.waterPlan),
    foods,
    plan,
    logs,
    weights,
    weeks,
    favourites: normalizeFavourites(source.favourites, foodIds),
    grocery: normalizeGrocery(source.grocery),
    coffee: normalizeCoffee(source.coffee),
  }
}

/* ---------------- nutrition maths ---------------- */

export const EMPTY_NUTRITION = { kcal: 0, protein: 0, carbs: 0, fat: 0 }

export function foodById(diet, id) {
  return diet?.foods?.find((entry) => entry.id === id) || null
}

export function itemNutrition(diet, entry) {
  const foodEntry = foodById(diet, entry.foodId)
  if (!foodEntry) return EMPTY_NUTRITION
  const factor = (Number(entry.grams) || 0) / 100
  return {
    kcal: foodEntry.kcal * factor,
    protein: foodEntry.protein * factor,
    carbs: foodEntry.carbs * factor,
    fat: foodEntry.fat * factor,
  }
}

export function itemsNutrition(diet, items = []) {
  return items.reduce(
    (total, entry) => {
      const value = itemNutrition(diet, entry)
      total.kcal += value.kcal
      total.protein += value.protein
      total.carbs += value.carbs
      total.fat += value.fat
      return total
    },
    { ...EMPTY_NUTRITION }
  )
}

/** One logged day: every meal's items plus water. */
export function dayNutrition(diet, log) {
  const meals = log?.meals || {}
  return Object.values(meals).reduce(
    (total, meal) => {
      const value = itemsNutrition(diet, meal.items)
      total.kcal += value.kcal
      total.protein += value.protein
      total.carbs += value.carbs
      total.fat += value.fat
      return total
    },
    { ...EMPTY_NUTRITION }
  )
}

export const round = (value) => Math.round(Number(value) || 0)

/**
 * Mifflin-St Jeor resting energy, an activity factor, then a modest surplus —
 * about 250 kcal for lean bulking, never a large jump. Protein is the usual
 * 1.6 g/kg muscle-building target. Everything is an estimate and every number
 * can be replaced by hand.
 */
export function estimateTargets(profile = {}) {
  const age = Number(profile.age)
  const height = Number(profile.heightCm)
  const weight = Number(profile.weightKg)
  if (!(age > 12 && age < 100) || !(height > 120 && height < 230) || !(weight > 30 && weight < 250)) {
    return null
  }
  if (profile.sex !== 'male' && profile.sex !== 'female') return null

  const bmr =
    profile.sex === 'female'
      ? 10 * weight + 6.25 * height - 5 * age - 161
      : 10 * weight + 6.25 * height - 5 * age + 5
  const factors = { sedentary: 1.2, light: 1.375, moderate: 1.55, high: 1.725 }
  const factor = factors[profile.activity] || 1.55
  const maintenance = bmr * factor
  const surplus = profile.goal === 'maintain' ? 0 : 250
  const calories = Math.round((maintenance + surplus) / 10) * 10
  const protein = Math.round(weight * 1.6)
  const waterMl = Math.round((weight * 35 + (Number(profile.workouts) >= 3 ? 500 : 250)) / 50) * 50

  return {
    bmr: Math.round(bmr),
    maintenance: Math.round(maintenance),
    calories,
    protein,
    waterMl,
    surplus,
  }
}

/** What the tracker compares against: manual numbers win, else the estimate. */
export function resolveTargets(diet) {
  const estimate = estimateTargets(diet?.profile)
  const manual = diet?.targets?.mode === 'manual' ? diet.targets : null
  const pick = (manualValue, estimateValue) => {
    const value = Number(manualValue)
    if (Number.isFinite(value) && value > 0) return Math.round(value)
    return estimateValue ? Math.round(estimateValue) : null
  }
  return {
    calories: pick(manual?.calories, estimate?.calories),
    protein: pick(manual?.protein, estimate?.protein),
    waterMl: pick(manual?.waterMl, estimate?.waterMl),
    estimate,
    manual: Boolean(manual),
  }
}

/* ---------------- schedule ---------------- */

export const TAIL = 240

function clockToMinutes(clock) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(String(clock || '').trim())
  if (!match) return null
  const hours = Number(match[1])
  const minutes = Number(match[2])
  if (hours > 23 || minutes > 59) return null
  const total = hours * 60 + minutes
  return total < TAIL ? total + 1440 : total
}

/** The next enabled meal after `nowMinutes` (plan-day minutes). */
export function nextMeal(plan = [], nowMinutes = 0) {
  const meals = plan
    .filter((meal) => meal.enabled)
    .map((meal) => ({ ...meal, start: clockToMinutes(meal.time), slot: MEAL_SLOTS.find((s) => s.id === meal.id) }))
    .filter((meal) => meal.start !== null)
    .sort((a, b) => a.start - b.start)
  if (!meals.length) return null
  return meals.find((meal) => meal.start >= nowMinutes) || meals[0]
}

/**
 * Water reminders across the day. With skipStudyBlocks on, a reminder that
 * would land inside a class or study block is dropped instead of interrupting.
 */
export function waterReminderTimes(waterPlan = {}, slots = []) {
  const plan = { ...DEFAULT_WATER_PLAN, ...waterPlan }
  if (!plan.enabled) return []
  const start = clockToMinutes(plan.startTime)
  let end = clockToMinutes(plan.endTime)
  if (start === null || end === null) return []
  // A window that crosses midnight (22:00 until 01:00) runs into the tail of
  // the plan day instead of producing no reminders at all.
  if (end < start) end += 1440
  // A defensive step: a zero or non-numeric saved interval must not hang the day.
  const step = Math.min(240, Math.max(30, Math.round(Number(plan.everyMins)) || DEFAULT_WATER_PLAN.everyMins))
  const busy = plan.skipStudyBlocks
    ? slots.filter((slot) => ['class', 'study', 'night', 'sleep'].includes(slot.type))
    : []
  const times = []
  for (let at = start; at <= end; at += step) {
    if (busy.some((slot) => at < slot.end && at + 15 > slot.start)) continue
    times.push({ minutes: at, clock: formatClock(at), amountMl: plan.amountMl })
  }
  return times
}

export function nextWaterReminder(waterPlan, slots, nowMinutes = 0) {
  const times = waterReminderTimes(waterPlan, slots)
  if (!times.length) return null
  return times.find((entry) => entry.minutes >= nowMinutes) || times[0]
}

const minutesClock = (minutes) => {
  const mins = ((Math.round(minutes) % 1440) + 1440) % 1440
  return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`
}

/**
 * Nudges each meal to the nearest free half hour that is not inside a class,
 * study block or another meal, so eating never cuts a study session.
 */
export function suggestMealTimes(plan = [], slots = []) {
  const busy = slots
    .filter((slot) => ['class', 'study', 'night', 'sleep'].includes(slot.type))
    .map((slot) => ({ start: slot.start, end: slot.end }))
  const meals = plan
    .filter((meal) => meal.enabled)
    .map((meal) => ({ meal, at: clockToMinutes(meal.time) }))
    .filter((entry) => entry.at !== null)
    .sort((a, b) => a.at - b.at)

  const chosen = []
  const isFree = (at) => {
    const end = at + 30
    if (busy.some((slot) => at < slot.end && end > slot.start)) return false
    return !chosen.some((other) => {
      const gap = Math.abs(other - at)
      // Meals either side of midnight are minutes apart, not a day apart.
      return Math.min(gap, 1440 - gap) < 45
    })
  }

  const picked = new Map()
  meals.forEach(({ meal, at }) => {
    // A meal already after midnight belongs to the plan day's tail; keep it
    // there instead of dragging it back into the evening.
    const tail = at >= 1440
    const min = tail ? 1440 : 5 * 60
    const max = tail ? 1440 + 210 : 23 * 60 + 15
    let result = null
    for (let delta = 0; delta <= 150 && result === null; delta += 15) {
      for (const candidate of delta === 0 ? [at] : [at - delta, at + delta]) {
        if (candidate < min || candidate > max) continue
        if (isFree(candidate)) {
          result = candidate
          break
        }
      }
    }
    const time = result === null ? at : result
    chosen.push(time)
    picked.set(meal.id, minutesClock(time))
  })

  return plan.map((meal) => (picked.has(meal.id) ? { ...meal, time: picked.get(meal.id) } : meal))
}

const MEAL_ROWS = {
  breakfast: /breakfast/i,
  lunch: /\blunch\b/i,
  dinner: /\bdinner\b/i,
}
const WORKOUT_ROW = /workout|\bgym\b|exercise|training/i

/**
 * Today's meal times, read from the timetable: breakfast, lunch and dinner sit
 * at the day's own Breakfast / Lunch / Dinner rows, workout meals only appear
 * on a day that has a workout row, and snacks step out of study blocks. The
 * saved meal plan is not changed — this is how it lands on one date.
 */
export function planForDay(plan = [], slots = []) {
  if (!Array.isArray(slots) || !slots.length) return plan
  const hasWorkout = slots.some((slot) => WORKOUT_ROW.test(slot.label || ''))
  const anchored = plan.map((meal) => {
    if ((meal.id === 'pre-workout' || meal.id === 'post-workout') && !hasWorkout) {
      return { ...meal, enabled: false, hiddenReason: 'no-workout' }
    }
    const pattern = MEAL_ROWS[meal.id]
    const row = pattern ? slots.find((slot) => pattern.test(slot.label || '')) : null
    if (!row || !Number.isFinite(row.start)) return meal
    return { ...meal, time: minutesClock(row.start), fromTimetable: true }
  })
  // Snacks move around classes, study blocks and the anchored meals, which
  // count as busy for this step so a snack never lands on a main meal.
  const anchoredBusy = anchored
    .filter((meal) => meal.fromTimetable && meal.enabled)
    .map((meal) => {
      const at = clockToMinutes(meal.time)
      return { type: 'class', start: at - 30, end: at + 45 }
    })
  const snacks = anchored.filter((meal) => !meal.fromTimetable)
  const moved = new Map(
    suggestMealTimes(snacks, [...slots, ...anchoredBusy]).map((meal) => [meal.id, meal.time])
  )
  const mainTimes = anchored
    .filter((meal) => meal.fromTimetable && meal.enabled)
    .map((meal) => clockToMinutes(meal.time))
  return anchored.map((meal) => {
    if (!moved.has(meal.id)) return meal
    const planned = clockToMinutes(meal.time)
    const next = clockToMinutes(moved.get(meal.id))
    // A snack never jumps over a main meal (an evening snack after dinner);
    // with no free spot before it, the snack keeps its planned time.
    const crosses = mainTimes.some((main) => (planned < main && next > main) || (planned > main && next < main))
    return crosses ? meal : { ...meal, time: moved.get(meal.id) }
  })
}

/** Meals whose time falls inside a class or study block, so they can be moved. */
export function mealsInStudyBlocks(plan = [], slots = []) {
  const busy = slots.filter((slot) => ['class', 'study', 'night'].includes(slot.type))
  return plan
    .filter((meal) => meal.enabled)
    .map((meal) => {
      const start = clockToMinutes(meal.time)
      if (start === null) return null
      const end = start + 30
      const clash = busy.find((slot) => start < slot.end && end > slot.start)
      return clash ? { meal, slot: clash } : null
    })
    .filter(Boolean)
}

/* ---------------- progress ---------------- */

export function weightSeries(weights = []) {
  return [...weights].sort((a, b) => a.date.localeCompare(b.date))
}

export function weightTrend(weights = []) {
  const series = weightSeries(weights)
  if (!series.length) return null
  const latest = series[series.length - 1]
  const previous = series[series.length - 2] || null
  const first = series[0]
  return {
    latest,
    change: previous ? Math.round((latest.kg - previous.kg) * 10) / 10 : null,
    total: Math.round((latest.kg - first.kg) * 10) / 10,
    series,
  }
}

/** Share of the last seven days that were logged and met the protein target. */
export function proteinConsistency(diet, target, todayKey) {
  if (!target) return null
  let hit = 0
  let logged = 0
  const base = new Date(`${todayKey}T12:00:00`)
  for (let offset = 0; offset < 7; offset += 1) {
    const date = new Date(base)
    date.setDate(base.getDate() - offset)
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
      date.getDate()
    ).padStart(2, '0')}`
    const log = diet.logs?.[key]
    if (!log) continue
    logged += 1
    if (dayNutrition(diet, log).protein >= target) hit += 1
  }
  return { hit, logged, pct: Math.round((hit / 7) * 100) }
}

export { normalizeDiet }
