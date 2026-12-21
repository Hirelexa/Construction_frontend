/**
 * The forecast a person last opened for a project, so the management dashboard can show the same
 * calculation instead of silently starting a new one. Only an ID is kept (never figures); the
 * dashboard re-reads it from the server and shows "none" if it is gone or not permitted.
 */
const key = (projectId: string) => `spcf:forecast:${projectId}`

export function rememberForecast(projectId: string, forecastId: string): void {
  try {
    localStorage.setItem(key(projectId), forecastId)
  } catch {
    /* private mode or blocked storage: the dashboard just shows no forecast */
  }
}
export function recallForecast(projectId: string): string {
  try {
    return localStorage.getItem(key(projectId)) ?? ''
  } catch {
    return ''
  }
}
