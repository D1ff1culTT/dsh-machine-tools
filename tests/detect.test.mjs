import assert from 'node:assert/strict'
import { test } from 'node:test'
import { commandOf, installHint } from '../src/detect-patterns.ts'
import { isProbeableCommand } from '../src/probe.ts'

test('installHint recognizes common installers', () => {
  const cases = [
    'npm install -g typescript',
    'pnpm add -g @scope/cli',
    'pip install requests',
    'uv tool install ruff',
    'winget install BurntSushi.ripgrep.MSVC',
    'choco install ffmpeg',
    'scoop install jq',
    'cargo install ripgrep',
    'go install golang.org/x/tools/gopls@latest',
    'brew install jq',
    'apt-get install -y curl',
    'git clone https://example.com/repo.git',
    'docker pull alpine',
    'npx playwright',
  ]
  for (const command of cases) {
    assert.notEqual(installHint(command), undefined, command)
  }
})

test('installHint ignores reads, tests, and builds', () => {
  for (const command of [
    'ls -la',
    'npm test',
    'npm run build',
    'npm ls -g',
    'git status',
    'pip list',
    'which rg',
  ]) {
    assert.equal(installHint(command), undefined, command)
  }
})

test('installHint returns the matching line of a multi-line script', () => {
  assert.equal(installHint('cd /tmp\nnpm install -g foo\necho done'), 'npm install -g foo')
})

test('commandOf reads the first shell-shaped argument', () => {
  assert.equal(commandOf({ command: 'ls' }), 'ls')
  assert.equal(commandOf({ cmd: 'ls' }), 'ls')
  assert.equal(commandOf({ command: '  ' }), undefined)
  assert.equal(commandOf({ other: 1 }), undefined)
  assert.equal(commandOf(undefined), undefined)
})

test('isProbeableCommand accepts a bare executable and rejects shell expressions', () => {
  assert.equal(isProbeableCommand('ripgrep'), true)
  assert.equal(isProbeableCommand('C:\\tools\\rg.exe'), true)
  assert.equal(isProbeableCommand('npm install -g x'), false)
  assert.equal(isProbeableCommand('echo $PATH'), false)
  assert.equal(isProbeableCommand(''), false)
})
