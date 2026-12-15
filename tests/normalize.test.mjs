import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  boundedText, normalizeDraft, normalizeKind, normalizePatch, normalizeTags, slugify,
} from '../src/normalize.ts'

test('slugify folds names into stable keys', () => {
  assert.equal(slugify('ripgrep'), 'ripgrep')
  assert.equal(slugify('@scope/Package Name'), 'scope-package-name')
  assert.equal(slugify('  ...  '), 'tool')
  assert.equal(slugify('A'.repeat(200)).length, 64)
})

test('normalizeKind closes the union', () => {
  assert.equal(normalizeKind('cli'), 'cli')
  assert.equal(normalizeKind('nonsense'), 'other')
  assert.equal(normalizeKind(undefined), 'other')
})

test('boundedText trims, drops blanks, and enforces the bound', () => {
  assert.equal(boundedText('  hi  ', 10), 'hi')
  assert.equal(boundedText('   ', 10), undefined)
  assert.equal(boundedText(undefined, 10), undefined)
  assert.throws(() => boundedText('x'.repeat(11), 10), /too long/)
})

test('normalizeTags dedupes, lowercases, and caps the list', () => {
  assert.deepEqual(normalizeTags([' Rust ', 'rust', '', 'CLI']), ['rust', 'cli'])
  assert.deepEqual(normalizeTags(undefined), [])
  assert.equal(normalizeTags(Array.from({ length: 30 }, (_, i) => `t${i}`)).length, 12)
})

test('normalizeDraft requires name and summary and derives the id', () => {
  const draft = normalizeDraft({ name: 'FFmpeg', summary: 'Video transcoder', install: 'winget install ffmpeg' })
  assert.equal(draft.id, 'ffmpeg')
  assert.equal(draft.kind, 'other')
  assert.deepEqual(draft.tags, [])
  assert.equal(draft.install, 'winget install ffmpeg')
  assert.throws(() => normalizeDraft({ name: '  ', summary: 'x' }), /`name` is required/)
  assert.throws(() => normalizeDraft({ name: 'x', summary: ' ' }), /`summary` is required/)
})

test('normalizeDraft omits empty optional fields instead of storing blanks', () => {
  const draft = normalizeDraft({ name: 'x', summary: 'y', install: '  ', notes: '' })
  assert.equal('install' in draft, false)
  assert.equal('notes' in draft, false)
})

test('normalizePatch treats null as clear and empty as clear', () => {
  assert.deepEqual(normalizePatch({ install: null, notes: '  ' }), { install: null, notes: null })
  assert.deepEqual(normalizePatch({}), {})
  assert.throws(() => normalizePatch({ name: '  ' }), /cannot be empty/)
})
