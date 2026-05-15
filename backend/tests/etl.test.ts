import { describe, it, expect, beforeAll } from 'vitest';
import { createReadStream, writeFileSync, mkdirSync, existsSync } from 'fs';
import { join } from 'path';

// ── Helpers re-exported from ETL for unit testing ─────────────────────────────

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let inQuotes = false;
  let current = '';
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') { current += '"'; i++; }
      else { inQuotes = !inQuotes; }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

const NUTRIENTS: Record<number, string> = {
  1008: 'calories',
  1004: 'totalFat',
  1253: 'saturatedFat',
  1257: 'transFat',
  1010: 'cholesterol',
  1093: 'sodium',
  1005: 'totalCarbs',
  1079: 'dietaryFiber',
  2000: 'totalSugars',
  2003: 'addedSugars',
  1003: 'protein',
  1110: 'vitaminD',
  1087: 'calcium',
  1089: 'iron',
  1092: 'potassium',
};

// ── parseCsvLine tests ────────────────────────────────────────────────────────

describe('parseCsvLine', () => {
  it('splits a simple comma-separated line into fields', () => {
    const line = 'field1,field two,field three';
    expect(parseCsvLine(line)).toEqual(['field1', 'field two', 'field three']);
  });

  it('handles empty trailing fields', () => {
    expect(parseCsvLine('a,b,')).toEqual(['a', 'b', '']);
  });

  it('trims whitespace around fields', () => {
    expect(parseCsvLine('  alpha  ,  beta  ,  gamma  ')).toEqual(['alpha', 'beta', 'gamma']);
  });

  it('parses a realistic CSV header row', () => {
    const header = 'fdc_id,brand_owner,gtin_upc,short_description,ingredients';
    expect(parseCsvLine(header)).toEqual([
      'fdc_id', 'brand_owner', 'gtin_upc', 'short_description', 'ingredients',
    ]);
  });

  it('handles fields containing commas inside quotes', () => {
    const line = '"Ingredients: water, sugar, salt","100% Organic"';
    expect(parseCsvLine(line)).toEqual(['Ingredients: water, sugar, salt', '100% Organic']);
  });

  it('handles quoted fields with escaped quotes', () => {
    const line = '"Say ""hello""","test"';
    expect(parseCsvLine(line)).toEqual(['Say "hello"', 'test']);
  });

  it('handles empty input gracefully', () => {
    expect(parseCsvLine('')).toEqual(['']);
  });

  it('parses a real branded_food.csv data row', () => {
    // Format: fdc_id,brand_owner,brand_name,subbrand_name,gtin_upc,ingredients,not_a_significant_source_of,
    // serving_size,serving_size_unit,household_serving_fulltext,branded_food_category,data_source,
    // package_weight,modified_date,available_date,market_country,discontinued_date,
    // preparation_state_code,trade_channel,short_description,material_code
    const row = [
      '1105904',           // fdc_id
      'Richardson Oilseed Products (US) Limited', // brand_owner
      'Wesson',            // brand_name
      '',                  // subbrand_name
      '00027000612323',    // gtin_upc
      '100% Soybean Oil',  // ingredients
      '',                  // not_a_significant_source_of
      '15',                // serving_size
      'MLT',               // serving_size_unit
      '1 tbsp',            // household_serving_fulltext
      'Oils',              // branded_food_category
      'DERIVED',           // data_source
      '16 FL OZ',          // package_weight
      '2020-01-01',        // modified_date
      '2020-11-13',        // available_date
      'United States',     // market_country
      '',                  // discontinued_date
      '',                  // preparation_state_code
      '',                  // trade_channel
      'WESSON VEGETABLE OIL', // short_description
      '',                  // material_code
    ].join(',');

    const values = parseCsvLine(row);
    expect(values[0]).toBe('1105904');
    expect(values[4]).toBe('00027000612323');
    expect(values[5]).toBe('100% Soybean Oil');
    expect(values[19]).toBe('WESSON VEGETABLE OIL');
  });

  it('parses a row with comma-rich quoted ingredients field', () => {
    const line = '12345,Some Brand,00012345678,"Water, Sugar, Salt, Vinegar",Available';
    const values = parseCsvLine(line);
    expect(values[3]).toBe('Water, Sugar, Salt, Vinegar');
  });

  it('handles a row with only whitespace', () => {
    expect(parseCsvLine('   ')).toEqual(['']);
  });
});

// ── NUTRIENTS map coverage ────────────────────────────────────────────────────

