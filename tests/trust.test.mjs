import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isLocalHostname, isTrustedLedgerRequest } from '../src/trust.ts'

/** A fake request carrying just the headers the fence reads. */
function request(headers) {
  return { headers }
}

test('loopback and address literals are local', () => {
  for (const hostname of ['localhost', '127.0.0.1', '::1', '192.168.1.10', '10.0.0.5']) {
    assert.equal(isLocalHostname(hostname), true, hostname)
  }
})

test('a domain name is not local — that is the DNS-rebinding defense', () => {
  for (const hostname of ['evil.example', 'harness.internal', 'localhost.evil.example']) {
    assert.equal(isLocalHostname(hostname), false, hostname)
  }
})

test('a same-origin request without Origin is accepted', () => {
  assert.equal(isTrustedLedgerRequest(request({ host: '127.0.0.1:6333' })), true)
  assert.equal(isTrustedLedgerRequest(request({ host: 'localhost:3080' })), true)
  assert.equal(isTrustedLedgerRequest(request({ host: '[::1]:3080' })), true)
})

test('a rebound Host is refused even though the socket is loopback', () => {
  assert.equal(isTrustedLedgerRequest(request({ host: 'evil.example:6333' })), false)
})

test('a cross-site marker is refused', () => {
  assert.equal(isTrustedLedgerRequest(request({ host: '127.0.0.1:6333', 'sec-fetch-site': 'cross-site' })), false)
  assert.equal(isTrustedLedgerRequest(request({ host: '127.0.0.1:6333', 'sec-fetch-site': 'same-origin' })), true)
})

test('an Origin must match the Host authority', () => {
  assert.equal(isTrustedLedgerRequest(request({ host: '127.0.0.1:6333', origin: 'http://127.0.0.1:6333' })), true)
  assert.equal(isTrustedLedgerRequest(request({ host: '127.0.0.1:6333', origin: 'http://evil.example' })), false)
  assert.equal(isTrustedLedgerRequest(request({ host: '127.0.0.1:6333', origin: 'null' })), false)
})

test('a missing or unparsable Host is refused', () => {
  assert.equal(isTrustedLedgerRequest(request({})), false)
  assert.equal(isTrustedLedgerRequest(request({ host: 'http://evil.example' })), false)
})
