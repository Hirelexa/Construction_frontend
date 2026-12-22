import type { Rc2OperationId } from './rc2.generated'
import type { Rc3OperationId } from './rc3.generated'
import type { Rc3_1OperationId } from './rc3_1.generated'

/** Every operation the app may call: RC2 (68) plus supplement 1 (11). */
export type PlanningOperationId = Rc2OperationId | Rc3OperationId | Rc3_1OperationId
