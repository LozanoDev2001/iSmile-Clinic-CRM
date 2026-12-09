/** Philippine VAT. Price-list prices already include it when the clinic is VAT-registered. */
export const VAT_RATE = 0.12;
/** Senior citizen (RA 9994) and PWD (RA 10754) discount; their purchases are also VAT-exempt. */
export const SC_PWD_DISCOUNT_RATE = 0.2;

export const DISCOUNT_TYPES = ["none", "sc", "pwd"] as const;
export type DiscountType = (typeof DISCOUNT_TYPES)[number];

export interface CalcLine {
  unitPrice: number;
  qty: number;
  hmoCoverable: boolean;
  /** A VAT-exempt item: its price never includes VAT. */
  vatExempt?: boolean;
}

/** How a stored line was taxed: "vat", "exempt" (VAT removed for a senior/PWD), "exempt_item" (a VAT-exempt item) or "non_vat" (clinic not VAT-registered). */
export type LineTaxType = "vat" | "exempt" | "exempt_item" | "non_vat";

export interface CalcInput {
  lines: CalcLine[];
  discountType: DiscountType;
  /** Set when an HMO pays part of the bill. */
  hmo: boolean;
  vatRegistered: boolean;
}

export interface CalcLineResult {
  /** At list price, VAT included when the clinic is VAT-registered and the item is VAT-able. */
  amount: number;
  discount: number;
  net: number;
  taxType: LineTaxType;
}

export interface InvoiceTotals {
  lines: CalcLineResult[];
  /** At list price, before any senior/PWD VAT removal or discount. */
  subtotal: number;
  /** VAT taken off senior/PWD bills before their discount. */
  vatRemoved: number;
  discountTotal: number;
  vatableSales: number;
  vatExemptSales: number;
  /** VAT included in the total. */
  vat: number;
  /** What the invoice is for. */
  total: number;
  /** The HMO's share; zero for SC/PWD bills, which the HMO doesn't take. */
  hmoDue: number;
  patientDue: number;
}

/** Rounds to centavos. */
export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

const sum = (values: number[]) => round2(values.reduce((a, b) => a + b, 0));

/** The price without the VAT it includes. */
export const withoutVat = (gross: number) => round2(gross / (1 + VAT_RATE));

/** The VAT included in a VAT-inclusive price, as shown on the price list. */
export const vatInside = (gross: number) => round2(gross - withoutVat(gross));

/** A stored invoice line's revenue: after the SC/PWD discount, without VAT. Only "vat" and "exempt" lines were priced VAT-inclusive. */
export function lineRevenue(lineTotal: number, discount: number, taxType: string): number {
  return taxType === "vat" || taxType === "exempt" ? round2(withoutVat(lineTotal) - discount) : round2(lineTotal - discount);
}

export function calculateInvoice({ lines, discountType, hmo, vatRegistered }: CalcInput): InvoiceTotals {
  const scPwd = discountType !== "none";
  // Senior/PWD sales are VAT-exempt: the VAT comes off first, then the 20% discount applies to what is left.
  const results = lines.map((l) => {
    const amount = round2(l.unitPrice * l.qty);
    const hasVat = vatRegistered && !l.vatExempt;
    const taxType: LineTaxType = !vatRegistered ? "non_vat" : l.vatExempt ? "exempt_item" : scPwd ? "exempt" : "vat";
    if (!scPwd) return { amount, discount: 0, net: amount, base: amount, taxType };
    const base = hasVat ? withoutVat(amount) : amount;
    const discount = round2(base * SC_PWD_DISCOUNT_RATE);
    return { amount, discount, net: round2(base - discount), base, taxType };
  });
  const subtotal = sum(results.map((r) => r.amount));
  const total = sum(results.map((r) => r.net));
  const vatApplies = vatRegistered && !scPwd;
  const vatableTotal = sum(results.filter((r) => r.taxType === "vat").map((r) => r.net));
  const vatableSales = vatApplies ? withoutVat(vatableTotal) : 0;
  const covered = sum(results.filter((_, i) => lines[i].hmoCoverable).map((r) => r.net));
  const hmoDue = hmo && !scPwd ? Math.min(total, covered) : 0;
  return {
    lines: results.map(({ amount, discount, net, taxType }) => ({ amount, discount, net, taxType })),
    subtotal,
    vatRemoved: round2(subtotal - sum(results.map((r) => r.base))),
    discountTotal: sum(results.map((r) => r.discount)),
    vatableSales,
    vatExemptSales: vatRegistered ? round2(total - vatableTotal) : 0,
    vat: vatApplies ? round2(vatableTotal - vatableSales) : 0,
    total,
    hmoDue,
    patientDue: round2(total - hmoDue),
  };
}
