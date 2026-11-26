/**
 * The names people see for a lead's status. The stored value of "Converted to Opportunity" is kept
 * (the server, reports and automations all use it), but it is shown as "Site visits done".
 */
const SHOWN_AS: Record<string, string> = { 'Converted to Opportunity': 'Site visits done' }
const STORED_AS = Object.fromEntries(Object.entries(SHOWN_AS).map(([k, v]) => [v, k]))

export const statusLabel = (status: string): string => SHOWN_AS[status] ?? status

/** The stored status for a name from `statusLabel`; any other text is returned as it is. */
export const statusValue = (label: string): string => STORED_AS[label] ?? label
