import type { ReactNode } from 'react'

export type ParamValue = number | string | boolean
export type Params = Record<string, ParamValue>

export type ParamSpec =
  | {
      key: string
      label: string
      kind: 'range'
      min: number
      max: number
      step: number
      default: number
      /** slider moves in log10 space */
      log?: boolean
      format?: (v: number) => string
      help?: string
    }
  | { key: string; label: string; kind: 'select'; options: { value: string; label: string }[]; default: string; help?: string }
  | { key: string; label: string; kind: 'toggle'; default: boolean; help?: string }

export interface Readout {
  label: string
  value: string
  /** closed-form / theoretical counterpart, shown beside the sample value */
  theory?: string
  tone?: 'good' | 'bad' | 'neutral'
  hint?: string
}

export interface SimDef<R = unknown> {
  id: string
  title: string
  /** model statement, in the app's rich-text syntax; shown on every run */
  model: string
  seeded: boolean
  params: ParamSpec[]
  compute: (p: Params, seed: number) => R
  View: (props: { r: R; p: Params; compact: boolean }) => ReactNode
  readouts?: (r: R, p: Params) => Readout[]
  /** heavier sims get a longer debounce while dragging */
  heavy?: boolean
  /** default seed (42 unless a sim documents otherwise) */
  defaultSeed?: number
}

export function defaults(def: SimDef<any>): Params {
  const o: Params = {}
  for (const s of def.params) o[s.key] = s.default
  return o
}

export const num = (p: Params, k: string) => Number(p[k])
export const str = (p: Params, k: string) => String(p[k])
export const bool = (p: Params, k: string) => Boolean(p[k])

export function defineSim<R>(d: SimDef<R>): SimDef<R> {
  return d
}
