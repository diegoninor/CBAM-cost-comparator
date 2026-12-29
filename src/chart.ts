// Line chart: total cost against quantity, drawn as SVG.
// Every cost comes from calculate(), so the chart always matches the table.

import { calculate, type Inputs, type OptionId, type Results } from "./calculate";
import { eur, tonnes } from "./format";
import { OPTION_NAMES } from "./results";

const HEIGHT = 340;
const MARGIN = { top: 28, right: 28, bottom: 44, left: 56 };

/** A round step (1, 2 or 5 times a power of ten) that gives about 5 ticks. */
function niceStep(max: number): number {
  const rough = max / 5;
  const power = 10 ** Math.floor(Math.log10(rough));
  const factor = [1, 2, 5, 10].find((f) => f * power >= rough) ?? 10;
  return factor * power;
}

function ticks(max: number): number[] {
  const step = niceStep(max);
  const count = Math.floor(max / step + 1e-9);
  return Array.from({ length: count + 1 }, (_, i) => i * step);
}

function axisNumber(value: number): string {
  return value.toLocaleString("en-US", { notation: "compact", maximumFractionDigits: 2 });
}

const costsAt = (input: Inputs, quantity: number) => calculate({ ...input, quantity }).options;

interface Marker {
  id: OptionId;
  tonnes: number;
  cost: number;
}

/** Tipping points where the lines really cross, that is, outside the exempt range. */
function crossings(input: Inputs, r: Results): Marker[] {
  const markers: Marker[] = [];
  for (const [id, point] of [["B", r.tippingB], ["C", r.tippingC]] as const) {
    if (point?.kind !== "tonnes" || point.insideExemptRange || point.tonnes === 0) continue;
    markers.push({ id, tonnes: point.tonnes, cost: costsAt(input, point.tonnes)[0].total });
  }
  return markers;
}

export function drawChart(container: HTMLElement, input: Inputs, r: Results): void {
  // 2 px less, for the border around the chart
  const width = Math.max(280, container.clientWidth - 2);
  const plotRight = width - MARGIN.right;
  const plotBottom = HEIGHT - MARGIN.bottom;

  // Horizontal range: include tipping points, unless they are far away
  const markers = crossings(input, r);
  const farLimit = Math.max(input.quantity, r.exemptUpTo) * 4;
  const near = markers.filter((m) => m.tonnes <= farLimit);
  const far = markers.filter((m) => m.tonnes > farLimit);
  const xMax = Math.max(input.quantity, r.exemptUpTo, ...near.map((m) => m.tonnes)) * 1.25;

  const atEnd = costsAt(input, xMax);
  const yTop = Math.max(...atEnd.map((o) => o.total), ...costsAt(input, input.quantity).map((o) => o.total), 1);
  const yMax = Math.ceil(yTop / niceStep(yTop)) * niceStep(yTop);

  const x = (q: number) => MARGIN.left + (q / xMax) * (plotRight - MARGIN.left);
  const y = (cost: number) => plotBottom - (cost / yMax) * (plotBottom - MARGIN.top);

  // Grid and axes
  const grid = ticks(yMax)
    .map(
      (t) => `<line class="grid" x1="${MARGIN.left}" x2="${plotRight}" y1="${y(t)}" y2="${y(t)}"/>
        <text x="${MARGIN.left - 8}" y="${y(t) + 4}" text-anchor="end">${axisNumber(t)}</text>`,
    )
    .join("");
  const xLabels = ticks(xMax)
    .map((t) => `<text x="${x(t)}" y="${plotBottom + 18}" text-anchor="middle">${axisNumber(t)}</text>`)
    .join("");

  // Exempt zone
  const limit = r.exemptUpTo;
  const bandWidth = x(limit) - x(0);
  const band =
    limit > 0
      ? `<rect class="band" x="${x(0)}" y="${MARGIN.top}" width="${bandWidth}" height="${plotBottom - MARGIN.top}"/>
         ${bandWidth > 56 ? `<text x="${x(0) + bandWidth / 2}" y="${MARGIN.top + 16}" text-anchor="middle">Exempt</text>` : ""}`
      : "";

  // One line per option. Costs jump where the exemption ends.
  const justAbove = limit + 1e-6;
  const zero = costsAt(input, 1e-9);
  const atLimit = limit > 0 ? costsAt(input, limit) : zero;
  const afterLimit = limit > 0 ? costsAt(input, justAbove) : zero;
  const lines = r.options
    .map((option, i) => {
      const segment = (q1: number, c1: number, q2: number, c2: number, name: string) =>
        `<line class="${name}" x1="${x(q1)}" y1="${y(c1)}" x2="${x(q2)}" y2="${y(c2)}"/>`;
      const exemptPart =
        limit > 0
          ? segment(0, zero[i].total, limit, atLimit[i].total, "series") +
            segment(limit, atLimit[i].total, limit, afterLimit[i].total, "jump")
          : "";
      return `<g class="line-${option.id}">${exemptPart}${segment(limit, afterLimit[i].total, xMax, atEnd[i].total, "series")}</g>`;
    })
    .join("");

  // Letters at the line ends, skipped where they would overlap
  const placed: number[] = [];
  const endLabels = atEnd
    .map((o) => {
      const labelY = y(o.total);
      if (placed.some((p) => Math.abs(p - labelY) < 14)) return "";
      placed.push(labelY);
      return `<text class="strong" x="${plotRight + 8}" y="${labelY + 4}">${o.id}</text>`;
    })
    .join("");

  // Chosen quantity and tipping points
  const chosenX = x(input.quantity);
  const anchor = chosenX > width - 120 ? "end" : chosenX < 120 ? "start" : "middle";
  const chosen = `<line class="chosen" x1="${chosenX}" x2="${chosenX}" y1="${MARGIN.top}" y2="${plotBottom}"/>
    <text class="strong" x="${chosenX}" y="${MARGIN.top - 10}" text-anchor="${anchor}">Your quantity: ${tonnes(input.quantity)}</text>`;
  const dots = near
    .map((m) => `<circle class="dot dot-${m.id}" cx="${x(m.tonnes)}" cy="${y(m.cost)}" r="6"/>`)
    .join("");

  const legend =
    r.options.map((o) => `<li><span class="key key-${o.id}"></span>${o.id}. ${OPTION_NAMES[o.id]}</li>`).join("") +
    near
      .map((m) => `<li><span class="key-dot key-${m.id}"></span>Tipping point, ${m.id} vs A: ${tonnes(m.tonnes)}</li>`)
      .join("");

  const notes: string[] = [];
  if (limit > 0) {
    notes.push(
      `Shaded: up to ${tonnes(limit)} of this steel, the exemption applies and no certificates are needed. Costs jump where it ends.`,
    );
  } else {
    notes.push("Your other CBAM goods already use up the exemption, so it does not apply at any quantity.");
  }
  for (const m of far) notes.push(`Tipping point, ${m.id} vs A: ${tonnes(m.tonnes)}, beyond the range of this chart.`);

  container.innerHTML = `
    <ul class="legend">${legend}</ul>
    <div class="plot">
      <svg width="${width}" height="${HEIGHT}" viewBox="0 0 ${width} ${HEIGHT}" tabindex="0" role="img"
        aria-label="Total yearly cost in EUR by quantity. Use the left and right arrow keys to read values.">
        ${band}${grid}${xLabels}
        <text x="${MARGIN.left - 8}" y="${MARGIN.top - 12}" text-anchor="end">EUR</text>
        <text x="${(MARGIN.left + plotRight) / 2}" y="${HEIGHT - 6}" text-anchor="middle">Steel quantity, tonnes per year</text>
        ${chosen}${lines}${dots}${endLabels}
        <line class="crosshair" y1="${MARGIN.top}" y2="${plotBottom}" visibility="hidden"/>
      </svg>
      <div class="tooltip" hidden></div>
    </div>
    ${notes.map((n) => `<p class="note">${n}</p>`).join("")}`;

  addTooltip(container, input, xMax, x, (px) => ((px - MARGIN.left) / (plotRight - MARGIN.left)) * xMax);
}

