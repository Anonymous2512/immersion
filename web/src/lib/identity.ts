// Name and date-of-birth handling. Pure functions: no I/O, no timezone-dependent dates.

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

function isoDate(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day))
  const real = date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  if (!real || year < 1920 || date.getTime() > Date.now()) return null
  return date.toISOString().slice(0, 10)
}

/** Excel counts days from 1899-12-30, or from 1904-01-01 in workbooks saved with the 1904 date system. */
function fromSerial(serial: number, date1904: boolean): string | null {
  const days = Math.floor(serial) + (date1904 ? 1462 : 0)
  const date = new Date(Date.UTC(1899, 11, 30) + days * 86_400_000)
  if (Number.isNaN(date.getTime())) return null
  return isoDate(date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate())
}

/** Reads a date of birth as YYYY-MM-DD. Text dates are day first: 05#09#1992 is 5 September. */
export function parseDob(value: unknown, date1904 = false): string | null {
  if (value instanceof Date) return isoDate(value.getUTCFullYear(), value.getUTCMonth() + 1, value.getUTCDate())
  if (typeof value === 'number') return fromSerial(value, date1904)
  if (typeof value !== 'string') return null
  const text = value.trim()
  if (/^\d{4,5}(\.\d+)?$/.test(text)) return fromSerial(Number(text), date1904)
  let m = text.match(/^(\d{4})[^\da-z]+(\d{1,2})[^\da-z]+(\d{1,2})(?:[T ].*)?$/i)
  if (m) return isoDate(+m[1], +m[2], +m[3])
  m = text.match(/^(\d{1,2})[^\da-z]+(\d{1,2})[^\da-z]+(\d{4})$/i) ?? text.match(/^(\d{2})(\d{2})(\d{4})$/)
  if (m) return isoDate(+m[3], +m[2], +m[1])
  m = text.match(/^(\d{1,2})[^\da-z]*([a-z]{3,9})[^\da-z]*(\d{4})$/i)
  if (m) return isoDate(+m[3], MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1, +m[1])
  return null
}

export function nameTokens(name: string): string[] {
  return name.normalize('NFKD').replace(/[̀-ͯ]/g, '').toUpperCase().split(/[^\p{L}\p{M}]+/u).filter(Boolean)
}

/**
 * How well a typed name fits the roster name: 2 the same, 1 compatible, 0 different.
 * "Rahul", "Sharma Rahul" and "Rahul K Sharma" are all compatible with "RAHUL KUMAR SHARMA".
 * This is only ever asked about students whose date of birth already matched.
 */
export function matchName(typed: string, roster: string): 0 | 1 | 2 {
  const a = nameTokens(typed)
  const b = nameTokens(roster)
  if (!a.length || !b.length) return 0
  if (a.join('') === b.join('')) return 2
  const [short, long] = a.length <= b.length ? [a, [...b]] : [b, [...a]]
  const rest: string[] = []
  let solid = false
  for (const token of short) {
    const i = long.indexOf(token)
    if (i < 0) rest.push(token)
    else {
      long.splice(i, 1)
      if (token.length >= 3) solid = true
    }
  }
  if (!solid) return 0
  for (const token of rest) {
    const i = long.findIndex((other) => (token.length === 1 || other.length === 1) && other[0] === token[0])
    if (i < 0) return 0
    long.splice(i, 1)
  }
  return 1
}
