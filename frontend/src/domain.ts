import text from "./recipes.txt?raw";
export interface Ingredient {
  name: string;
  qty: number;
  unit: string;
}
export interface Recipe {
  id: string;
  title: string;
  minutes: number;
  diet: string;
  category: string;
  ingredients: Ingredient[];
  steps: string[];
  portions: number;
  photo?: string;
  tile?: number;
  source?: string;
  license?: string;
}
export const recipes: Recipe[] = text
  .trim()
  .split(/\r?\n/)
  .map((line, i) => {
    const [title, m, diet, category, ing, ...steps] = line.split("|");
    return {
      id: "r" + i,
      title,
      minutes: +m,
      diet,
      category,
      ingredients: ing.split(",").map((part) => {
        const [q, unit, ...name] = part.split(" ");
        return { name: name.join(" "), qty: +q, unit };
      }),
      steps,
      portions: 2,
      tile: i,
    };
  });
export const categories = [
  "Obst & Gemüse",
  "Backwaren",
  "Kühlregal",
  "Fleisch & Fisch",
  "Tiefkühl",
  "Trockenwaren",
  "Gewürze",
  "Getränke",
  "Badezimmer & Hygiene",
  "Waschmittel & Reinigung",
  "Haushaltswaren",
  "Sonstiges",
];
export const locations = [
  "Kühlschrank",
  "Gefrierschrank",
  "Vorratsschrank",
  "Bad",
  "Waschküche",
  "Keller",
];
export const aliases: Record<string, string> = {
  "paprika rot": "paprika",
  "rote paprika": "paprika",
  paprikaschote: "paprika",
  tomate: "tomaten",
  zwiebel: "zwiebeln",
  kartoffel: "kartoffeln",
  ei: "eier",
  gurke: "gurken",
  karotte: "karotten",
  möhren: "karotten",
  "penne rigate": "penne",
  knoblauchzehe: "knoblauch",
  pilze: "champignons",
  tomatoes: "tomaten",
  garlic: "knoblauch",
  "olive oil": "olivenöl",
  basil: "basilikum",
  onion: "zwiebeln",
  carrots: "karotten",
  zitrone: "zitronen",
  limette: "limetten",
  milch: "milch",
};
export const clean = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
export function key(s: string, extra: any = {}) {
  const k = clean(s);
  return (
    (Object.hasOwn(extra, k) ? extra[k]?.target : null) ||
    (Object.hasOwn(aliases, k) ? aliases[k] : k)
  );
}
export function category(k: string) {
  if (/^(zitronensaft|limettensaft|olivenöl|sesamöl|sojasauce|essig)$/.test(k))
    return "Öle & Würzmittel";
  if (/wasser|kaffee|saft|tee$|limonade/.test(k)) return "Getränke";
  if (/zahnseide|zahnpasta/.test(k)) return "Badezimmer & Hygiene";
  return categories[
    /tomat|salat|paprika|knoblauch|zwiebel|kartoff|gurke|karott|basilikum|pilz|champignon|zitr|apfel|äpfel|lauch|ingwer|limette|melone|zucchini|brokkoli|avocado|hokkaido/.test(
      k,
    )
      ? 0
      : /brot|brötchen|tortilla/.test(k)
        ? 1
        : /sahne|käse|milch|butter|joghurt|feta|gouda|cheddar|quark|mozzarella|halloumi|eier/.test(
              k,
            )
          ? 2
          : /lachs|hähnchen|fleisch|kabeljau/.test(k)
            ? 3
            : /gewürz|salz|pfeffer|chili|curry|zimt/.test(k)
              ? 6
              : /seife|toiletten|shampoo/.test(k)
                ? 8
                : /waschmittel|reiniger|spülmittel/.test(k)
                  ? 9
                  : /küchenrolle|folie/.test(k)
                    ? 10
                    : 5
  ];
}
export function date(d = new Date(), offset = 0) {
  const t = new Date(d);
  t.setDate(t.getDate() + offset);
  return [
    t.getFullYear(),
    String(t.getMonth() + 1).padStart(2, "0"),
    String(t.getDate()).padStart(2, "0"),
  ].join("-");
}
export function week(offset = 0, now = new Date()) {
  return Array.from({ length: 7 }, (_, i) =>
    date(now, offset * 7 + i - ((now.getDay() + 6) % 7)),
  );
}
export const fmt = (n: number) =>
  n.toLocaleString("de-DE", { maximumFractionDigits: 2 });
export function quantities(parts: Ingredient[]) {
  const totals = new Map<string, number>();
  for (const { qty, unit } of parts) {
    const u = unit.trim().toLowerCase(),
      k = ["kg", "g", "gramm", "kilogramm"].includes(u)
        ? "g"
        : ["l", "ml", "liter", "milliliter"].includes(u)
          ? "ml"
          : ["stk", "stk.", "stück"].includes(u)
            ? "Stück"
            : unit.trim();
    totals.set(
      k,
      (totals.get(k) || 0) +
        qty * (["kg", "l", "liter", "kilogramm"].includes(u) ? 1000 : 1),
    );
  }
  return [...totals].map(([u, n]) => fmt(n) + " " + u).join(" + ");
}
export function requirements(
  meals: { recipe: Recipe; portions: number }[],
  resolve = key,
) {
  const map = new Map<string, Ingredient[]>();
  for (const { recipe, portions } of meals)
    for (const ing of recipe.ingredients) {
      const k = resolve(ing.name);
      if (!map.has(k)) map.set(k, []);
      map.get(k)!.push({ ...ing, qty: (ing.qty * portions) / recipe.portions });
    }
  return map;
}
export function rank(
  all: Recipe[],
  stock: any,
  pref: any,
  star: any,
  recent: Set<string>,
  resolve = key,
) {
  const exclusions = (pref.exclude || "").split(",").map(clean).filter(Boolean);
  return all
    .filter(
      (r) =>
        (!pref.limit || r.minutes <= pref.limit) &&
        (!pref.diet ||
          pref.diet === "Alle" ||
          r.diet === pref.diet ||
          (pref.diet === "Vegetarisch" && r.diet === "Vegan")) &&
        !r.ingredients.some((x) =>
          exclusions.some((q) => resolve(x.name).includes(resolve(q))),
        ),
    )
    .map((r) => {
      const items = r.ingredients
        .map((x) => stock[resolve(x.name)])
        .filter((x) => x && x.status !== 2);
      const due = items.some(
        (x) =>
          x.expires && x.expires >= date() && x.expires <= date(new Date(), 3),
      );
      const score =
        (40 * items.length) / r.ingredients.length +
        (due ? 20 : 0) +
        (star[r.id] ? 15 : 0) +
        (recent.has(r.id) ? 0 : 15) +
        10 * Math.min(1, (pref.time || 25) / r.minutes);
      return { r, score };
    })
    .sort((a, b) => b.score - a.score)
    .map((x) => x.r);
}
export function fill(days: string[], entries: any, ranked: Recipe[]) {
  const used = new Set(
    days.filter((d) => entries[d]?.locked).map((d) => entries[d].id),
  );
  const out: any = {};
  for (const d of days) {
    if (entries[d]?.locked) {
      out[d] = entries[d];
      continue;
    }
    const r =
      ranked.find((r) => !used.has(r.id)) || ranked[used.size % ranked.length];
    if (r) {
      out[d] = { id: r.id, portions: 2 };
      used.add(r.id);
    }
  }
  return out;
}
