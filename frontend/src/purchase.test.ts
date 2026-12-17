import { it, expect } from "vitest";
import { purchase } from "./purchase";
it("zeigt keine Kochmaße im Supermarkt", () => {
  for (const [name, unit] of [
    ["zitronensaft", "EL"],
    ["zimt", "TL"],
    ["honig", "EL"],
    ["knoblauch", "Zehen"],
    ["salz", "Prise"],
    ["brot", "Scheiben"],
    ["sesam", "TL"],
  ]) {
    const result = purchase(name, [{ name, qty: 1, unit }]);
    expect(result.label).toBe("");
    expect(result.exact).toBe("1 " + unit);
  }
});
it("summiert vor Rundung und lässt ganze Einzelstücke ohne Zahl", () => {
  expect(
    purchase("paprika", [{ name: "Paprika", qty: 1, unit: "Stück" }]).label,
  ).toBe("");
  expect(
    purchase("paprika", [
      { name: "Paprika", qty: 1.5, unit: "Stück" },
      { name: "Paprika", qty: 1.5, unit: "Stück" },
    ]).label,
  ).toBe("3 Stück");
  expect(
    purchase("hackfleisch", [
      { name: "Hackfleisch", qty: 0.2, unit: "kg" },
      { name: "Hackfleisch", qty: 300, unit: "g" },
    ]).label,
  ).toBe("500 g");
});