function addTooltip(
  container: HTMLElement,
  input: Inputs,
  xMax: number,
  x: (quantity: number) => number,
  quantityAt: (pixel: number) => number,
): void {
  const svg = container.querySelector("svg")!;
  const tooltip = container.querySelector<HTMLElement>(".tooltip")!;
  const crosshair = container.querySelector(".crosshair")!;
  const step = xMax > 100 ? Math.ceil(xMax / 200) : xMax / 100;
  let current = input.quantity;

  function show(quantity: number) {
    current = Math.min(xMax, Math.max(step, quantity));
    const px = x(current);
    crosshair.setAttribute("x1", String(px));
    crosshair.setAttribute("x2", String(px));
    crosshair.setAttribute("visibility", "visible");
    const rows = costsAt(input, current)
      .map((o) => `<div><span class="key key-${o.id}"></span><strong>${eur(o.total)}</strong> ${o.id}</div>`)
      .join("");
    tooltip.innerHTML = `<div>${tonnes(current)}</div>${rows}`;
    tooltip.hidden = false;
    const flip = px + tooltip.offsetWidth + 16 > svg.clientWidth;
    tooltip.style.left = `${flip ? px - tooltip.offsetWidth - 12 : px + 12}px`;
  }

  function hide() {
    tooltip.hidden = true;
    crosshair.setAttribute("visibility", "hidden");
  }

  svg.addEventListener("pointermove", (event) => {
    const pixel = event.clientX - svg.getBoundingClientRect().left;
    show(Math.round(quantityAt(pixel) / step) * step);
  });
  svg.addEventListener("pointerleave", hide);
  svg.addEventListener("focus", () => show(input.quantity));
  svg.addEventListener("blur", hide);
  svg.addEventListener("keydown", (event) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    show(current + (event.key === "ArrowRight" ? step : -step));
  });
}

/** The same information as the chart, as a table. */
export function chartTableHtml(input: Inputs, r: Results): string {
  const quantities = new Set([input.quantity * 0.25, input.quantity * 0.5, input.quantity, input.quantity * 1.5, input.quantity * 2]);
  if (r.exemptUpTo > 0) quantities.add(r.exemptUpTo);
  for (const m of crossings(input, r)) quantities.add(m.tonnes);

  const rows = [...quantities]
    .sort((a, b) => a - b)
    .map((q) => {
      const at = calculate({ ...input, quantity: q });
      const cells = at.options.map((o) => `<td>${eur(o.total)}</td>`).join("");
      const remark = [q === input.quantity ? "your quantity" : "", at.exempt ? "exempt" : ""].filter(Boolean).join(", ");
      return `<tr><th scope="row">${tonnes(q)}${remark ? ` <small>(${remark})</small>` : ""}</th>${cells}</tr>`;
    })
    .join("");
  const heads = r.options.map((o) => `<th scope="col">${o.id}</th>`).join("");
  return `<table><thead><tr><th scope="col">Quantity</th>${heads}</tr></thead><tbody>${rows}</tbody></table>`;
}
