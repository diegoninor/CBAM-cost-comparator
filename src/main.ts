// Connects the form to the calculations and shows the results.

import { calculate, type Inputs } from "./calculate";
import { chartTableHtml, drawChart } from "./chart";
import { parseNumber } from "./parse-number";
import { COUNTRIES, PERIODS, type CountryId, type PeriodId } from "./regulatory-data";
import { costTableHtml, insightsHtml, sourcesHtml, stepsHtml, summaryHtml } from "./results";

const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const input = (id: string) => byId<HTMLInputElement>(id);
const country = byId<HTMLSelectElement>("country");
const period = byId<HTMLSelectElement>("period");

// Tonnes and EUR fields refuse "1,000", which could mean 1 or 1000
const TONNES_AND_EUR = ["quantity", "otherGoods", "price", "fee", "premium"];
const EMISSIONS = ["emissionsToday", "emissionsReduced", "adjustmentB", "adjustmentC"];
const NUMBER_FIELDS = [...TONNES_AND_EUR, ...EMISSIONS];

// --- Reading the form ---

let hasErrors = false;

function showError(id: string, message: string) {
  byId(`${id}-error`).textContent = message;
  input(id).setAttribute("aria-invalid", String(message !== ""));
  if (message) hasErrors = true;
}

function readNumber(id: string): number | null {
  const parsed = parseNumber(input(id).value, TONNES_AND_EUR.includes(id));
  showError(id, parsed.kind === "error" ? parsed.message : "");
  return parsed.kind === "number" ? parsed.value : null;
}

/** Returns the inputs, or a message that says what is missing. */
function readForm(): Inputs | string {
  hasErrors = false;
  const values = Object.fromEntries(NUMBER_FIELDS.map((id) => [id, readNumber(id)]));
  if (values.quantity === 0) showError("quantity", "Must be above 0.");

  if (hasErrors) return "Please correct the marked fields to see the results.";
  if (values.quantity === null) return "Enter the steel quantity to see the results.";
  if (values.price === null) return "Enter the certificate price to see the results.";

  return {
    country: country.value as CountryId,
    period: period.value as PeriodId,
    quantity: values.quantity,
    otherGoods: values.otherGoods ?? 0,
    price: values.price,
    emissionsToday: values.emissionsToday,
    fee: values.fee,
    emissionsReduced: values.emissionsReduced,
    premium: values.premium,
    adjustmentB: values.adjustmentB,
    adjustmentC: values.adjustmentC,
  };
}

// --- Certificate price ---

const prefilledPrice = () => PERIODS[period.value as PeriodId].price.value.toFixed(2);

function prefillPrice() {
  input("price").value = prefilledPrice();
}

function updatePriceHint() {
  const selected = PERIODS[period.value as PeriodId];
  const isPrefilled = input("price").value === prefilledPrice();
  const hint = byId("price-hint");
  hint.classList.toggle("estimate", isPrefilled && selected.priceIsEstimate);
  if (!isPrefilled) {
    hint.textContent = `Your own value for one certificate (1 tCO2e). Prefilled value: ${prefilledPrice()}.`;
  } else if (selected.priceIsEstimate) {
    hint.textContent = "Estimate, not official. Price of one certificate (1 tCO2e). You can change it.";
  } else {
    hint.textContent = `Price of one certificate (1 tCO2e) for ${selected.name}. You can change it.`;
  }
}

// --- Showing the results ---

function update() {
  updatePriceHint();
  const inputs = readForm();
  const ready = typeof inputs !== "string";
  byId("message").textContent = ready ? "" : inputs;
  byId("results").hidden = !ready;
  if (!ready) return;

  const results = calculate(inputs);
  byId("summary").innerHTML = summaryHtml(inputs, results);
  byId("cost-table").innerHTML = costTableHtml(inputs, results);
  byId("insights").innerHTML = insightsHtml(inputs, results);
  byId("steps").innerHTML = stepsHtml(inputs, results);
  byId("sources").innerHTML = sourcesHtml(inputs);
  byId("chart-table").innerHTML = chartTableHtml(inputs, results);
  drawChart(byId("chart"), inputs, results);
}

// --- Start ---

for (const [id, { name }] of Object.entries(COUNTRIES)) country.add(new Option(name, id));
for (const [id, { name }] of Object.entries(PERIODS)) period.add(new Option(name, id));

function resetForm() {
  for (const id of NUMBER_FIELDS) input(id).value = "";
  input("otherGoods").value = "0";
  country.value = "china";
  period.value = "2026-Q3";
  prefillPrice();
}

byId("form").addEventListener("input", (event) => {
  if (event.target === period) prefillPrice();
  update();
});
byId("form").addEventListener("submit", (event) => event.preventDefault());

byId("clear").addEventListener("click", () => {
  resetForm();
  update();
});

byId("load-example").addEventListener("click", () => {
  resetForm();
  input("quantity").value = "200";
  input("emissionsToday").value = "2.8";
  input("fee").value = "10000";
  input("emissionsReduced").value = "2.1";
  input("premium").value = "40";
  update();
});

window.addEventListener("resize", update);

resetForm();
update();
