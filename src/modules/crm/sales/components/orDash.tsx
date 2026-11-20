import type { ReactNode } from 'react'
import { Dash } from './cells'

/** Empty values render as an em dash. */
export const orDash = (v: ReactNode) => (v === undefined || v === null || v === '' ? <Dash /> : v)
