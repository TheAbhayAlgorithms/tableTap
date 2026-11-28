export interface PrototypeMenuItem {
  id: string;
  name: string;
  category: 'Coffee & Drinks' | 'Sandwiches & Bites' | 'Mains & Bowls' | 'Bakery & Desserts';
  description: string;
  price: number;
  tag?: string;
}

export const PROTOTYPE_MENU_ITEMS: PrototypeMenuItem[] = [
  {
    id: 'espresso-tonic',
    name: 'Iced Espresso Tonic',
    category: 'Coffee & Drinks',
    description: 'Double-shot espresso poured over chilled tonic water and a slice of orange.',
    price: 210,
    tag: 'Popular',
  },
  {
    id: 'classic-cappuccino',
    name: 'Classic Cappuccino',
    category: 'Coffee & Drinks',
    description: 'Rich espresso balanced with steamed milk and velvety micro-foam.',
    price: 170,
  },
  {
    id: 'iced-matcha',
    name: 'Iced Ceremonial Matcha',
    category: 'Coffee & Drinks',
    description: 'Stone-ground Japanese green tea whisked with chilled oat milk.',
    price: 240,
    tag: 'Veg',
  },
  {
    id: 'masala-chai',
    name: 'Spiced Masala Chai',
    category: 'Coffee & Drinks',
    description: 'Slow-brewed Assam tea infused with cardamom, ginger, and cinnamon.',
    price: 110,
    tag: 'Popular',
  },
  {
    id: 'paneer-tikka-sandwich',
    name: 'Paneer Tikka Grilled Sandwich',
    category: 'Sandwiches & Bites',
    description: 'Char-grilled cottage cheese, mint chutney, and pickled onions on sourdough.',
    price: 260,
    tag: 'Veg',
  },
  {
    id: 'avocado-toast',
    name: 'Smashed Avocado Toast',
    category: 'Sandwiches & Bites',
    description: 'Toasted country bread topped with whipped avocado, chili flakes, and sesame.',
    price: 290,
    tag: 'Veg',
  },
  {
    id: 'truffle-fries',
    name: 'Crispy Truffle Fries',
    category: 'Sandwiches & Bites',
    description: 'Hand-cut golden fries tossed with rosemary sea salt and garlic aioli.',
    price: 220,
    tag: 'Popular',
  },
  {
    id: 'chicken-pesto-panini',
    name: 'Herb Chicken Pesto Panini',
    category: 'Sandwiches & Bites',
    description: 'Roasted chicken breast, basil pesto, and melted mozzarella pressed crisp.',
    price: 280,
  },
  {
    id: 'margherita-flatbread',
    name: 'Wood-Fired Margherita Flatbread',
    category: 'Mains & Bowls',
    description: 'San Marzano tomato base, fresh buffalo mozzarella, and sweet basil leaves.',
    price: 340,
    tag: 'Veg',
  },
  {
    id: 'mushroom-risotto-bowl',
    name: 'Creamy Wild Mushroom Bowl',
    category: 'Mains & Bowls',
    description: 'Arborio rice simmered with roasted mushrooms, thyme, and parmesan.',
    price: 380,
    tag: 'Chef Special',
  },
  {
    id: 'peri-peri-pasta',
    name: 'Smoky Peri-Peri Penne',
    category: 'Mains & Bowls',
    description: 'Penne tossed in spicy roasted pepper cream sauce with bell peppers.',
    price: 320,
    tag: 'Veg',
  },
  {
    id: 'chocolate-brownie',
    name: 'Warm Dark Chocolate Brownie',
    category: 'Bakery & Desserts',
    description: 'Fudgy 70% dark chocolate square served warm with toasted walnuts.',
    price: 160,
    tag: 'Popular',
  },
  {
    id: 'blueberry-muffin',
    name: 'Wild Blueberry Muffin',
    category: 'Bakery & Desserts',
    description: 'Buttery crumb muffin baked fresh every morning with juicy blueberries.',
    price: 140,
    tag: 'Veg',
  },
];

export const PROTOTYPE_CATEGORIES = [
  'All',
  'Coffee & Drinks',
  'Sandwiches & Bites',
  'Mains & Bowls',
  'Bakery & Desserts',
] as const;
