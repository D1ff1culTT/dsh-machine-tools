/**
 * Browser-trust fence for the ledger routes.
 *
 * A loopback socket check alone does not make these routes local: a malicious
 * page can point a domain at 127.0.0.1 (DNS rebinding) and then reach them
 * with a normal cross-origin request. The socket still says loopback, so the
 * page could write the ledger — and the ledger is read back into every
 * session's system prompt.
 *
 * The fence therefore binds the request to this machine's own authority:
 *
 * - the Host header must be an IP literal or `localhost` (rebinding needs a
 *   domain name, and a domain name is refused);
 * - a browser-attached `Sec-Fetch-Site: cross-site` marker is refused;
 * - an attached Origin must equal the Host authority.
 *
 * A LAN deployment reached by IP literal keeps working; a reverse-proxied
 * deployment on a real domain does not, which is the intended trade: the
 * dialog is a local convenience, not a remote administration surface.
 *
 * @module dsh-machine-tools/trust
 */

import { isIP } from 'node:net'
import type { IncomingMessage } from 'node:http'

/** Hostnames that always mean this machine. */
const LOCAL_HOSTNAMES = new Set(['localhost', '127.0.0.1', '::1'])

/**
 * Read one header as a single string.
 * @param req - incoming request.
 * @param name - lowercase header name.
 * @returns the header value, or undefined when absent or repeated.
 */
function header(req: IncomingMessage, name: string): string | undefined {
  const value = req.headers[name]
  return typeof value === 'string' ? value : undefined
}

/**
 * Parse a Host-header authority.
 * @param authority - raw `host[:port]` value.
 * @returns the parsed URL, or undefined when unparsable.
 */
function parseAuthority(authority: string): URL | undefined {
  try {
    return new URL(`http://${authority}`)
  } catch {
    return undefined
  }
}

/**
 * Whether a hostname names this machine or a bare address literal.
 *
 * WHATWG keeps an IPv6 hostname bracketed (`[::1]`), so the brackets come off
 * before the address check; `localhost` and the loopback literals are listed
 * explicitly because they are names, not addresses.
 *
 * @param hostname - hostname from a parsed authority.
 * @returns true for `localhost`, any loopback spelling, and any IP literal.
 */
export function isLocalHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase()
  if (LOCAL_HOSTNAMES.has(lower)) return true
  const bare = lower.startsWith('[') && lower.endsWith(']') ? lower.slice(1, -1) : lower
  return isIP(bare) !== 0
}

/**
 * Decide whether one ledger request may proceed.
 * @param req - incoming request.
 * @returns true when the request is bound to this machine's own authority.
 */
export function isTrustedLedgerRequest(req: IncomingMessage): boolean {
  const host = header(req, 'host')
  if (host === undefined) return false
  const hostUrl = parseAuthority(host)
  if (hostUrl === undefined) return false
  if (!isLocalHostname(hostUrl.hostname)) return false
  if (header(req, 'sec-fetch-site') === 'cross-site') return false
  const origin = header(req, 'origin')
  if (origin === undefined) return true
  try {
    return new URL(origin).host === hostUrl.host
  } catch {
    return false
  }
}
