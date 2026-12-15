import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { LedgerStore, parseDocument, sortEntries } from '../src/store.ts'

/** A throwaway ledger path per test. */
async function tempFile(t) {
  const directory = await mkdtemp(join(tmpdir(), 'dsh-machine-tools-'))
  t.after(() => rm(directory, { recursive: true, force: true }))
  return join(directory, 'ledger.json')
}

/** A minimal valid entry. */
function entry(id, overrides = {}) {
  return {
    id,
    name: id,
    kind: 'cli',
    summary: `${id} summary`,
    tags: [],
    source: 'session',
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  }
}

test('a missing file reads as an empty ledger', async (t) => {
  const store = new LedgerStore(await tempFile(t))
  const { entries, document } = await store.list()
  assert.deepEqual(entries, [])
  assert.equal(document.version, 1)
  assert.equal(await store.exists(), false)
})

test('put commits atomically and is visible to a second store', async (t) => {
  const file = await tempFile(t)
  const first = new LedgerStore(file)
  await first.put(entry('ripgrep'))
  const second = new LedgerStore(file)
  const { entries } = await second.list()
  assert.equal(entries.length, 1)
  assert.equal(entries[0].id, 'ripgrep')
  const text = await readFile(file, 'utf8')
  assert.match(text, /"version": 1/)
  assert.ok(text.endsWith('\n'))
})

test('concurrent writers serialize instead of losing an entry', async (t) => {
  const file = await tempFile(t)
  const a = new LedgerStore(file)
  const b = new LedgerStore(file)
  await Promise.all([
    a.put(entry('one')),
    b.put(entry('two')),
    a.put(entry('three')),
  ])
  const { entries } = await new LedgerStore(file).list()
  assert.deepEqual(entries.map(e => e.id).sort(), ['one', 'three', 'two'])
})

test('remove deletes one entry and reports the absence of an unknown id', async (t) => {
  const store = new LedgerStore(await tempFile(t))
  await store.put(entry('keep'))
  await store.put(entry('drop'))
  assert.equal((await store.remove('drop'))?.id, 'drop')
  assert.equal(await store.remove('drop'), undefined)
  const { entries } = await store.list()
  assert.deepEqual(entries.map(e => e.id), ['keep'])
})

test('putMany replaces several entries in one commit', async (t) => {
  const store = new LedgerStore(await tempFile(t))
  await store.put(entry('a'))
  await store.put(entry('b'))
  await store.putMany([entry('a', { available: true, verifiedAt: 5 }), entry('b', { available: false, verifiedAt: 5 })])
  const { entries } = await store.list()
  assert.deepEqual(entries.map(e => [e.id, e.available]), [['a', true], ['b', false]])
})

test('a corrupt document is refused, never silently replaced', async (t) => {
  const file = await tempFile(t)
  await writeFile(file, '{ not json', 'utf8')
  const store = new LedgerStore(file)
  await assert.rejects(() => store.read())
  assert.equal(await readFile(file, 'utf8'), '{ not json')
})

test('parseDocument rejects an unknown version and non-object entries', () => {
  assert.throws(() => parseDocument('{"version":2,"entries":{}}'), /unsupported/)
  assert.throws(() => parseDocument('{"version":1,"entries":[]}'), /not an object/)
  assert.throws(() => parseDocument('[]'), /not an object/)
  // A document without a version cannot be migrated, so it is refused rather
  // than read as v1 and silently reinterpreted.
  assert.throws(() => parseDocument('{"entries":{}}'), /unsupported/)
  assert.deepEqual(parseDocument('  '), { version: 1, updatedAt: 0, entries: {} })
})

test('sortEntries orders newest first then by id', () => {
  const sorted = sortEntries([entry('b', { updatedAt: 1 }), entry('a', { updatedAt: 2 }), entry('c', { updatedAt: 2 })])
  assert.deepEqual(sorted.map(e => e.id), ['a', 'c', 'b'])
})

test('a prototype-member id is refused by every entry point', async (t) => {
  const store = new LedgerStore(await tempFile(t))
  // `entries.constructor` is Object, not a stored entry: writing under such a
  // key would either collide with the prototype or write a stub the next parse
  // rejects. Refuse the id at the boundary instead.
  await assert.rejects(() => store.create(entry('constructor')), /unsafe id/)
  await assert.rejects(() => store.put(entry('__proto__')), /unsafe id/)
  assert.equal((await store.update('toString', existing => existing)).entry, undefined)
  assert.equal(await store.remove('__proto__'), undefined)
})

test('a document whose entries carry prototype-member keys is refused', () => {
  assert.throws(
    () => parseDocument('{"version":1,"entries":{"constructor":{"name":"a","summary":"b"}}}'),
    /unsafe id/,
  )
})

test('non-string optional fields are refused instead of breaking prompt assembly', () => {
  assert.throws(
    () => parseDocument('{"version":1,"entries":{"a":{"name":"a","summary":"b","version":1}}}'),
    /non-string version/,
  )
  assert.throws(
    () => parseDocument('{"version":1,"entries":{"a":{"name":"a","summary":"b","available":"yes"}}}'),
    /non-boolean available/,
  )
})