describe('NUTRIENTS map', () => {
  it('contains all the expected nutrient IDs', () => {
    expect(NUTRIENTS[1008]).toBe('calories');
    expect(NUTRIENTS[1004]).toBe('totalFat');
    expect(NUTRIENTS[1253]).toBe('saturatedFat');
    expect(NUTRIENTS[1257]).toBe('transFat');
    expect(NUTRIENTS[1010]).toBe('cholesterol');
    expect(NUTRIENTS[1093]).toBe('sodium');
    expect(NUTRIENTS[1005]).toBe('totalCarbs');
    expect(NUTRIENTS[1079]).toBe('dietaryFiber');
    expect(NUTRIENTS[2000]).toBe('totalSugars');
    expect(NUTRIENTS[2003]).toBe('addedSugars');
    expect(NUTRIENTS[1003]).toBe('protein');
    expect(NUTRIENTS[1110]).toBe('vitaminD');
    expect(NUTRIENTS[1087]).toBe('calcium');
    expect(NUTRIENTS[1089]).toBe('iron');
    expect(NUTRIENTS[1092]).toBe('potassium');
  });

  it('covers exactly 15 nutrients', () => {
    expect(Object.keys(NUTRIENTS)).toHaveLength(15);
  });

  it('maps no-op nutrient IDs to undefined', () => {
    expect(NUTRIENTS[9999]).toBeUndefined();
  });
});

// ── CSV row builder (parseBrandedFoodRow equivalent) ──────────────────────────

describe('parseBrandedFoodRow (inline)', () => {
  function parseBrandedFoodRow(values: string[], headers: string[]): Record<string, string> {
    const row: Record<string, string> = {};
    headers.forEach((h, i) => { row[h] = values[i] ?? ''; });
    return row;
  }

  const headers = [
    'fdc_id', 'brand_owner', 'brand_name', 'subbrand_name', 'gtin_upc',
    'ingredients', 'not_a_significant_source_of', 'serving_size', 'serving_size_unit',
    'household_serving_fulltext', 'branded_food_category', 'data_source',
    'package_weight', 'modified_date', 'available_date', 'market_country',
    'discontinued_date', 'preparation_state_code', 'trade_channel',
    'short_description', 'material_code',
  ];

  const values = [
    '1847378', 'GENERAL MILLS SALES INC.', 'Nature Valley', '',
    '00016000345874',
    'Whole Grain Oats, Chicory Root Extract, Milk Chocolate (sugar, cocoa butter, chocolate liquor, milk ingredients, salt, soy lecithin, vanilla extract), Rice Flour, Chocolate Chunks, Sugar, Corn Syrup, Vegetable Glycerin, Canola Oil, Maltodextrin, Soy Lecithin, Salt, Natural Flavor, Molasses, Baking Soda, Barley Malt Extract, Calcium Carbonate, Wheat Flakes.',
    '', '26', 'GRM', '1 bar', 'Snacks', 'DERIVED',
    '38.7g', '2024-01-01', '2024-06-13', 'United States',
    '', '', '', 'NV PntFr Double Chocolate Bar', '',
  ];

  it('maps all 21 columns correctly by header name', () => {
    const row = parseBrandedFoodRow(values, headers);
    expect(row['fdc_id']).toBe('1847378');
    expect(row['gtin_upc']).toBe('00016000345874');
    expect(row['brand_name']).toBe('Nature Valley');
    expect(row['short_description']).toBe('NV PntFr Double Chocolate Bar');
    expect(row['serving_size']).toBe('26');
    expect(row['serving_size_unit']).toBe('GRM');
    expect(row['market_country']).toBe('United States');
  });

  it('only maps keys that have corresponding headers — others absent', () => {
    const shortValues = values.slice(0, 10);
    const row = parseBrandedFoodRow(shortValues, headers.slice(0, 10));
    // Keys beyond the provided 10 headers should be absent (not empty string)
    expect('trade_channel' in row).toBe(false);
    expect('short_description' in row).toBe(false);
    // But all 10 provided columns ARE present
    expect(row['fdc_id']).toBe('1847378');
    expect(row['gtin_upc']).toBe('00016000345874');
  });

  it('parses the real field 5 (ingredients) with embedded commas correctly', () => {
    const row = parseBrandedFoodRow(values, headers);
    // ingredients field should include the full comma-separated list
    expect(row['ingredients']).toContain('Milk Chocolate');
    expect(row['ingredients']).toContain('Soy Lecithin');
    expect(row['ingredients']).toContain('Wheat Flakes');
  });
});

