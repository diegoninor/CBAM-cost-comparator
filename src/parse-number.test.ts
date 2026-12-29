import { expect, it } from "vitest";
import { parseNumber } from "./parse-number";

it("reads a point or a comma as the decimal sign", () => {
  expect(parseNumber("2.8", false)).toEqual({ kind: "number", value: 2.8 });
  expect(parseNumber(" 2,8 ", false)).toEqual({ kind: "number", value: 2.8 });
  expect(parseNumber("82,32", true)).toEqual({ kind: "number", value: 82.32 });
});

it("keeps blank and 0 apart", () => {
  expect(parseNumber("  ", true)).toEqual({ kind: "blank" });
  expect(parseNumber("0", true)).toEqual({ kind: "number", value: 0 });
});

it("refuses unclear thousands only where asked", () => {
  expect(parseNumber("1,000", true).kind).toBe("error");
  expect(parseNumber("10.000", true).kind).toBe("error");
  expect(parseNumber("2.118", false)).toEqual({ kind: "number", value: 2.118 });
  expect(parseNumber("0.125", true)).toEqual({ kind: "number", value: 0.125 });
});

it("refuses negative numbers and text", () => {
  for (const text of ["-5", "abc", "1.000,50", "1e3"]) {
    expect(parseNumber(text, true).kind).toBe("error");
  }
});
