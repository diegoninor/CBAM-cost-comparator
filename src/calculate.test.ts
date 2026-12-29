import { describe, expect, it } from "vitest";
import { calculate, type Inputs, type OptionId, type Results, type TippingPoint } from "./calculate";

const base: Inputs = {
  country: "china",
  period: "2026-Q3",
  quantity: 200,
  otherGoods: 0,
  price: 82.32,
  emissionsToday: 2.8,
  fee: 10000,
  emissionsReduced: 2.1,
  premium: 40,
  adjustmentB: null,
  adjustmentC: null,
};

const run = (changes: Partial<Inputs> = {}) => calculate({ ...base, ...changes });

function option(results: Results, id: OptionId) {
  const found = results.options.find((o) => o.id === id);
  if (!found) throw new Error(`Option ${id} is not available`);
  return found;
}

function expectWithin(actual: number, expected: number, tolerance: number) {
  expect(Math.abs(actual - expected), `got ${actual}, expected ${expected}`).toBeLessThanOrEqual(
    tolerance,
  );
}

function tonnes(point: TippingPoint | null): number {
  if (point?.kind !== "tonnes") throw new Error("No tipping point in tonnes");
  return point.tonnes;
}

// Tolerances from the specification
const EUR = 1;
const PER_TONNE = 0.01;
const TONNES = 0.5;

describe("specified test cases", () => {
  it("1. base case", () => {
    const r = run();
    expectWithin(option(r, "A").total, 35726, EUR);
    expectWithin(option(r, "B").total, 34107, EUR);
    expectWithin(option(r, "C").total, 30583, EUR);
    expectWithin(tonnes(r.tippingB), 172.1, TONNES);
    expectWithin(tonnes(r.tippingC), 132.1, TONNES);
    expectWithin(r.maxPremium!, 57.62, PER_TONNE);
    expect(r.ranked.map((o) => o.id)).toEqual(["C", "B", "A"]);
  });

  it("2. A per tonne for the other countries", () => {
    expectWithin(option(run({ country: "turkiye" }), "A").perTonne, 109.9, PER_TONNE);
    expectWithin(option(run({ country: "india" }), "A").perTonne, 277.6, PER_TONNE);
    expectWithin(option(run({ country: "southKorea" }), "A").perTonne, 81.83, PER_TONNE);
  });

  it("3. China in 2027", () => {
    expectWithin(option(run({ period: "2027" }), "A").perTonne, 207.69, PER_TONNE);
  });

  it("4. Q = 40 is exempt", () => {
    const r = run({ quantity: 40 });
    expect(r.exempt).toBe(true);
    expectWithin(option(r, "A").total, 0, EUR);
    expectWithin(option(r, "B").total, 10000, EUR);
    expectWithin(option(r, "C").total, 11600, EUR);
  });

  it("5. Q = 40 with 20 t of other goods is not exempt", () => {
    expect(run({ quantity: 40, otherGoods: 20 }).exempt).toBe(false);
  });

  it("6. today = 3.6: B never pays off", () => {
    expect(run({ emissionsToday: 3.6 }).tippingB).toEqual({ kind: "never" });
  });

  it("7. today blank, Q = 500: maximum supplier emissions", () => {
    const r = run({ emissionsToday: null, quantity: 500 });
    if (r.maxEmissions?.kind !== "value") throw new Error("Expected a value");
    expectWithin(r.maxEmissions.emissions, 3.263, PER_TONNE);
  });
});

describe("edge cases", () => {
  it("exempts exactly 50 t in total, but not more", () => {
    expect(run({ quantity: 50 }).exempt).toBe(true);
    expect(run({ quantity: 30, otherGoods: 20 }).exempt).toBe(true);
    expect(run({ quantity: 50.1 }).exempt).toBe(false);
  });

  it("treats a fee and premium of 0 as entered", () => {
    const r = run({ fee: 0, premium: 0 });
    expect(r.options.map((o) => o.id)).toEqual(["A", "B", "C"]);
    expect(tonnes(r.tippingB)).toBe(0);
  });

  it("hides options with missing inputs", () => {
    const ids = (changes: Partial<Inputs>) => run(changes).options.map((o) => o.id);
    expect(ids({ fee: null })).toEqual(["A"]);
    expect(ids({ premium: null })).toEqual(["A", "B"]);
    expect(ids({ emissionsReduced: null })).toEqual(["A", "B"]);
    expect(ids({ emissionsToday: null })).toEqual(["A", "C"]);
  });

  it("uses the supplier's own adjustment separately for B and C", () => {
    const normal = run();
    const ownB = run({ adjustmentB: 1.5 });
    expect(option(ownB, "B").certificates).toBeCloseTo(1.3);
    expect(option(ownB, "C").certificates).toBe(option(normal, "C").certificates);
    expect(option(ownB, "A").certificates).toBe(option(normal, "A").certificates);
    const ownC = run({ adjustmentC: 1.5 });
    expect(option(ownC, "C").certificates).toBeCloseTo(0.6);
    expect(option(ownC, "B").certificates).toBe(option(normal, "B").certificates);
  });

  it("accepts an own adjustment of 0", () => {
    expect(option(run({ adjustmentB: 0 }), "B").certificates).toBeCloseTo(2.8);
  });

  it("never goes below 0 certificates", () => {
    expect(option(run({ emissionsToday: 0.5 }), "B").certificates).toBe(0);
  });

  it("flags a tipping point inside the exempt range", () => {
    // 1000 / 58.09 = 17.2 t, below the 50 t limit
    expect(run({ fee: 1000 }).tippingB).toMatchObject({ insideExemptRange: true });
    expect(run({ fee: 1000, otherGoods: 50 }).tippingB).toMatchObject({ insideExemptRange: false });
  });

  it("says verification cannot pay off at a small quantity", () => {
    // The fee of 10000 EUR needs about 56 t to be earned back
    const kind = (quantity: number) => run({ emissionsToday: null, quantity }).maxEmissions?.kind;
    expect(kind(55)).toBe("cannotPayOff");
    expect(kind(57)).toBe("value");
  });

  it("gives no invalid numbers when the price is 0", () => {
    const r = run({ price: 0 });
    expect(r.tippingB).toEqual({ kind: "never" });
    expect(r.options.every((o) => Number.isFinite(o.total))).toBe(true);
    const blank = { price: 0, emissionsToday: null };
    expect(run(blank).maxEmissions).toEqual({ kind: "cannotPayOff" });
    expect(run({ ...blank, fee: 0 }).maxEmissions?.kind).toBe("value");
  });

  it("prefers the simpler option when costs are equal", () => {
    expect(run({ quantity: 40, fee: 0, premium: 0 }).ranked.map((o) => o.id)).toEqual(["A", "B", "C"]);
  });
});
