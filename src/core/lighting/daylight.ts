/**
 * Light at a time of day: where the sun is and how bright and warm it, the sky and the
 * ambient light are. A simple model (sunrise at 6:00, sunset at 18:00), tuned to look right
 * rather than to match a place or a season.
 *
 * At night a dim, cool "moon" takes the sun's place so the house stays readable.
 */

export interface Daylight {
  /** Direction toward the sun (or moon): x and z on the ground (plan x and y), y up. */
  direction: { x: number; y: number; z: number }
  sunColor: string
  sunIntensity: number
  skyColor: string
  /** Hemisphere light: sky and ground colors and strength. */
  ambientSky: string
  ambientGround: string
  ambientIntensity: number
  /** Strength of reflections from the environment (1 by day). */
  environment: number
  /** 0 by day, 1 at full night: how much lamps matter. */
  night: number
}

export const SUNRISE = 6
export const SUNSET = 18
/** How high the sun gets at noon, in radians. */
const NOON_ELEVATION = (62 * Math.PI) / 180

interface Key {
  hour: number
  sky: string
  sun: string
  sunI: number
  ambSky: string
  ambI: number
  env: number
  night: number
}

/** Looks through the day; values in between are blended. */
const KEYS: Key[] = [
  {
    hour: 0,
    sky: '#0b1324',
    sun: '#9fb4dd',
    sunI: 0.35,
    ambSky: '#3a4a6e',
    ambI: 0.22,
    env: 0.06,
    night: 1,
  },
  {
    hour: 4.5,
    sky: '#101a31',
    sun: '#9fb4dd',
    sunI: 0.35,
    ambSky: '#3a4a6e',
    ambI: 0.22,
    env: 0.06,
    night: 1,
  },
  {
    hour: 5.6,
    sky: '#5b5f86',
    sun: '#ff9d6b',
    sunI: 0.3,
    ambSky: '#8487b0',
    ambI: 0.35,
    env: 0.2,
    night: 0.75,
  },
  {
    hour: 6.5,
    sky: '#f2b48a',
    sun: '#ffb27a',
    sunI: 1.1,
    ambSky: '#f0c7a8',
    ambI: 0.55,
    env: 0.55,
    night: 0.3,
  },
  {
    hour: 8,
    sky: '#cfe0ec',
    sun: '#ffe2bf',
    sunI: 1.9,
    ambSky: '#ffffff',
    ambI: 0.75,
    env: 0.9,
    night: 0,
  },
  {
    hour: 12,
    sky: '#dde6ee',
    sun: '#fff6e8',
    sunI: 2.2,
    ambSky: '#ffffff',
    ambI: 0.8,
    env: 1,
    night: 0,
  },
  {
    hour: 16,
    sky: '#d9e2ea',
    sun: '#ffeccc',
    sunI: 2.0,
    ambSky: '#ffffff',
    ambI: 0.78,
    env: 0.95,
    night: 0,
  },
  {
    hour: 17.5,
    sky: '#f0bf8f',
    sun: '#ffb070',
    sunI: 1.3,
    ambSky: '#f3cfae',
    ambI: 0.6,
    env: 0.6,
    night: 0.25,
  },
  {
    hour: 18.5,
    sky: '#9c6f86',
    sun: '#ff8a5c',
    sunI: 0.35,
    ambSky: '#9a86a6',
    ambI: 0.38,
    env: 0.25,
    night: 0.7,
  },
  {
    hour: 19.5,
    sky: '#1d2541',
    sun: '#9fb4dd',
    sunI: 0.32,
    ambSky: '#45547a',
    ambI: 0.25,
    env: 0.08,
    night: 1,
  },
  {
    hour: 24,
    sky: '#0b1324',
    sun: '#9fb4dd',
    sunI: 0.35,
    ambSky: '#3a4a6e',
    ambI: 0.22,
    env: 0.06,
    night: 1,
  },
]

const hex = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))
const toHex = (rgb: number[]) =>
  '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')
export const mixColor = (a: string, b: string, t: number) => {
  const x = hex(a)
  const y = hex(b)
  return toHex(x.map((v, i) => v + (y[i]! - v) * t))
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t

/** Wraps any hour into [0, 24). */
export const wrapHour = (hour: number) => ((hour % 24) + 24) % 24

export function daylight(hour: number): Daylight {
  const h = wrapHour(hour)
  let i = 0
  while (i < KEYS.length - 2 && KEYS[i + 1]!.hour <= h) i++
  const a = KEYS[i]!
  const b = KEYS[i + 1]!
  const t = (h - a.hour) / (b.hour - a.hour)

  // The sun crosses from east (+x) to west (-x), leaning south (+z in plan, toward the screen
  // bottom) so the front of a house drawn on screen gets light. At night the moon stands
  // high in the south-west.
  const isDay = h > SUNRISE - 0.3 && h < SUNSET + 0.3
  let direction: Daylight['direction']
  if (isDay) {
    const day = Math.min(1, Math.max(0, (h - SUNRISE) / (SUNSET - SUNRISE)))
    // Never quite down to the horizon, so the low sun still lights the walls.
    const elevation = Math.max(0.08, Math.sin(day * Math.PI) * NOON_ELEVATION)
    const azimuth = Math.PI * day
    const flat = Math.cos(elevation)
    direction = {
      x: Math.cos(azimuth) * flat,
      y: Math.sin(elevation),
      z: Math.sin(azimuth) * flat * 0.8 + 0.3 * flat,
    }
  } else {
    direction = { x: -0.45, y: 0.78, z: 0.45 }
  }
  const len = Math.hypot(direction.x, direction.y, direction.z)
  direction = { x: direction.x / len, y: direction.y / len, z: direction.z / len }

  return {
    direction,
    sunColor: mixColor(a.sun, b.sun, t),
    sunIntensity: mix(a.sunI, b.sunI, t),
    skyColor: mixColor(a.sky, b.sky, t),
    ambientSky: mixColor(a.ambSky, b.ambSky, t),
    ambientGround: mixColor('#9c9484', '#2a2c30', mix(a.night, b.night, t)),
    ambientIntensity: mix(a.ambI, b.ambI, t),
    environment: mix(a.env, b.env, t),
    night: mix(a.night, b.night, t),
  }
}

/** "13:30" for 13.5. */
export function formatHour(hour: number): string {
  const h = wrapHour(hour)
  const minutes = Math.round(h * 60) % (24 * 60)
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}
