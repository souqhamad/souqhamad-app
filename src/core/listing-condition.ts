import catalog from "./market-catalog.json";

export function marketplaceCategoryUsesCondition(category: string, option?: unknown): boolean {
  const definition = catalog.categories.find(entry => entry.id === category);
  const rule = definition?.conditionAppliesTo;
  if (rule === undefined) return Boolean(category);
  return rule.some(id => id === option);
}