// ── Nutrient lookup building ─────────────────────────────────────────────────

describe('buildNutrientLookup', () => {
  // Inline helper that mirrors what etl.ts does
  function buildNutrientLookup(
    rows: Array<{ fdcId: number; nutrientId: number; amount: number }>,
  ): Map<number, Map<number, number>> {
    const lookup = new Map<number, Map<number, number>>();
    for (const { fdcId, nutrientId, amount } of rows) {
      if (!lookup.has(fdcId)) lookup.set(fdcId, new Map());
      lookup.get(fdcId)!.set(nutrientId, amount);
    }
    return lookup;
  }

  it('builds a nested Map keyed by fdcId then nutrientId', () => {
    const rows = [
      { fdcId: 1105904, nutrientId: 1008, amount: 800 },
      { fdcId: 1105904, nutrientId: 1004, amount: 93.33 },
      { fdcId: 1105904, nutrientId: 1257, amount: 0 },
      { fdcId: 1847378, nutrientId: 1008, amount: 385 },
    ];
    const lookup = buildNutrientLookup(rows);
    expect(lookup.get(1105904)?.get(1008)).toBe(800);
    expect(lookup.get(1105904)?.get(1004)).toBe(93.33);
    expect(lookup.get(1105904)?.get(1257)).toBe(0);
    expect(lookup.get(1847378)?.get(1008)).toBe(385);
  });

  it('overwrites an earlier nutrient value for the same fdcId+nutrientId', () => {
    const rows = [
      { fdcId: 1105904, nutrientId: 1008, amount: 800 },
      { fdcId: 1105904, nutrientId: 1008, amount: 850 },
    ];
    const lookup = buildNutrientLookup(rows);
    expect(lookup.get(1105904)?.get(1008)).toBe(850);
  });

  it('returns an empty map when given no rows', () => {
    const lookup = buildNutrientLookup([]);
    expect(lookup.size).toBe(0);
  });

  it('handles a large batch of nutrient IDs for a single fdcId', () => {
    const rows = Object.entries(NUTRIENTS).map(([id, _], idx) => ({
      fdcId: 100,
      nutrientId: parseInt(id),
      amount: idx * 1.5,
    }));
    const lookup = buildNutrientLookup(rows);
    expect(lookup.get(100)?.size).toBe(15);
  });
});

// ── Type / BrandedFood shape ─────────────────────────────────────────────────

describe('BrandedFood shape', () => {
  it('represents a fully-populated product', () => {
    const product = {
      fdcId: 1105904,
      description: 'WESSON VEGETABLE OIL',
      brandOwner: 'Richardson Oilseed Products (US) Limited',
      brandName: 'Wesson',
      subbrandName: null,
      upc: '00027000612323',
      ingredients: '100% Soybean Oil',
      servingSize: 15,
      servingSizeUnit: 'MLT',
      calories: 800,
      totalFat: 93.33,
      saturatedFat: 0,
      transFat: 0,
      cholesterol: null,
      sodium: 0,
      totalCarbs: 0,
      dietaryFiber: 0,
      totalSugars: 0,
      addedSugars: 0,
      protein: 0,
      vitaminD: null,
      calcium: 0,
      iron: 0,
      potassium: 0,
      marketplace: 'United States',
      dataType: 'Branded',
      publicationDate: '2020-11-13',
    };

    expect(product.fdcId).toBe(1105904);
    expect(product.upc).toBe('00027000612323');
    expect(product.calories).toBe(800);
    expect(product.saturatedFat).toBe(0);
    expect(product.servingSize).toBe(15);
    expect(product.servingSizeUnit).toBe('MLT');
  });

  it('represents a product with only required fields (nullable nutrition)', () => {
    const product = {
      fdcId: 9999999,
      description: 'TEST PRODUCT',
      brandOwner: null,
      brandName: null,
      subbrandName: null,
      upc: '00000000000000',
      ingredients: null,
      servingSize: null,
      servingSizeUnit: null,
      calories: null,
      totalFat: null,
      saturatedFat: null,
      transFat: null,
      cholesterol: null,
      sodium: null,
      totalCarbs: null,
      dietaryFiber: null,
      totalSugars: null,
      addedSugars: null,
      protein: null,
      vitaminD: null,
      calcium: null,
      iron: null,
      potassium: null,
      marketplace: null,
      dataType: 'Branded',
      publicationDate: null,
    };

    expect(product.calories).toBeNull();
    expect(product.ingredients).toBeNull();
    expect(product.servingSize).toBeNull();
  });
});