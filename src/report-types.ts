export const reportCategories = ["bug", "feature", "combo", "ruling", "online", "other"] as const;
export type ReportCategory = typeof reportCategories[number];
export const reportLimit = 2000;
