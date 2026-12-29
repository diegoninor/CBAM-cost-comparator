// Turns calculation results into HTML text. No calculations of its own, except
// simple differences between two totals.

import type { Inputs, OptionId, Results, TippingPoint } from "./calculate";
import { eur, eurExact, num3, num4, percent, tonnes } from "./format";
import {
  BENCHMARK,
  CORRECTION_FACTOR,
  COUNTRIES,
  EXEMPTION_LIMIT,
  PERIODS,
  YEARS,
  type RegulatoryValue,
} from "./regulatory-data";

export const OPTION_NAMES: Record<OptionId, string> = {
  A: "Standard factor",
  B: "Verified data",
  C: "Lower-carbon steel",
};

const optionLabel = (id: OptionId) =>
  `<span class="key key-${id}"></span>${id}. ${OPTION_NAMES[id]}`;

// --- 1. Cheapest option ---

export function summaryHtml(input: Inputs, r: Results): string {
  const best = r.ranked[0];
  const second = r.ranked[1];
  const costA = r.options[0].total;

  let comparison: string;
  if (!second) {
    comparison =
      "Only option A can be calculated so far. Enter the supplier's emissions today and the fee to add B. Enter the reduced emissions, the fee and the green premium to add C.";
  } else if (best.id === "A") {
    const extra = second.total - best.total;
    comparison =
      extra > 0
        ? `No saving available: the next option, ${second.id}, costs ${eur(extra)} more.`
        : `Option ${second.id} costs the same.`;
  } else {
    const saving = costA - best.total;
    comparison = `Saves <strong>${eur(saving)}</strong> per year compared with A (${percent(saving / costA)}).`;
  }

  const notice = r.exempt
    ? `<div class="notice"><strong>Exempt: no certificates needed.</strong>
       Your CBAM goods total ${tonnes(input.quantity + input.otherGoods)}, which is not above the
       ${EXEMPTION_LIMIT.value} t limit. A verification fee or green premium would only add cost.</div>`
    : "";

  return `${notice}
    <div class="best best-${best.id}">
      <p class="best-label">${second ? "Cheapest option" : "Option available"} for ${tonnes(input.quantity)}</p>
      <h2>${best.id}. ${OPTION_NAMES[best.id]}</h2>
      <p class="best-total">${eur(best.total)} <small>per year</small></p>
      <p>${comparison}</p>
    </div>`;
}

// --- 2. Cost table, cheapest first ---

export function costTableHtml(input: Inputs, r: Results): string {
  const rows = r.ranked
    .map(
      (o) => `<tr>
        <th scope="row">${optionLabel(o.id)}</th>
        <td>${num3(o.certificates)}</td>
        <td>${eurExact(o.perTonne)}</td>
        <td>${eur(o.total)}</td>
      </tr>`,
    )
    .join("");

  const usesStandardAdjustment =
    ((input.emissionsToday !== null || r.maxEmissions !== null) && input.adjustmentB === null) ||
    (input.emissionsReduced !== null && input.adjustmentC === null);
  const note = usesStandardAdjustment
    ? `<p class="note">Simplified: verified data uses a different benchmark (Column A) plus precursors. Enter the supplier's own adjustment for a better result.</p>`
    : "";

  return `<h2>Costs</h2>
    <div class="scroll"><table>
      <thead><tr>
        <th scope="col">Option</th>
        <th scope="col">Certificates per tonne</th>
        <th scope="col">Cost per tonne</th>
        <th scope="col">Total per year</th>
      </tr></thead>
      <tbody>${rows}</tbody>
    </table></div>${note}`;
}

// --- 3 to 5. Tipping points, maximum premium, maximum emissions ---

function insight(title: string, value: string, explanation: string): string {
  return `<div class="insight"><h3>${title}</h3><p class="value">${value}</p><p>${explanation}</p></div>`;
}

