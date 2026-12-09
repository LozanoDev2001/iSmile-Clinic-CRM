// Billing, invoicing and prices are outside the current contract scope: hidden unless FEATURE_BILLING=true. Code and data are kept.
export const BILLING_ENABLED = process.env.FEATURE_BILLING === "true";
