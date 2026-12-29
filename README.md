# CBAM Cost Comparator – Steel

## Purpose

An importer in Germany buys hot-rolled steel (CN 7208) from one supplier outside the EU.
This app shows which option costs least for the planned yearly quantity:

- **A. Standard factor:** EU default value plus mark-up
- **B. Verified data:** the supplier's real emissions, plus a yearly verification fee
- **C. Lower-carbon steel:** the supplier's reduced emissions, plus the fee and a green premium per tonne

It is written for carbon specialists at manufacturing companies. It runs entirely in the
browser: no login, no server, and nothing you type is sent anywhere.

**Estimate for decision support. Not legal or tax advice.**

## Run it

You need [Node.js](https://nodejs.org). In this folder:

```
npm install      # once
npm run dev      # start the app; open the address it prints
npm test         # run the tests
npm run build    # create the static site in dist/
```

"Load example" in the app fills in the base case from the tests.

## Where things are

| File | What it does |
|---|---|
| `src/regulatory-data.ts` | All regulatory values. **Update values here.** |
| `src/calculate.ts` | All formulas |
| `src/calculate.test.ts` | Tests with expected results |
| `src/parse-number.ts` | Reads typed numbers (`2.8` and `2,8`) |
| `src/results.ts`, `src/chart.ts`, `src/format.ts` | Results text, chart, rounding |
| `src/main.ts`, `index.html`, `src/style.css` | Form and page |

## Formulas

Q = tonnes per year, P = certificate price, F = verification fee per year, G = green premium per tonne.

```
exempt       = Q + other CBAM goods <= 50
adj_default  = benchmark × cbam_factor × correction_factor
adj_B, adj_C = supplier's own figure if entered, otherwise adj_default

cert_A = max(0, default × (1 + markup) − adj_default)
cert_B = max(0, emissions_today − adj_B)
cert_C = max(0, emissions_reduced − adj_C)
If exempt, all three are 0.

cost_A = Q × cert_A × P
cost_B = Q × cert_B × P + F
cost_C = Q × (cert_C × P + G) + F
```

Tipping points and limits use the certificates without the exemption:

```
B vs A                  = F / ((cert_A − cert_B) × P)
C vs A                  = F / ((cert_A − cert_C) × P − G)
Maximum green premium   = (cert_B − cert_C) × P
Maximum emissions for B = cert_A − F / (P × Q) + adj_B
```

- If a tipping point's divisor is 0 or negative, the option never pays off.
- If `cert_A − F / (P × Q)` is negative, B cannot pay off at that quantity.
- Numbers are rounded only for display.
- If two options cost the same, the simpler one is shown first (A, then B, then C).

## Sources

| Value | Source | Status |
|---|---|---|
| Default values | Reg. (EU) 2025/2621 as corrected by 2026/1740 | Secondary source, to be verified |
| Mark-up | Reg. (EU) 2025/2621 as corrected by 2026/1740 | To be verified |
| Benchmark, Column B, route C | Reg. (EU) 2025/2620 | Secondary source, to be verified |
| CBAM factor, correction factor, 50 t limit | Not provided | To be verified |
| Certificate prices, Q1 to Q3 2026 | Not provided | To be verified |
| Certificate price, Q4 2026 and 2027 | Q3 2026 price carried forward | Estimate, not official |

The date stored with each value is the day it was entered in the app (2026-12-29), not its
publication date. Check every value against the official text before relying on a result.

## Limits

- One product (CN 7208), one supplier, four countries, and 2026 and 2027 only.
- One benchmark (route C, BF/BOF) for all four countries.
- One certificate price for the whole quantity.
- Without the supplier's own adjustment, B and C are simplified: verified data really uses a
  different benchmark (Column A) plus precursors.
- Not included: carbon price paid abroad, precursor calculations.