function tippingHtml(id: OptionId, point: TippingPoint, r: Results): string {
  const title = `Tipping point, ${id} vs A`;
  if (point.kind === "never") {
    return insight(title, "Never pays off", `Per tonne, ${id} costs the same as A or more, so no quantity earns back the fee.`);
  }
  if (point.insideExemptRange) {
    return insight(
      title,
      tonnes(point.tonnes),
      `This is inside the exempt range. Up to ${tonnes(r.exemptUpTo)} of this steel no certificates are needed and A costs nothing. ${id} pays off only above that quantity.`,
    );
  }
  if (point.tonnes === 0) {
    return insight(title, "From the first tonne", `There is no fee to earn back.`);
  }
  return insight(title, tonnes(point.tonnes), `Above this yearly quantity, ${id} costs less than A.`);
}

export function insightsHtml(input: Inputs, r: Results): string {
  if (r.exempt) return "";
  const items: string[] = [];

  if (r.tippingB) items.push(tippingHtml("B", r.tippingB, r));
  if (r.tippingC) items.push(tippingHtml("C", r.tippingC, r));

  if (r.maxPremium !== null) {
    let explanation = "Above this premium, C costs more than B.";
    if (r.maxPremium <= 0) {
      explanation = "C saves no certificate cost compared with B, so no premium is justified.";
    } else if (input.premium !== null) {
      const position =
        input.premium < r.maxPremium ? "below" : input.premium > r.maxPremium ? "above" : "equal to";
      explanation += ` Your premium of ${eurExact(input.premium)} is ${position} it.`;
    }
    items.push(insight("Maximum green premium, C vs B", `${eurExact(r.maxPremium)}/t`, explanation));
  }

  if (r.maxEmissions) {
    const title = "Highest supplier emissions for B";
    items.push(
      r.maxEmissions.kind === "value"
        ? insight(title, `${num3(r.maxEmissions.emissions)} tCO2e/t`, "Verification pays off if the supplier's real emissions are below this value.")
        : insight(title, "Cannot pay off at this quantity", "The fee is higher than everything option A costs."),
    );
  }

  return items.length ? `<h2>When does it pay off?</h2><div class="insights">${items.join("")}</div>` : "";
}

// --- 7. How this was calculated ---

