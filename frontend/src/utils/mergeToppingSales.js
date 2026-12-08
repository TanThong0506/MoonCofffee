export function mergeToppingSales(catalog, sales) {
  const byId = new Map(catalog.map((item) => [String(item.id), item]));
  const byName = new Map(catalog.map((item) => [String(item.name).trim().toLowerCase(), item]));
  const soldIds = new Set();
  const rows = sales.map((sale, index) => {
    const name = sale.toppingName || sale.name;
    const item = byId.get(String(sale.toppingId))
      ?? (sale.toppingId == null ? byName.get(String(name).trim().toLowerCase()) : undefined);
    if (item) soldIds.add(String(item.id));
    return {
      id: item?.id ?? sale.toppingId ?? `archived-${index}`,
      canToggle: Boolean(item),
      isAvailable: item?.isAvailable ?? false,
      displayName: item?.name || name || 'Topping',
      imageUrl: item?.imageUrl || '',
      qty: Number(sale.totalQuantity ?? sale.quantity ?? 0),
      revenue: Number(sale.totalRevenue ?? sale.revenue ?? 0),
      normalizedSizes: [],
    };
  });
  for (const item of catalog) {
    if (!soldIds.has(String(item.id))) {
      rows.push({
        id: item.id,
        canToggle: true,
        isAvailable: item.isAvailable ?? true,
        displayName: item.name,
        imageUrl: item.imageUrl || '',
        qty: 0,
        revenue: 0,
        normalizedSizes: [],
      });
    }
  }
  return rows;
}
