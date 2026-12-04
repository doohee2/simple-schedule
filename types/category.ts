export const ALL_CATEGORY_ID = "all";

export const CATEGORY_COLOR_KEYS = [
  "pastel-lunch",
  "pastel-dinner",
  "pastel-vacation",
  "pastel-memo",
  "pastel-other",
  "pastel-lavender",
  "pastel-mint",
  "pastel-peach",
] as const;

export type CategoryColorKey = (typeof CATEGORY_COLOR_KEYS)[number];

export const CATEGORY_PRESET_ICONS = [
  // 식사/카페 (6)
  "restaurant",
  "sports_bar",
  "local_cafe",
  "lunch_dining",
  "ramen_dining",
  "cake",
  // 업무/학습 (6)
  "work",
  "school",
  "edit_note",
  "groups",
  "menu_book",
  "computer",
  // 운동/건강 (4)
  "fitness_center",
  "directions_run",
  "medical_services",
  "favorite",
  // 여행/이동/여가 (8)
  "flight_takeoff",
  "directions_car",
  "train",
  "shopping_bag",
  "home",
  "event",
  "payments",
  "pets",
] as const;

export const ALLOWED_CATEGORY_ICONS = [...CATEGORY_PRESET_ICONS, "star"] as const;

export type CategoryIconName = (typeof ALLOWED_CATEGORY_ICONS)[number];

export interface CategoryColorStyle {
  name: string;
  chipSelected: string;
  cellBg: string;
  inlineBadge: string;
  dot: string;
  swatch: string;
}

export const CATEGORY_COLOR_STYLES: Record<CategoryColorKey, CategoryColorStyle> = {
  "pastel-lunch": {
    name: "그린",
    chipSelected: "bg-pastel-lunch text-pastel-lunch-on border border-transparent shadow-[0_4px_20px_rgba(0,0,0,0.04)]",
    cellBg: "bg-pastel-lunch hover:brightness-95 transition-all",
    inlineBadge: "bg-pastel-lunch text-pastel-lunch-on",
    dot: "bg-pastel-lunch-on",
    swatch: "bg-pastel-lunch text-pastel-lunch-on",
  },
  "pastel-dinner": {
    name: "블루",
    chipSelected: "bg-pastel-dinner text-pastel-dinner-on border border-transparent shadow-[0_4px_20px_rgba(0,0,0,0.04)]",
    cellBg: "bg-pastel-dinner hover:brightness-95 transition-all",
    inlineBadge: "bg-pastel-dinner text-pastel-dinner-on",
    dot: "bg-pastel-dinner-on",
    swatch: "bg-pastel-dinner text-pastel-dinner-on",
  },
  "pastel-vacation": {
    name: "코랄",
    chipSelected: "bg-pastel-vacation text-pastel-vacation-on border border-transparent shadow-[0_4px_20px_rgba(0,0,0,0.04)]",
    cellBg: "bg-pastel-vacation hover:brightness-95 transition-all",
    inlineBadge: "bg-pastel-vacation text-pastel-vacation-on",
    dot: "bg-pastel-vacation-on",
    swatch: "bg-pastel-vacation text-pastel-vacation-on",
  },
  "pastel-memo": {
    name: "옐로우",
    chipSelected: "bg-pastel-memo text-pastel-memo-on border border-transparent shadow-[0_4px_20px_rgba(0,0,0,0.04)]",
    cellBg: "bg-pastel-memo hover:brightness-95 transition-all",
    inlineBadge: "bg-pastel-memo text-pastel-memo-on",
    dot: "bg-pastel-memo-on",
    swatch: "bg-pastel-memo text-pastel-memo-on",
  },
  "pastel-other": {
    name: "그레이",
    chipSelected: "bg-pastel-other text-pastel-other-on border border-transparent shadow-[0_4px_20px_rgba(0,0,0,0.04)]",
    cellBg: "bg-pastel-other hover:brightness-95 transition-all",
    inlineBadge: "bg-pastel-other text-pastel-other-on",
    dot: "bg-pastel-other-on",
    swatch: "bg-pastel-other text-pastel-other-on",
  },
  "pastel-lavender": {
    name: "라벤더",
    chipSelected: "bg-pastel-lavender text-pastel-lavender-on border border-transparent shadow-[0_4px_20px_rgba(0,0,0,0.04)]",
    cellBg: "bg-pastel-lavender hover:brightness-95 transition-all",
    inlineBadge: "bg-pastel-lavender text-pastel-lavender-on",
    dot: "bg-pastel-lavender-on",
    swatch: "bg-pastel-lavender text-pastel-lavender-on",
  },
  "pastel-mint": {
    name: "민트",
    chipSelected: "bg-pastel-mint text-pastel-mint-on border border-transparent shadow-[0_4px_20px_rgba(0,0,0,0.04)]",
    cellBg: "bg-pastel-mint hover:brightness-95 transition-all",
    inlineBadge: "bg-pastel-mint text-pastel-mint-on",
    dot: "bg-pastel-mint-on",
    swatch: "bg-pastel-mint text-pastel-mint-on",
  },
  "pastel-peach": {
    name: "피치",
    chipSelected: "bg-pastel-peach text-pastel-peach-on border border-transparent shadow-[0_4px_20px_rgba(0,0,0,0.04)]",
    cellBg: "bg-pastel-peach hover:brightness-95 transition-all",
    inlineBadge: "bg-pastel-peach text-pastel-peach-on",
    dot: "bg-pastel-peach-on",
    swatch: "bg-pastel-peach text-pastel-peach-on",
  },
};

