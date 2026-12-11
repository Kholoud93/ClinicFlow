/** A drug's strength as mg in a volume (mg per ml for liquids), or mg per unit when no volume is given. */
export function parseStrength(strength: string): { mg: number; ml: number | null } | null {
  const text = strength.replace(/,/g, '.').toLowerCase()
  const liquid = text.match(/([\d.]+)\s*(mg|مجم|مج)\s*\/\s*([\d.]*)\s*(ml|مل)/)
  if (liquid) {
    const mg = Number(liquid[1])
    const ml = liquid[3] ? Number(liquid[3]) : 1
    return mg > 0 && ml > 0 ? { mg, ml } : null
  }
  const solid = text.match(/([\d.]+)\s*(mg|مجم|مج)\b/)
  if (solid && Number(solid[1]) > 0) return { mg: Number(solid[1]), ml: null }
  return null
}

/** One dose for a child: mg from mg/kg and weight, and the volume when the drug is a liquid. */
export function doseForWeight(mgPerKg: number, weightKg: number, strength: { mg: number; ml: number | null } | null) {
  const mg = Math.round(mgPerKg * weightKg * 10) / 10
  // Oral syringes are marked in 0.1 ml; very small doses keep two decimals so they never show as 0.
  const exact = strength?.ml ? (mg * strength.ml) / strength.mg : null
  const ml = exact == null ? null : exact >= 0.1 ? Math.round(exact * 10) / 10 : Math.round(exact * 100) / 100
  return { mg, ml }
}
