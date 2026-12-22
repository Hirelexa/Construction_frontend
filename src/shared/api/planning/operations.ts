import type { Rc2OperationId } from './rc2.generated'
import type { Supp1OperationId } from './supp1.generated'

/** Every operation the app may call: RC2 (68) plus supplement 1 (11). */
export type PlanningOperationId = Rc2OperationId | Supp1OperationId
