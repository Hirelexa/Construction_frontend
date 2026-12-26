import { docs, type DocKind, type RecordOf } from './api'
import { useAccess } from './context'
import { useP5Query, type P5State } from './query'

/** One record's full detail (rc5Get{Kind}); a 404 is neutral (gone or outside scope), never a guess. */
export function useRecord<K extends DocKind>(kind: K, id: string | undefined): P5State<RecordOf<K>> {
  const { projectId } = useAccess()
  return useP5Query(`rec:${projectId}:${kind}:${id ?? ''}`, (signal) => docs.get(kind, projectId, id as string, { signal }), Boolean(id))
}
