// Rounding for display only. Calculations always use the full numbers.

function format(value: number, minDecimals: number, maxDecimals: number): string {
  return value.toLocaleString("en-US", {
    minimumFractionDigits: minDecimals,
    maximumFractionDigits: maxDecimals,
  });
}

/** 35726.06 -> "35,726 EUR" */
export const eur = (value: number) => `${format(value, 0, 0)} EUR`;

/** 178.6303 -> "178.63 EUR" */
export const eurExact = (value: number) => `${format(value, 2, 2)} EUR`;

/** 172.137 -> "172.1 t" */
export const tonnes = (value: number) => `${format(value, 0, 1)} t`;

/** Emissions, factors and certificates: 3 or 4 decimals */
export const num3 = (value: number) => format(value, 3, 3);
export const num4 = (value: number) => format(value, 0, 4);

/** 0.1 -> "10%" */
export const percent = (value: number) => `${format(value * 100, 0, 1)}%`;
