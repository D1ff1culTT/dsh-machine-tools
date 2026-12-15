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
import type { IncomingMessage } from 'node:http';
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
export declare function isLocalHostname(hostname: string): boolean;
/**
 * Decide whether one ledger request may proceed.
 * @param req - incoming request.
 * @returns true when the request is bound to this machine's own authority.
 */
export declare function isTrustedLedgerRequest(req: IncomingMessage): boolean;
