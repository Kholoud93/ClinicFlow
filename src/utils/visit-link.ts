/** The patient's own page about a visit, to send them on WhatsApp. */
export function visitUrl(token: string) {
  return token ? `${window.location.origin}/v/${token}` : ''
}
