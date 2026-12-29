export type ParsedNumber =
  | { kind: "blank" }
  | { kind: "number"; value: number }
  | { kind: "error"; message: string };

/**
 * Reads a number typed by the user. Accepts "2.8" and "2,8".
 * With rejectThousands, "1,000" and "1.000" are refused because they could
 * mean one thousand or one. Use it for tonnes and EUR, not for emissions.
 */
export function parseNumber(text: string, rejectThousands: boolean): ParsedNumber {
  const trimmed = text.trim();
  if (trimmed === "") return { kind: "blank" };

  if (rejectThousands && /^[1-9]\d{0,2}[.,]\d{3}$/.test(trimmed)) {
    const plain = trimmed.replace(/[.,]/, "");
    return { kind: "error", message: `Unclear number. For ${plain}, type it without a separator.` };
  }
  if (/^-/.test(trimmed)) return { kind: "error", message: "Must not be negative." };
  if (!/^(\d+([.,]\d*)?|[.,]\d+)$/.test(trimmed)) {
    return { kind: "error", message: "Enter a plain number, for example 1000 or 2.8." };
  }
  return { kind: "number", value: Number(trimmed.replace(",", ".")) };
}
