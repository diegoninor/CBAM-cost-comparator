// ALL regulatory values live in this file. To update a value, change it here
// and update its source, date and status. Nothing else needs to change.
//
// "date" is the day the value was entered in this app, NOT its publication date.

export interface RegulatoryValue {
  label: string;
  value: number;
  unit: string;
  source: string;
  date: string;
  status: string;
}

const ENTERED = "2026-12-29";

const SOURCE_DEFAULTS = "Reg. (EU) 2025/2621 as corrected by 2026/1740";
const SOURCE_BENCHMARK = "Reg. (EU) 2025/2620";
const SOURCE_MISSING = "Source not provided";

const SECONDARY = "Secondary source, to be verified";
const TO_VERIFY = "To be verified";
const ESTIMATE = "Estimate, not official";

export const PRODUCT = "Hot-rolled steel, CN 7208";

// --- Default values by country, before mark-up ---

export type CountryId = "china" | "india" | "southKorea" | "turkiye";

function defaultValue(country: string, value: number): RegulatoryValue {
  return {
    label: `Default value, ${country}`,
    value,
    unit: "tCO2e/t",
    source: SOURCE_DEFAULTS,
    date: ENTERED,
    status: SECONDARY,
  };
}

export const COUNTRIES: Record<CountryId, { name: string; defaultValue: RegulatoryValue }> = {
  china: { name: "China", defaultValue: defaultValue("China", 3.187) },
  india: { name: "India", defaultValue: defaultValue("India", 4.28) },
  southKorea: { name: "South Korea", defaultValue: defaultValue("South Korea", 2.118) },
  turkiye: { name: "Türkiye", defaultValue: defaultValue("Türkiye", 2.428) },
};

// --- Values that are the same for all four countries ---

export const BENCHMARK: RegulatoryValue = {
  label: "Benchmark, Column B, route C (BF/BOF)",
  value: 1.37,
  unit: "tCO2e/t",
  source: SOURCE_BENCHMARK,
  date: ENTERED,
  status: SECONDARY,
};

export const CORRECTION_FACTOR: RegulatoryValue = {
  label: "Cross-sectoral correction factor",
  value: 1,
  unit: "",
  source: SOURCE_MISSING,
  date: ENTERED,
  status: TO_VERIFY,
};

export const EXEMPTION_LIMIT: RegulatoryValue = {
  label: "Exemption limit, all CBAM goods per year",
  value: 50,
  unit: "t",
  source: SOURCE_MISSING,
  date: ENTERED,
  status: TO_VERIFY,
};

// --- Values that depend on the import year ---

function markup(year: number, value: number): RegulatoryValue {
  return {
    label: `Mark-up on default values, ${year}`,
    value,
    unit: "",
    source: SOURCE_DEFAULTS,
    date: ENTERED,
    status: TO_VERIFY,
  };
}

function cbamFactor(year: number, value: number): RegulatoryValue {
  return {
    label: `CBAM factor, ${year}`,
    value,
    unit: "",
    source: SOURCE_MISSING,
    date: ENTERED,
    status: TO_VERIFY,
  };
}

export const YEARS = {
  2026: { markup: markup(2026, 0.1), cbamFactor: cbamFactor(2026, 0.975) },
  2027: { markup: markup(2027, 0.2), cbamFactor: cbamFactor(2027, 0.95) },
};

// --- Import periods and their certificate price ---

export type PeriodId = "2026-Q1" | "2026-Q2" | "2026-Q3" | "2026-Q4" | "2027";

function price(period: string, value: number, isEstimate: boolean): RegulatoryValue {
  return {
    label: `Certificate price, ${period}`,
    value,
    unit: "EUR",
    source: isEstimate ? "Q3 2026 price carried forward" : SOURCE_MISSING,
    date: ENTERED,
    status: isEstimate ? ESTIMATE : TO_VERIFY,
  };
}

interface Period {
  name: string;
  year: 2026 | 2027;
  priceIsEstimate: boolean;
  price: RegulatoryValue;
}

function period(name: string, year: 2026 | 2027, value: number, priceIsEstimate: boolean): Period {
  return { name, year, priceIsEstimate, price: price(name, value, priceIsEstimate) };
}

export const PERIODS: Record<PeriodId, Period> = {
  "2026-Q1": period("Q1 2026", 2026, 75.36, false),
  "2026-Q2": period("Q2 2026", 2026, 75.28, false),
  "2026-Q3": period("Q3 2026", 2026, 82.32, false),
  "2026-Q4": period("Q4 2026", 2026, 82.32, true),
  "2027": period("2027", 2027, 82.32, true),
};
