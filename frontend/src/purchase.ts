import { clean, fmt, quantities, type Ingredient } from "./domain";

// Keep kitchen measures in the recipe. Only aggregate quantities useful at the shelf.
const staples =
  /^(zimt|salz|pfeffer|chili|curry|paprikapulver|muskat(nuss)?|oregano|kümmel|kreuzkümmel|backpulver|vanillezucker|sesam|knoblauch|zitronensaft|limettensaft|sojasauce|ketchup|senf|honig|basilikum|minze|petersilie|gemüsebrühe|brühe|zucker|.*öl|.*essig)$/;
export function purchase(k: string, parts: Ingredient[]) {
  const exact = quantities(parts);
  if (staples.test(k)) return { label: "", exact };
  let count = 0,
    g = 0,
    ml = 0;
  for (const { qty, unit } of parts) {
    switch (clean(unit).replace(/\.$/, "")) {
      case "stk":
      case "stück":
      case "st":
        count += qty;
        break;
      case "g":
      case "gramm":
        g += qty;
        break;
      case "kg":
      case "kilogramm":
        g += qty * 1000;
        break;
      case "ml":
      case "milliliter":
        ml += qty;
        break;
      case "liter":
      case "l":
        ml += qty * 1000;
        break;
    }
  }
  const labels: string[] = [];
  if (count > 1) labels.push(Math.ceil(count) + " Stück");
  if (g >= 50)
    labels.push(g >= 1000 ? fmt(g / 1000) + " kg" : Math.ceil(g) + " g");
  if (ml >= 100)
    labels.push(ml >= 1000 ? fmt(ml / 1000) + " l" : Math.ceil(ml) + " ml");
  return { label: labels.join(" + "), exact };
}
const symbols: [RegExp, string][] = [
  [/zitronen?saft|limettensaft/, "🍋"],
  [/milch|sahne|joghurt|quark/, "🥛"],
  [/käse|gouda|feta|cheddar|halloumi|mozzarella/, "🧀"],
  [/butter/, "🧈"],
  [/hähnchen|huhn/, "🍗"],
  [/hackfleisch|rind|steak/, "🥩"],
  [/lachs|fisch|kabeljau/, "🐟"],
  [/^ei(er)?$/, "🥚"],
  [/tomat|passata|ketchup/, "🍅"],
  [/knoblauch/, "🧄"],
  [/zwiebel/, "🧅"],
  [/kartoffel/, "🥔"],
  [/paprika/, "🫑"],
  [/gurke|zucchini/, "🥒"],
  [/reis/, "🍚"],
  [/nudel|penne|spaghetti/, "🍝"],
  [/apfel|äpfel/, "🍎"],
  [/banane/, "🍌"],
  [/erdbeer|beeren/, "🍓"],
  [/limette|zitrone/, "🍋"],
  [/avocado/, "🥑"],
  [/brot|brötchen/, "🍞"],
  [/tortilla|wrap/, "🌯"],
  [/waschmittel|reiniger|spülmittel|shampoo/, "🧴"],
  [/seife/, "🧼"],
  [/papier|küchenrolle/, "🧻"],
  [/öl|essig|sauce/, "🫗"],
  [/oliven/, "🫒"],
  [/karott/, "🥕"],
  [/champignon|pilz/, "🍄"],
  [/brokkoli/, "🥦"],
  [/salat|spinat|lauch/, "🥬"],
  [/basilikum|minze/, "🌿"],
  [/mais/, "🌽"],
  [/bohnen|kichererb/, "🫘"],
  [/kaffee/, "☕"],
  [/wasser/, "💧"],
  [/mehl/, "🌾"],
  [/salz|pfeffer|curry/, "🧂"],
  [/chili/, "🌶️"],
  [/melone/, "🍉"],
  [/pizza/, "🍕"],
  [/müll/, "🗑️"],
  [/zahn/, "🪥"],
];
export const symbol = (k: string) =>
  symbols.find(([re]) => re.test(k))?.[1] || "🛍️";
