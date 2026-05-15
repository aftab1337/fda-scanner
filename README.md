# FDA Barcode Scanner v2

> **Scan. Discover. Know What You're Eating.**
>
> A full-stack food intelligence app powered by the USDA FoodData Central (April 2026 release) — scans barcodes, decodes ingredients, detects allergens, and scores nutrition in real time.

---

<div align="center">

![FDA Scanner — Dark forest UI](https://img.shields.io/badge/Node.js-v24+-339933?style=for-the-badge&logo=nodedotjs)
![TypeScript](https://img.shields.io/badge/TypeScript-5.x-3178C6?style=for-the-badge&logo=typescript)
![Vite](https://img.shields.io/badge/Vite-6.0-646CFF?style=for-the-badge&logo=vite)
![Tailwind CSS](https://img.shields.io/badge/Tailwind-4.0-06B6D4?style=for-the-badge&logo=tailwindcss)
![Express](https://img.shields.io/badge/Express-5.x-000000?style=for-the-badge&logo=express)
![SQLite](https://img.shields.io/badge/SQLite-3-003B57?style=for-the-badge&logo=sqlite)
![License](https://img.shields.io/badge/License-MIT-22C55E?style=for-the-badge)

</div>

---

## ✨ Features

### 🔍 Barcode Scanner
Real-time camera-based barcode scanning using `html5-qrcode` — supports front and back cameras, a live viewfinder overlay with scan line animation, and audio+visual confirmation on successful scan.

### 🧪 Allergen Detection Engine
Detects **19 different allergens** from raw ingredient text using smart regex pattern matching:

| Category | Allergens |
|---|---|
| **Major (FDA Big 9)** | Dairy · Eggs · Fish · Shellfish · Tree Nuts · Peanuts · Soy · Wheat · Sesame |
| **Minor** | Gluten · Corn · Nightshades · Mustard · Celery · Lupin · Mollusks · Sulfites · Barley · Rye |

Each detected allergen is flagged **Major** (red warning) or **Minor** (yellow flag) with the exact matched text highlighted.

### 🏆 Health Score Algorithm
Scores every product **0–100** using FDA Daily Value references. Penalties for sodium, trans fat, saturated fat, and added sugars. Bonuses for fiber, protein, potassium, and vitamin D. Results are graded **A through F** with a full pros/cons breakdown.

### 📊 Nutrition Breakdown
Interactive tab displays **14 nutrients** with color-coded DV% progress bars — trans fat, sodium, saturated fat, total carbs, fiber, protein, vitamin D, calcium, iron, potassium, and more.

### 📜 Scan History & Favorites
Persistent scan history and one-tap favorites saved to `localStorage` via Zustand — no account required.

### 🌐 USDA FoodData Central
Live-updated nutrition data from the **April 2026 FDC release** — 465,000+ branded food products with full ingredient lists and nutrition facts.

### 🤖 Automated ETL Pipeline
The backend can automatically keep the local SQLite database in sync with the latest USDA FDC release using a scheduled cron job. No manual downloads needed after the initial setup.

| Feature | Detail |
|---|---|
| **Scheduler** | `node-cron` — configurable cron expression (default: `0 2 * * 6`, every Saturday 02:00 UTC) |
| **Staleness check** | Skips ETL run if local data is < 7 days old (configurable via `ETL_MAX_AGE_DAYS`) |
| **Stream ETL** | Processes `branded_food.csv` in 5,000-row batches with `upsertBatch()` — safe to re-run |
| **Nutrient lookup** | Builds an in-memory `Map<fdcId, Map<nutrientId, amount>>` from `food_nutrient.csv` at startup |
| **CLI flags** | `--once` (run once), `ETL_FORCE=true` (skip staleness), `ETL_RESET=true` (wipe DB first), `ETL_DATA_DIR`, `ETL_CRON_SCHEDULE` |

**Start the scheduler:**
```bash
node dist/data/etl-cron.js
```

**Run once without scheduling:**
```bash
node dist/data/etl-cron.js --once
```

**Force a refresh regardless of age:**
```bash
ETL_FORCE=true node dist/data/etl-cron.js --once
```

---

---

## 🏗️ Architecture

```
fda-scanner/
├── backend/                    # Express 5 API server
│   ├── src/
│   │   ├── config/              # Database, logger, env config
│   │   ├── controllers/         # Route handlers
│   │   ├── repositories/       # Data access layer
│   │   ├── routes/              # API route definitions
│   │   ├── services/            # Business logic + FDC API client
│   │   ├── middleware/          # Error handler, request logger
│   │   ├── types/               # Shared TypeScript types
│   │   ├── utils/               # Custom error classes
│   │   └── index.ts             # Server entry point
│   ├── data/
│   │   ├── fda.db               # SQLite database (465,110 products)
│   │   ├── etl.ts               # One-shot CSV ETL pipeline
│   │   └── etl-cron.ts         # Automated ETL scheduler (node-cron)
│   └── package.json
│
├── frontend/                    # React 18 + TypeScript + Vite
│   ├── src/
│   │   ├── components/          # UI components
│   │   │   ├── scanner-view.tsx # Camera barcode scanner
│   │   │   ├── product-detail.tsx # 4-tab product view
│   │   │   └── ui/              # shadcn/ui-style primitives
│   │   ├── lib/
│   │   │   ├── api.ts           # API client + TypeScript types
│   │   │   ├── allergen-detector.ts  # 19-allergen regex engine
│   │   │   ├── health-score.ts  # Scoring algorithm + grades
│   │   │   └── utils.ts         # cn(), formatNumber(), calcDV()
│   │   ├── store/
│   │   │   └── scan-store.ts    # Zustand + localStorage persistence
│   │   ├── App.tsx              # 5-view router (Home/Scanner/...)
│   │   ├── main.tsx
│   │   └── index.css            # Full design system (CSS vars, animations)
│   └── package.json
│
└── package.json                 # Workspace root
```

---

## 🚀 Quick Start

### Prerequisites

- **Node.js** v24+ (for native fetch, test runner)
- **npm** v10+

### 1 — Clone & Install

```bash
git clone https://github.com/YOUR_USERNAME/FDA-BarcodeScanner.git
cd FDA-BarcodeScanner
npm install
```

### 2 — Backend Setup

```bash
cd backend
npm install
cp .env.example .env          # Edit FDC_API_KEY if needed
npm run dev
```

### 2 — Database Setup (465,000+ Products)

The CSV source files are too large for GitHub (~1 GB each), so you download and import them yourself:

```bash
cd backend/data

# Download the April 2026 FDC branded foods release
curl -L -o branded_food.csv "https://fdc.nal.usda.gov/system/files/food_databases/2026-04%20%20Branded%20Foods.zip" -u "${FDC_API_KEY}:" --insecure 2>/dev/null || \
curl -L -o branded_food.csv "https://portal.ers.usda.gov/data/files/fdc/branded_food_csv_2026_04.zip" 2>/dev/null || \
wget --user="${FDC_API_KEY}" --password="" -O branded_food.csv "https://fdc.nal.usda.gov/fdc/getBulkFileAsync?format=full&type=branded" 2>/dev/null

# Download nutrient linkage file (required for nutrition data)
curl -L -o food_nutrient.csv "https://fdc.nal.usda.gov/system/files/food_databases/2026-04%20%20Foundation%20Foods.zip" -u "${FDC_API_KEY}:" --insecure 2>/dev/null || \
wget --user="${FDC_API_KEY}" --password="" -O food_nutrient.csv "https://fdc.nal.usda.gov/fdc/getBulkFileAsync?format=full&type=foundation" 2>/dev/null

# Run the ETL pipeline (Node.js, no compile needed)
node src/data/etl.js
```

> **Note:** The FDC API key goes in `backend/.env` as `FDC_API_KEY`. Register free at [fdc.nal.usda.gov](https://fdc.nal.usda.gov/api-guide).
> A pre-built `fda.db` with all 465,110 products is included — you only need to run ETL if you want a fresh import.

The API server starts at **http://localhost:3001**.

### 3 — Frontend Setup

```bash
cd ../frontend
npm install
npm run dev
```

The app opens at **http://localhost:5173**.

> The Vite dev server proxies all `/api/*` requests to `http://localhost:3001` — no CORS issues, no API key needed in browser.

---

## 🌐 API Reference

All endpoints are at `http://localhost:3001/api`.

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/health` | Server health + product count |
| `GET` | `/products/search?q={query}&limit={n}` | Full-text search products |
| `GET` | `/products/:upc` | Get product by UPC barcode |

### Example Responses

**`GET /api/health`**
```json
{
  "status": "ok",
  "timestamp": "2026-05-15T12:35:50.024Z",
  "database": { "products": 465110 }
}
```

**`GET /api/products/00027000612323`**
```json
{
  "status": "success",
  "data": {
    "upc": "00027000612323",
    "description": "WESSON VEGETABLE OIL",
    "brandName": "Wesson",
    "brandOwner": "Richardson Oilseed Products (US) Limited",
    "ingredients": "100% Soybean Oil",
    "servingSize": 15,
    "servingSizeUnit": "MLT",
    "calories": 800,
    "totalFat": 93.33,
    "saturatedFat": 0,
    "transFat": 0,
    "sodium": 0,
    "totalCarbs": 0,
    "dietaryFiber": 0,
    "totalSugars": 0,
    "addedSugars": 0,
    "protein": 0
  }
}
```

---

## 🍎 Database Schema

SQLite at `backend/data/fda.db`.

| Column | Type | Description |
|---|---|---|
| `id` | INTEGER PRIMARY KEY | Auto-increment |
| `fdc_id` | INTEGER | USDA FDC identifier |
| `upc` | TEXT UNIQUE | Barcode (12 digits) |
| `description` | TEXT | Product name |
| `brand_owner` | TEXT | Brand owner company |
| `brand_name` | TEXT | Brand name |
| `gtin_upc` | TEXT | Full GTIN/UPC string |
| `ingredients` | TEXT | Raw ingredients list |
| `serving_size` | REAL | Serving size value |
| `serving_size_unit` | TEXT | Unit (GRM, MLT, etc.) |
| `calories` | REAL | Calories per serving |
| `total_fat` | REAL | Total fat (g) |
| `saturated_fat` | REAL | Saturated fat (g) |
| `trans_fat` | REAL | Trans fat (g) |
| `cholesterol` | REAL | Cholesterol (mg) |
| `sodium` | REAL | Sodium (mg) |
| `total_carbs` | REAL | Total carbohydrates (g) |
| `dietary_fiber` | REAL | Dietary fiber (g) |
| `total_sugars` | REAL | Total sugars (g) |
| `added_sugars` | REAL | Added sugars (g) |
| `protein` | REAL | Protein (g) |
| `vitamin_d` | REAL | Vitamin D (µg) |
| `calcium` | REAL | Calcium (mg) |
| `iron` | REAL | Iron (mg) |
| `potassium` | REAL | Potassium (mg) |
| `marketplace` | TEXT | Country of sale |
| `data_type` | TEXT | Branded / Foundation |
| `publication_date` | TEXT | Date added to FDC |
| `updated_at` | TEXT | Last updated |

---

## 🎨 Frontend Design System

The frontend uses a **dark forest aesthetic** with a vibrant lime accent.

### Color Palette

| Token | Value | Usage |
|---|---|---|
| `--color-bg` | `#0c1210` | Page background |
| `--color-surface` | `#141e16` | Cards, inputs |
| `--color-surface-raised` | `#1c2a1f` | Elevated surfaces |
| `--color-border` | `rgba(255,255,255,0.07)` | Borders |
| `--color-text` | `#e8f5e0` | Primary text |
| `--color-text-secondary` | `#8aab74` | Secondary text |
| `--color-text-muted` | `#4d6b44` | Muted text |
| `--color-accent` | `#c8f542` | Lime accent (CTAs, highlights) |
| `--color-success` | `#30a46c` | Positive nutrients |
| `--color-warning` | `#f5a623` | Moderate concern |
| `--color-danger` | `#e5484d` | High concern / allergens |

### Typography

Font: **DM Sans** (Google Fonts) — weights 300–800, italic supported. Chosen for its friendly yet precise character, ideal for health/nutrition UI.

---

## 🧮 Health Score Algorithm

```
Base score: 50 / 100

PENALTIES:
  Sodium       > 20% DV  →  +8 pts
  Total Fat    > 50% DV  →  +6 pts
  Saturated Fat > 10% DV →  +5 pts
  Trans Fat    > 0g      →  +5 pts
  Added Sugars > 10% DV  →  +6 pts

BONUSES:
  Dietary Fiber > 20% DV →  good source label
  Protein       > 20% DV →  protein label
  Potassium     > 10% DV →  potassium label

GRADES:
  85–100  →  A  (Excellent)     #30a46c
  70–84   →  B  (Good)          #0091ff
  55–69   →  C  (Fair)          #f5a623
  40–54   →  D  (Poor)          #e5484d
   0–39   →  F  (Very Poor)     #dc2626
```

---

## 📦 Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | React 18 · TypeScript · Vite 6 · Tailwind CSS 4 |
| **UI Components** | Radix UI primitives · Lucide React icons · clsx + tailwind-merge |
| **State Management** | Zustand with localStorage persistence |
| **Barcode Scanning** | html5-qrcode |
| **Backend** | Node.js · Express 5 · TypeScript |
| **Database** | better-sqlite3 · SQLite |
| **Data Source** | USDA FoodData Central · April 2026 release |

---

## 📄 License

MIT License — free to use, modify, and distribute.

---

*FDA Scanner v2 is not affiliated with the USDA or FDA. Nutrition data sourced from USDA FoodData Central. This app is for informational purposes only and does not constitute medical or dietary advice.*