/**
 * One plan for every clinic, paid monthly or yearly. The year costs ten
 * months. A clinic's `annualFee` holds the price it pays for its own cycle
 * (per month or per year), so a discount for one clinic is just a lower fee.
 */
export const PLAN_PRICES = Object.freeze({ monthly: 600, yearly: 6000 })

export const PLANS = Object.freeze(Object.keys(PLAN_PRICES))

/** Names from the old three-tier catalogue, still on clinics saved before. */
export const LEGACY_PLANS = Object.freeze(['starter', 'growth', 'enterprise'])
