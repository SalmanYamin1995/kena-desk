export function matchProducts<T extends { name: string; sku: string; barcode: string; category: string }>(
  products: T[], query: string, category: string,
): T[] {
  const q = query.trim().toLowerCase();
  return products.filter(
    (p) =>
      (category === "All" || p.category === category) &&
      (!q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || p.barcode.startsWith(q)),
  );
}