export interface CustomCategory {
  id: string;
  kind: "keyword" | "starred";
  label: string;
  keywords: string[];
  icon: string;
  color: CategoryColorKey;
  order: number;
  isVisible: boolean;
}

export const DEFAULT_CATEGORIES: CustomCategory[] = [
  {
    id: "lunch",
    kind: "keyword",
    label: "점심",
    keywords: ["점심"],
    icon: "restaurant",
    color: "pastel-lunch",
    order: 0,
    isVisible: true,
  },
  {
    id: "dinner",
    kind: "keyword",
    label: "저녁",
    keywords: ["저녁"],
    icon: "sports_bar",
    color: "pastel-dinner",
    order: 1,
    isVisible: true,
  },
  {
    id: "vacation",
    kind: "keyword",
    label: "휴가",
    keywords: ["휴가"],
    icon: "flight_takeoff",
    color: "pastel-vacation",
    order: 2,
    isVisible: true,
  },
  {
    id: "memo",
    kind: "keyword",
    label: "메모",
    keywords: ["메모"],
    icon: "edit_note",
    color: "pastel-memo",
    order: 3,
    isVisible: true,
  },
  {
    id: "starred",
    kind: "starred",
    label: "관심",
    keywords: [],
    icon: "star",
    color: "pastel-other",
    order: 4,
    isVisible: true,
  },
];

export function getCategoryColorStyle(color?: string): CategoryColorStyle {
  if (color && color in CATEGORY_COLOR_STYLES) {
    return CATEGORY_COLOR_STYLES[color as CategoryColorKey];
  }
  return CATEGORY_COLOR_STYLES["pastel-other"];
}

export function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function deduplicateKeywords(keywords: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const kw of keywords) {
    const trimmed = kw.trim();
    if (!trimmed) continue;
    const lower = trimmed.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    result.push(trimmed.slice(0, 20));
    if (result.length >= 15) break;
  }
  return result;
}

export function normalizeCategories(raw: unknown): CustomCategory[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    return DEFAULT_CATEGORIES.map((c) => ({ ...c, keywords: [...c.keywords] }));
  }

  const validIcons = new Set<string>(ALLOWED_CATEGORY_ICONS);
  const validColors = new Set<string>(CATEGORY_COLOR_KEYS);
  const seenIds = new Set<string>();
  const parsed: CustomCategory[] = [];
  let hasStarred = false;

  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;

    const id = typeof obj.id === "string" ? obj.id.trim().slice(0, 64) : "";
    const label = typeof obj.label === "string" ? obj.label.trim().slice(0, 10) : "";
    if (!id || !label || seenIds.has(id)) continue;

    const kind: "keyword" | "starred" = obj.kind === "starred" ? "starred" : "keyword";
    if (kind === "starred") {
      if (hasStarred) continue;
      hasStarred = true;
    }

    const rawKeywords = Array.isArray(obj.keywords)
      ? obj.keywords.filter((k): k is string => typeof k === "string")
      : [];
    const keywords = kind === "starred" ? [] : deduplicateKeywords(rawKeywords);
    if (kind === "keyword" && keywords.length === 0) continue;

    const icon = typeof obj.icon === "string" && validIcons.has(obj.icon)
      ? obj.icon
      : kind === "starred"
        ? "star"
        : "event";

    const color: CategoryColorKey =
      typeof obj.color === "string" && validColors.has(obj.color)
        ? (obj.color as CategoryColorKey)
        : "pastel-other";

    const order = typeof obj.order === "number" && Number.isFinite(obj.order) ? obj.order : i;
    const isVisible = typeof obj.isVisible === "boolean" ? obj.isVisible : true;

    seenIds.add(id);
    parsed.push({
      id,
      kind,
      label,
      keywords,
      icon,
      color,
      order,
      isVisible,
    });

    if (parsed.length >= 12) break;
  }

  if (parsed.length === 0) {
    return DEFAULT_CATEGORIES.map((c) => ({ ...c, keywords: [...c.keywords] }));
  }

  if (!hasStarred && parsed.length < 12) {
    const defaultStarred = DEFAULT_CATEGORIES.find((c) => c.kind === "starred");
    if (defaultStarred && !seenIds.has(defaultStarred.id)) {
      parsed.push({ ...defaultStarred, order: parsed.length, keywords: [] });
    }
  }

  return parsed
    .sort((a, b) => a.order - b.order)
    .map((item, idx) => ({
      ...item,
      order: idx,
    }));
}

export function matchesCategoryKeywords(text: string, category: CustomCategory): boolean {
  if (category.kind !== "keyword" || category.keywords.length === 0) {
    return false;
  }
  const lowerText = text.toLowerCase();
  return category.keywords.some((kw) => kw.length > 0 && lowerText.includes(kw.toLowerCase()));
}

export function findMatchingCategory(
  text: string,
  sortedKeywordCategories: CustomCategory[]
): CustomCategory | null {
  for (const cat of sortedKeywordCategories) {
    if (matchesCategoryKeywords(text, cat)) {
      return cat;
    }
  }
  return null;
}

export function getCategoryPrimaryPrefix(category: CustomCategory): string {
  return category.keywords[0] || category.label;
}
