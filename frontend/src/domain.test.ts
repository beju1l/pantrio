import { it, expect } from "vitest";
import {
  recipes,
  fill,
  key,
  rank,
  week,
  quantities,
  requirements,
} from "./domain";
it("40 vollständige Rezepte", () => {
  expect(recipes.length).toBeGreaterThanOrEqual(40);
  for (const r of recipes) {
    expect(r.steps.length).toBeGreaterThan(1);
    expect(r.ingredients.every((i) => i.qty > 0 && i.name && i.unit)).toBe(
      true,
    );
  }
});
it("konvertiert Einheiten und bündelt Aliase", () => {
  expect(
    quantities([
      { name: "Hack", unit: "kg", qty: 0.25 },
      { name: "Hack", unit: "g", qty: 300 },
    ]),
  ).toBe("550 g");
  expect(key("Paprika rot")).toEqual(key("Rote Paprika"));
  expect(
    requirements([{ recipe: recipes[0], portions: 4 }]).get("penne")![0].qty,
  ).toBe(500);
});
it("fixiert, filtert und vermeidet Wiederholungen", () => {
  const days = week(),
    e = { [days[3]]: { id: "out", locked: true } },
    all = rank(
      recipes,
      {},
      { diet: "Vegan", exclude: "Paprika", limit: 35 },
      {},
      new Set(),
    );
  expect(
    all.every(
      (r) =>
        r.diet === "Vegan" &&
        r.minutes <= 35 &&
        !r.ingredients.some((x) => x.name === "Paprika"),
    ),
  ).toBe(true);
  const plan = fill(days, e, all);
  expect(plan[days[3]].id).toBe("out");
  expect(new Set(Object.values<any>(plan).map((x) => x.id)).size).toBe(7);
});
