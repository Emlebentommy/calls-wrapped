import initSqlJs from 'sql.js'
import type { CallDirection, CallRecord } from '../src/lib/types'

export const loadSql = () => initSqlJs()

export function rec(
  iso: string,
  duration: number,
  direction: CallDirection,
  number: string,
  name?: string,
): CallRecord {
  return { timestamp: new Date(iso).getTime(), duration, direction, number, name }
}
