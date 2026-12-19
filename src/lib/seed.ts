import { makeEan13 } from "./barcode";
import type { Category, Product } from "./types";

export const CATEGORIES: Category[] = [
  "Groceries", "Beverages", "Dairy", "Snacks", "Household", "Personal care", "Bakery", "Frozen",
];

export const CUSTOMERS = ["Walk-in customer", "Sample member A", "Sample member B", "Sample corner café"];

// Sample data: generic items, demo prices in taka and demo VAT rates. Check real rates before use.
// [name, sku, category, price ৳, VAT %, stock, low-stock threshold]
const ROWS: [string, string, Category, number, number, number, number][] = [
  ["Miniket rice 5 kg", "GRO-001", "Groceries", 425, 0, 64, 15],
  ["Chinigura rice 1 kg", "GRO-002", "Groceries", 165, 0, 40, 10],
  ["Red lentils 1 kg", "GRO-003", "Groceries", 135, 0, 52, 12],
  ["Soybean oil 1 L", "GRO-004", "Groceries", 189, 5, 80, 20],
  ["Iodised salt 1 kg", "GRO-005", "Groceries", 42, 0, 120, 25],
  ["White sugar 1 kg", "GRO-006", "Groceries", 130, 5, 9, 20],
  ["Wheat flour 2 kg", "GRO-007", "Groceries", 140, 0, 33, 10],
  ["Turmeric powder 200 g", "GRO-008", "Groceries", 95, 5, 46, 10],
  ["Mineral water 1.5 L", "BEV-001", "Beverages", 30, 15, 200, 48],
  ["Cola 1.25 L", "BEV-002", "Beverages", 90, 15, 72, 24],
  ["Mango juice 1 L", "BEV-003", "Beverages", 120, 15, 28, 12],
  ["Black tea 400 g", "BEV-004", "Beverages", 230, 7.5, 36, 10],
  ["Pasteurised milk 1 L", "DAI-001", "Dairy", 95, 0, 24, 12],
  ["Sweet yoghurt 500 g", "DAI-002", "Dairy", 140, 7.5, 7, 8],
  ["Butter 200 g", "DAI-003", "Dairy", 260, 7.5, 18, 6],
  ["Eggs, 12 pack", "DAI-004", "Dairy", 155, 0, 45, 10],
  ["Potato crisps 50 g", "SNK-001", "Snacks", 35, 7.5, 150, 30],
  ["Chanachur 300 g", "SNK-002", "Snacks", 110, 7.5, 58, 15],
  ["Butter biscuits 250 g", "SNK-003", "Snacks", 85, 7.5, 0, 12],
  ["Milk chocolate 40 g", "SNK-004", "Snacks", 70, 15, 90, 20],
  ["Laundry powder 1 kg", "HOU-001", "Household", 180, 15, 42, 10],
  ["Dishwashing liquid 500 ml", "HOU-002", "Household", 125, 15, 31, 8],
  ["Toilet tissue, 4 rolls", "HOU-003", "Household", 115, 15, 5, 10],
  ["Bath soap 100 g", "PER-001", "Personal care", 60, 15, 110, 24],
  ["Toothpaste 140 g", "PER-002", "Personal care", 135, 15, 47, 12],
  ["Shampoo 340 ml", "PER-003", "Personal care", 345, 15, 22, 6],
  ["Sandwich bread", "BAK-001", "Bakery", 75, 7.5, 20, 8],
  ["Butter buns, 4 pack", "BAK-002", "Bakery", 60, 7.5, 14, 6],
  ["Chicken nuggets 500 g", "FRZ-001", "Frozen", 390, 15, 16, 5],
  ["Paratha, 20 pack", "FRZ-002", "Frozen", 320, 15, 25, 6],
];

export const SEED_PRODUCTS: Product[] = ROWS.map(([name, sku, category, price, vatRate, stock, lowStockAt], i) => ({
  id: sku,
  name,
  sku,
  category,
  price: price * 100,
  vatRate,
  stock,
  lowStockAt,
  barcode: makeEan13(`89400000${String(i + 1).padStart(4, "0")}`),
}));
