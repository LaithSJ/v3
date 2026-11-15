import type { IconName } from "@/components/ui/Icon";

/** Icon per category reporting_name; the API has no icon field. */
const MAP: Record<string, IconName> = {
  gaming: "gamepad",
  "online-shopping": "bag",
  "shopping-cards": "gift",
  entertainment: "film",
  food: "cup",
  software: "monitor",
  telecommunication: "phone",
  "payment-cards": "card",
  transportation: "car",
};

export const categoryIcon = (slug: string): IconName => MAP[slug] ?? "grid";
