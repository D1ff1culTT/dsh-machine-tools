/**
 * Register the test-only `.js` → `.ts` resolve hook.
 *
 * `node --import ./tests/register-hook.mjs` runs this before the test file, so
 * every relative `.js` specifier in `src/` resolves to its TypeScript source.
 *
 * @module dsh-machine-tools/tests/register-hook
 */
import { register } from 'node:module'

register('./ts-resolve-hook.mjs', import.meta.url)
