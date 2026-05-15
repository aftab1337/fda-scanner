// ── Allergen Detection ───────────────────────────────────────────────────────

export type AllergenKey =
  | 'dairy' | 'eggs' | 'fish' | 'shellfish' | 'tree_nuts'
  | 'peanuts' | 'soy' | 'wheat' | 'sesame' | 'gluten'
  | 'corn' | 'nightshades' | 'mustard' | 'celery' | 'lupin'
  | 'mollusks' | 'sulfites' | 'barley' | 'rye';

export interface AllergenFlag {
  key: AllergenKey;
  label: string;
  found: boolean;
  matchedText?: string;
  severity: 'major' | 'minor';
}

const ALLERGEN_PATTERNS: Record<AllergenKey, { patterns: RegExp[]; label: string; severity: AllergenKey[] }> = {
  dairy: {
    label: 'Dairy',
    severity: ['dairy'],
    patterns: [
      /\bmilk\b/i, /\bbutter\b/i, /\bcream\b/i, /\bcheese\b/i, /\byogurt\b/i,
      /\bwhey\b/i, /\bcasein\b/i, /\blactose\b/i, /\bghee\b/i, /\bdairy\b/i,
      /\bcurd\b/i, /\bhalf[- ]and[- ]half\b/i, /\bsour cream\b/i,
      /\bmilkfat\b/i, /\bmilksolids\b/i,
    ],
  },
  eggs: {
    label: 'Eggs',
    severity: ['eggs'],
    patterns: [/\begg\b/i, /\beyolk\b/i, /\bealbumen\b/i, /\bovomucin\b/i, /\bovomucoid\b/i, /\bovotransferrin\b/i, /\blactoferrin\b/i],
  },
  fish: {
    label: 'Fish',
    severity: ['fish'],
    patterns: [/\bfish\b/i, /\bcod\b/i, /\bsalmon\b/i, /\btuna\b/i, /\bsardine\b/i, /\banchovy\b/i, /\btilapia\b/i, /\bcodfish\b/i, /\bfinfish\b/i, /\bfish oil\b/i],
  },
  shellfish: {
    label: 'Shellfish',
    severity: ['shellfish'],
    patterns: [/\bshrimp\b/i, /\blobster\b/i, /\bcrab\b/i, /\bprawn\b/i, /\bscallop\b/i, /\bmussel\b/i, /\bclam\b/i, /\b scallop\b/i, /\boyster\b/i, /\bcrawfish\b/i, /\bcrayfish\b/i],
  },
  tree_nuts: {
    label: 'Tree Nuts',
    severity: ['tree_nuts'],
    patterns: [/\balmond\b/i, /\bwalnut\b/i, /\bcashew\b/i, /\bpistachio\b/i, /\bpecan\b/i, /\b hazelnut\b/i, /\b macadamia\b/i, /\b brazil nut\b/i, /\b chestnuts\b/i, /\b pine nut\b/i, /\btree nut\b/i],
  },
  peanuts: {
    label: 'Peanuts',
    severity: ['peanuts'],
    patterns: [/\bpeanut\b/i, /\barachis oil\b/i, /\bgroundnut\b/i],
  },
  soy: {
    label: 'Soy',
    severity: ['soy'],
    patterns: [/\bsoy\b/i, /\bsoya\b/i, /\bsoybean\b/i, /\bsoy lecithin\b/i, /\bsoy protein\b/i, /\btextured soy\b/i, /\bsoy sauce\b/i, /\btempeh\b/i, /\bedamame\b/i, /\bmiso\b/i],
  },
  wheat: {
    label: 'Wheat',
    severity: ['wheat'],
    patterns: [/\bwheat\b/i, /\bdurum\b/i, /\bsemolina\b/i, /\bspelt\b/i, /\bfarina\b/i, /\bgraham flour\b/i, /\bcouscous\b/i],
  },
  sesame: {
    label: 'Sesame',
    severity: ['sesame'],
    patterns: [/\bsesame\b/i, /\btahini\b/i, /\bsesame oil\b/i, /\bsesame seed\b/i],
  },
  gluten: {
    label: 'Gluten',
    severity: ['gluten', 'wheat', 'barley', 'rye'],
    patterns: [/\bgluten\b/i, /\bwheat\b/i, /\bbarley\b/i, /\brye\b/i, /\bmalt\b/i, /\bbread crumb\b/i, /\bseitan\b/i],
  },
  corn: {
    label: 'Corn',
    severity: ['corn'],
    patterns: [/\bcorn\b/i, /\bmaize\b/i, /\bcorn syrup\b/i, /\bcorn starch\b/i, /\bcorn oil\b/i, /\bcornmeal\b/i, /\bhominy\b/i],
  },
  nightshades: {
    label: 'Nightshades',
    severity: ['nightshades'],
    patterns: [/\btomato\b/i, /\bpotato\b/i, /\bpepper\b/i, /\beggplant\b/i, /\bchile\b/i, /\bchili\b/i, /\bjalapeno\b/i, /\bpoblano\b/i, /\bhabanero\b/i, /\bbell pepper\b/i],
  },
  mustard: {
    label: 'Mustard',
    severity: ['mustard'],
    patterns: [/\bmustard\b/i, /\bdijon\b/i, /\bmustard seed\b/i, /\bmustard flour\b/i],
  },
  celery: {
    label: 'Celery',
    severity: ['celery'],
    patterns: [/\bcelery\b/i, /\bceleriac\b/i, /\bcelery seed\b/i, /\bcelery salt\b/i, /\bcelery powder\b/i],
  },
  lupin: {
    label: 'Lupin',
    severity: ['lupin'],
    patterns: [/\blupin\b/i, /\blupine\b/i, /\llupin\b/i],
  },
  mollusks: {
    label: 'Mollusks',
    severity: ['mollusks'],
    patterns: [/\boyster\b/i, /\bclam\b/i, /\bmussel\b/i, /\bscallop\b/i, /\boctopus\b/i, /\bsquid\b/i, /\bcalamari\b/i],
  },
  sulfites: {
    label: 'Sulfites',
    severity: ['sulfites'],
    patterns: [/\bsulfite\b/i, /\bsulphite\b/i, /\bsulfur dioxide\b/i, /\bsodium sulfite\b/i, /\bsodium bisulfite\b/i, /\n Potassium Metabisulfite\b/i],
  },
  barley: {
    label: 'Barley',
    severity: ['barley', 'gluten'],
    patterns: [/\bbarley\b/i],
  },
  rye: {
    label: 'Rye',
    severity: ['rye', 'gluten'],
    patterns: [/\brye\b/i],
  },
};

const MAJOR_ALLERGENS: AllergenKey[] = ['dairy', 'eggs', 'fish', 'shellfish', 'tree_nuts', 'peanuts', 'soy', 'wheat', 'sesame'];

export function detectAllergens(ingredients: string | null | undefined): AllergenFlag[] {
  if (!ingredients) return [];

  const flags: AllergenFlag[] = [];

  for (const [key, config] of Object.entries(ALLERGEN_PATTERNS)) {
    for (const pattern of config.patterns) {
      const match = ingredients.match(pattern);
      if (match) {
        const isMajor = MAJOR_ALLERGENS.includes(key as AllergenKey);
        flags.push({
          key: key as AllergenKey,
          label: config.label,
          found: true,
          matchedText: match[0],
          severity: isMajor ? 'major' : 'minor',
        });
        break; // one match per allergen
      }
    }
  }

  return flags;
}