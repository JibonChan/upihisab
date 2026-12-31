import type { CategoryMeta, ExpenseCategoryId } from '../types';

export const CATEGORIES: CategoryMeta[] = [
  {
    id: 'food',
    label: 'Food & Dining',
    color: '#EA580C',
    bgColor: '#FFF7ED',
    icon: 'restaurant-outline',
    keywords: [
      'zomato', 'swiggy', 'eatsure', 'dominos', 'pizza', 'burger', 'kfc',
      'mcdonald', 'starbucks', 'chai', 'tea', 'coffee', 'cafe', 'bakery',
      'biryani', 'restaurant', 'hotel', 'udupi', 'darshini', 'tiffin',
      'sweets', 'juice', 'food', 'kitchen', 'canteen', 'dhaba', 'subway',
      'pan shop', 'paan shop', 'paan', 'paratha', 'momo', 'momos', 'roll',
      'chicken shop', 'mutton', 'poultry', 'diner', 'thali', 'eatery', 'snacks',
    ],
  },
  {
    id: 'groceries',
    label: 'Groceries',
    color: '#16A34A',
    bgColor: '#F0FDF4',
    icon: 'basket-outline',
    keywords: [
      'blinkit', 'zepto', 'instamart', 'bigbasket', 'dmart', 'd-mart',
      'reliance smart', 'fresh', 'supermarket', 'mart', 'kirana', 'dairy',
      'milk', 'vegetable', 'fruits', 'meat', 'chicken', 'fish', 'bbnow',
      'more retail', 'spar', 'nature basket', 'grocery', 'provision',
    ],
  },
  {
    id: 'transport',
    label: 'Transport & Fuel',
    color: '#2563EB',
    bgColor: '#EFF6FF',
    icon: 'car-outline',
    keywords: [
      'uber', 'ola', 'rapido', 'namma yatri', 'blusmart', 'metro', 'bmrc',
      'dmrc', 'irctc', 'redbus', 'makemytrip', 'indigo', 'air india',
      'petrol', 'diesel', 'fuel', 'hpcl', 'bpcl', 'indian oil', 'iocl',
      'shell', 'fastag', 'toll', 'parking', 'auto', 'cab', 'taxi', 'bus',
    ],
  },
  {
    id: 'shopping',
    label: 'Shopping',
    color: '#9333EA',
    bgColor: '#FAF5FF',
    icon: 'bag-handle-outline',
    keywords: [
      'amazon', 'flipkart', 'myntra', 'ajio', 'meesho', 'nykaa', 'zudio',
      'westside', 'h&m', 'zara', 'uniqlo', 'decathlon', 'croma', 'vijay sales',
      'apple', 'reliance digital', 'ikea', 'lenskart', 'fashion', 'store',
    ],
  },
  {
    id: 'bills',
    label: 'Bills & Recharge',
    color: '#0891B2',
    bgColor: '#ECFEFF',
    icon: 'receipt-outline',
    keywords: [
      'jio', 'airtel', 'vi ', 'vodafone', 'bsnl', 'recharge', 'broadband',
      'act fibernet', 'hathway', 'bescom', 'electricity', 'water bill',
      'gas', 'indane', 'hp gas', 'bharat gas', 'rent', 'maintenance',
      'credit card', 'emi', 'insurance', 'lic', 'fastag', 'postpaid', 'dth',
      'tata play', 'bill', 'autope', 'autopay',
    ],
  },
  {
    id: 'entertainment',
    label: 'Entertainment',
    color: '#DB2777',
    bgColor: '#FDF2F8',
    icon: 'film-outline',
    keywords: [
      'bookmyshow', 'pvr', 'inox', 'cinepolis', 'netflix', 'spotify',
      'hotstar', 'disney', 'prime video', 'youtube', 'sonyliv', 'zee5',
      'game', 'playstation', 'steam', 'district', 'movie', 'concert',
    ],
  },
  {
    id: 'health',
    label: 'Health & Pharmacy',
    color: '#DC2626',
    bgColor: '#FEF2F2',
    icon: 'medkit-outline',
    keywords: [
      'apollo', '1mg', 'tata 1mg', 'pharmeasy', 'netmeds', 'medplus',
      'pharmacy', 'medical', 'chemist', 'hospital', 'clinic', 'doctor',
      'diagnostic', 'lab', 'dental', 'health', 'gym', 'cult.fit', 'cultfit',
    ],
  },
  {
    id: 'transfer',
    label: 'Transfer',
    color: '#475569',
    bgColor: '#F1F5F9',
    icon: 'swap-horizontal-outline',
    keywords: ['transfer', 'upi', 'self transfer', 'bank account'],
  },
  {
    id: 'income',
    label: 'Income & Refund',
    color: '#059669',
    bgColor: '#ECFDF5',
    icon: 'arrow-down-circle-outline',
    keywords: ['salary', 'cashback', 'refund', 'dividend', 'interest', 'bonus', 'reward'],
  },
  {
    id: 'other',
    label: 'Other',
    color: '#64748B',
    bgColor: '#F8FAFC',
    icon: 'pricetag-outline',
    keywords: [],
  },
];

export const CATEGORY_MAP: Record<ExpenseCategoryId, CategoryMeta> = CATEGORIES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<ExpenseCategoryId, CategoryMeta>
);

export function getCategoryMeta(id: ExpenseCategoryId): CategoryMeta {
  return CATEGORY_MAP[id] ?? CATEGORY_MAP.other;
}
