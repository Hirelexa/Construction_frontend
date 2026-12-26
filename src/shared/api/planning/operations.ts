import type { AddedOperationId } from './additions'
import type { Rc2OperationId } from './rc2.generated'
import type { Rc3OperationId } from './rc3.generated'
import type { Rc3_1OperationId } from './rc3_1.generated'
import type { Rc4OperationId } from './rc4.generated'
import type { Rc4_1OperationId } from './rc4_1.generated'
import type { Rc4_2OperationId } from './rc4_2.generated'
import type { Rc4_3OperationId } from './rc4_3.generated'
import type { Rc4_3_1OperationId } from './rc4_3_1.generated'
import type { Rc4_3_2OperationId } from './rc4_3_2.generated'
import type { Rc4_finalOperationId } from './rc4_final.generated'
import type { Rc4_final_1OperationId } from './rc4_final_1.generated'
import type { Rc4_final_2OperationId } from './rc4_final_2.generated'
import type { Rc5OperationId } from './rc5.generated'

/** Every operation the app may call: RC2 (68), its supplements, RC4 and the later additions. */
export type PlanningOperationId =
  | Rc2OperationId
  | Rc3OperationId
  | Rc3_1OperationId
  | Rc4OperationId
  | Rc4_1OperationId
  | Rc4_2OperationId
  | Rc4_3OperationId
  | Rc4_3_1OperationId
  | Rc4_3_2OperationId
  | Rc4_finalOperationId
  | Rc4_final_1OperationId
  | Rc4_final_2OperationId
  | Rc5OperationId
  | AddedOperationId
