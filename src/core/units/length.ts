import type { UnitSystem } from '../model/types'

const CM_PER_INCH = 2.54
const INCHES_PER_FOOT = 12

/** Formats a length given in centimeters, e.g. "3.25 m", "45 cm" or `10' 8"`. */
export function formatLength(cm: number, system: UnitSystem): string {
  if (system === 'imperial') {
    const totalInches = Math.round(cm / CM_PER_INCH)
    const sign = totalInches < 0 ? '-' : ''
    const abs = Math.abs(totalInches)
    const feet = Math.floor(abs / INCHES_PER_FOOT)
    const inches = abs % INCHES_PER_FOOT
    if (feet === 0) return `${sign}${inches}"`
    return `${sign}${feet}' ${inches}"`
  }
  if (Math.abs(cm) < 100) return `${Math.round(cm)} cm`
  return `${(cm / 100).toFixed(2)} m`
}

export function formatArea(cm2: number, system: UnitSystem): string {
  if (system === 'imperial') {
    const sqft = cm2 / (CM_PER_INCH * INCHES_PER_FOOT) ** 2
    return `${sqft.toFixed(0)} sq ft`
  }
  return `${(cm2 / 10000).toFixed(1)} m²`
}

const METRIC_FACTORS: Record<string, number> = { mm: 0.1, cm: 1, m: 100 }

/**
 * Parses a length typed by the user into centimeters.
 * Accepts "320", "3.2m", "320 cm", "2500mm", `10'`, `10' 6"`, `10'6`, `126"`.
 * A bare number is read in the default unit of the system (cm or inches).
 * Returns null when the text is not a length.
 */
export function parseLength(text: string, system: UnitSystem): number | null {
  const s = text.trim().toLowerCase().replace(',', '.')
  if (!s) return null

  const imperial = s.match(/^(-?\d+(?:\.\d+)?)\s*(?:'|ft)\s*(?:(\d+(?:\.\d+)?)\s*(?:"|in)?)?$/)
  if (imperial) {
    const feet = Number(imperial[1])
    const inches = imperial[2] ? Number(imperial[2]) : 0
    return (feet * INCHES_PER_FOOT + Math.sign(feet || 1) * inches) * CM_PER_INCH
  }

  const inchesOnly = s.match(/^(-?\d+(?:\.\d+)?)\s*(?:"|in)$/)
  if (inchesOnly) return Number(inchesOnly[1]) * CM_PER_INCH

  const metric = s.match(/^(-?\d+(?:\.\d+)?)\s*(mm|cm|m)?$/)
  if (metric) {
    const value = Number(metric[1])
    const unit = metric[2]
    if (unit) return value * METRIC_FACTORS[unit]!
    return system === 'imperial' ? value * CM_PER_INCH : value
  }

  return null
}
