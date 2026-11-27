/** Only a source called Channel Partner (or Channel partner/Agent) comes through a partner. */
export const isPartnerSource = (source: string): boolean => /channel partner/i.test(source)