export function stepsHtml(input: Inputs, r: Results): string {
  const { quantity: Q, otherGoods, price: P, fee, premium } = input;
  const country = COUNTRIES[input.country];
  const year = YEARS[PERIODS[input.period].year];
  const get = (id: OptionId) => r.options.find((o) => o.id === id);
  const [a, b, c] = [get("A")!, get("B"), get("C")];
  const total = Q + otherGoods;
  const steps: [string, string][] = [];

  steps.push([
    "Exemption check",
    `${num4(Q)} t + ${num4(otherGoods)} t = ${num4(total)} t, which is ${r.exempt ? "not above" : "above"} ${EXEMPTION_LIMIT.value} t: <strong>${r.exempt ? "exempt" : "not exempt"}</strong>`,
  ]);
  steps.push([
    `Default value with mark-up (${country.name})`,
    `${num4(country.defaultValue.value)} × (1 + ${percent(year.markup.value)}) = ${num4(r.defaultWithMarkup)} tCO2e/t`,
  ]);
  steps.push([
    "Standard free allocation adjustment",
    `${num4(BENCHMARK.value)} × ${num4(year.cbamFactor.value)} × ${num4(CORRECTION_FACTOR.value)} = ${num4(r.adjDefault)} tCO2e/t`,
  ]);

  const certificateStep = (id: OptionId, emissions: number, adjustment: number, own: boolean, result: number) =>
    steps.push([
      `Certificates per tonne, ${id}`,
      `max(0, ${num4(emissions)} − ${num4(adjustment)}${own ? " (supplier's own)" : ""}) = ${num4(result)}`,
    ]);
  certificateStep("A", r.defaultWithMarkup, r.adjDefault, false, a.certificatesIfNotExempt);
  if (b) certificateStep("B", input.emissionsToday!, r.adjB, input.adjustmentB !== null, b.certificatesIfNotExempt);
  if (c) certificateStep("C", input.emissionsReduced!, r.adjC, input.adjustmentC !== null, c.certificatesIfNotExempt);
  if (r.exempt) steps.push(["Exemption applied", "Certificates per tonne are set to 0 for every option."]);

  steps.push(["Total cost, A", `${num4(Q)} × ${num4(a.certificates)} × ${num4(P)} = <strong>${eur(a.total)}</strong>`]);
  if (b) {
    steps.push([
      "Total cost, B",
      `${num4(Q)} × ${num4(b.certificates)} × ${num4(P)} + ${num4(fee!)} = <strong>${eur(b.total)}</strong>`,
    ]);
  }
  if (c) {
    steps.push([
      "Total cost, C",
      `${num4(Q)} × (${num4(c.certificates)} × ${num4(P)} + ${num4(premium!)}) + ${num4(fee!)} = <strong>${eur(c.total)}</strong>`,
    ]);
  }

  if (!r.exempt) {
    const tippingText = (point: TippingPoint) =>
      point.kind === "never" ? "divisor is 0 or negative: never pays off" : tonnes(point.tonnes);
    if (b && r.tippingB) {
      steps.push([
        "Tipping point, B vs A",
        `${num4(fee!)} ÷ ((${num4(a.certificates)} − ${num4(b.certificates)}) × ${num4(P)}) → ${tippingText(r.tippingB)}`,
      ]);
    }
    if (c && r.tippingC) {
      steps.push([
        "Tipping point, C vs A",
        `${num4(fee!)} ÷ ((${num4(a.certificates)} − ${num4(c.certificates)}) × ${num4(P)} − ${num4(premium!)}) → ${tippingText(r.tippingC)}`,
      ]);
    }
    if (r.maxPremium !== null) {
      steps.push([
        "Maximum green premium",
        `(max(0, ${num4(input.emissionsToday!)} − ${num4(r.adjB)}) − max(0, ${num4(input.emissionsReduced!)} − ${num4(r.adjC)})) × ${num4(P)} = ${eurExact(r.maxPremium)} per tonne`,
      ]);
    }
    if (r.maxEmissions) {
      const formula = `${num4(a.certificates)} − ${num4(fee!)} ÷ (${num4(P)} × ${num4(Q)})`;
      steps.push([
        "Highest supplier emissions for B",
        r.maxEmissions.kind === "value"
          ? `${formula} + ${num4(r.adjB)} = ${num3(r.maxEmissions.emissions)} tCO2e/t`
          : `${formula} is negative: cannot pay off at this quantity`,
      ]);
    }
  }

  const list = steps.map(([title, text]) => `<li><h3>${title}</h3><p>${text}</p></li>`).join("");
  return `<ol class="steps">${list}</ol><p class="note">Numbers are rounded for display only.</p>`;
}

// --- Regulatory data used ---

export function sourcesHtml(input: Inputs): string {
  const period = PERIODS[input.period];
  const year = YEARS[period.year];
  const values: RegulatoryValue[] = [
    COUNTRIES[input.country].defaultValue,
    year.markup,
    BENCHMARK,
    year.cbamFactor,
    CORRECTION_FACTOR,
    period.price,
    EXEMPTION_LIMIT,
  ];
  const rows = values
    .map(
      (v) => `<tr><th scope="row">${v.label}</th><td>${num4(v.value)} ${v.unit}</td>
        <td class="text">${v.source}</td><td class="text">${v.status}</td><td class="text date">${v.date}</td></tr>`,
    )
    .join("");
  return `<table class="sources">
      <thead><tr><th scope="col">Value</th><th scope="col">Figure</th><th scope="col" class="text">Source</th>
      <th scope="col" class="text">Status</th><th scope="col" class="text">Entered in app</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <p class="note">The table shows the prefilled price, even if you typed your own.</p>`;
}
