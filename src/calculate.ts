// All calculations. Pure functions only: no page access, no rounding.
// null means "the user left this field blank". 0 is a real value.

import {
  BENCHMARK,
  CORRECTION_FACTOR,
  COUNTRIES,
  EXEMPTION_LIMIT,
  PERIODS,
  YEARS,
  type CountryId,
  type PeriodId,
} from "./regulatory-data";

export interface Inputs {
  country: CountryId;
  period: PeriodId;
  quantity: number; // Q, tonnes per year
  otherGoods: number; // other CBAM goods, tonnes per year
  price: number; // P, EUR per certificate
  emissionsToday: number | null; // tCO2e/t
  fee: number | null; // F, EUR per year
  emissionsReduced: number | null; // tCO2e/t
  premium: number | null; // G, EUR per tonne of steel
  adjustmentB: number | null; // supplier's own adjustment, tCO2e/t
  adjustmentC: number | null;
}

export type OptionId = "A" | "B" | "C";

export interface Option {
  id: OptionId;
  certificates: number; // per tonne, 0 if exempt
  certificatesIfNotExempt: number; // per tonne, used for tipping points
  total: number; // EUR per year
  perTonne: number; // EUR per tonne of steel
}

export type TippingPoint =
  | { kind: "never" }
  | { kind: "tonnes"; tonnes: number; insideExemptRange: boolean };

export type MaxEmissions = { kind: "cannotPayOff" } | { kind: "value"; emissions: number };

export interface Results {
  exempt: boolean;
  exemptUpTo: number; // the exemption applies while Q is at or below this
  defaultWithMarkup: number;
  adjDefault: number;
  adjB: number;
  adjC: number;
  options: Option[]; // available options, in the order A, B, C
  ranked: Option[]; // the same options, cheapest first
  tippingB: TippingPoint | null; // null = B not available
  tippingC: TippingPoint | null;
  maxPremium: number | null; // EUR per tonne; null = not enough inputs
  maxEmissions: MaxEmissions | null;
}

export function isExempt(quantity: number, otherGoods: number): boolean {
  return quantity + otherGoods <= EXEMPTION_LIMIT.value;
}

/** Certificates needed per tonne of steel. Never below 0. */
export function certificatesPerTonne(emissions: number, adjustment: number): number {
  return Math.max(0, emissions - adjustment);
}

/** Total yearly cost in EUR. Use fee = 0 and premium = 0 for option A. */
export function totalCost(
  quantity: number,
  certificates: number,
  price: number,
  premium: number,
  fee: number,
): number {
  return quantity * (certificates * price + premium) + fee;
}

/** Quantity from which paying the yearly fee is worth it, compared with A. */
export function tippingPoint(
  fee: number,
  savingPerTonne: number,
  otherGoods: number,
): TippingPoint {
  // A tiny tolerance, because computers cannot store most decimals exactly.
  if (savingPerTonne <= 1e-9) return { kind: "never" };
  const tonnes = fee / savingPerTonne;
  return { kind: "tonnes", tonnes, insideExemptRange: isExempt(tonnes, otherGoods) };
}

/** Highest supplier emissions at which verification still pays off. */
export function maxSupplierEmissions(
  certA: number,
  fee: number,
  price: number,
  quantity: number,
  adjB: number,
): MaxEmissions {
  // With a fee of 0 there is nothing to earn back (this also avoids 0 / 0).
  const feeInCertificates = fee === 0 ? 0 : fee / (price * quantity);
  const certificatesLeft = certA - feeInCertificates;
  if (certificatesLeft < 0) return { kind: "cannotPayOff" };
  return { kind: "value", emissions: certificatesLeft + adjB };
}

export function calculate(input: Inputs): Results {
  const { quantity: Q, otherGoods, price: P, fee: F, premium: G } = input;
  const { emissionsToday, emissionsReduced } = input;
  const year = YEARS[PERIODS[input.period].year];

  const defaultWithMarkup =
    COUNTRIES[input.country].defaultValue.value * (1 + year.markup.value);
  const adjDefault = BENCHMARK.value * year.cbamFactor.value * CORRECTION_FACTOR.value;
  const adjB = input.adjustmentB ?? adjDefault;
  const adjC = input.adjustmentC ?? adjDefault;
  const exempt = isExempt(Q, otherGoods);

  function makeOption(id: OptionId, cert: number, premium: number, fee: number): Option {
    const certificates = exempt ? 0 : cert;
    const total = totalCost(Q, certificates, P, premium, fee);
    return { id, certificates, certificatesIfNotExempt: cert, total, perTonne: total / Q };
  }

  const certA = certificatesPerTonne(defaultWithMarkup, adjDefault);
  const options = [makeOption("A", certA, 0, 0)];
  let tippingB: TippingPoint | null = null;
  let tippingC: TippingPoint | null = null;
  let maxPremium: number | null = null;
  let maxEmissions: MaxEmissions | null = null;

  if (emissionsToday !== null && F !== null) {
    const certB = certificatesPerTonne(emissionsToday, adjB);
    options.push(makeOption("B", certB, 0, F));
    tippingB = tippingPoint(F, (certA - certB) * P, otherGoods);
  }

  if (emissionsReduced !== null && F !== null && G !== null) {
    const certC = certificatesPerTonne(emissionsReduced, adjC);
    options.push(makeOption("C", certC, G, F));
    tippingC = tippingPoint(F, (certA - certC) * P - G, otherGoods);
  }

  if (emissionsToday !== null && emissionsReduced !== null) {
    const certB = certificatesPerTonne(emissionsToday, adjB);
    const certC = certificatesPerTonne(emissionsReduced, adjC);
    maxPremium = (certB - certC) * P;
  }

  if (emissionsToday === null && F !== null) {
    maxEmissions = maxSupplierEmissions(certA, F, P, Q, adjB);
  }

  return {
    exempt,
    exemptUpTo: Math.max(0, EXEMPTION_LIMIT.value - otherGoods),
    defaultWithMarkup,
    adjDefault,
    adjB,
    adjC,
    options,
    // sort() keeps the order A, B, C when costs are equal
    ranked: [...options].sort((x, y) => x.total - y.total),
    tippingB,
    tippingC,
    maxPremium,
    maxEmissions,
  };
}
