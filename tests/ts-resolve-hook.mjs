/**
 * Test-only resolve hook: map a relative `./x.js` specifier to the `./x.ts` or
 * `./x.tsx` source beside it.
 *
 * The package's source uses `.js` specifiers (the NodeNext convention, so the
 * emitted `.d.ts` and bundled output stay valid). Node's type-stripping loader
 * does not perform TypeScript's `.js` → `.ts` substitution, so running a test
 * against `src/` needs this one rule.
 *
 * @module dsh-machine-tools/tests/ts-resolve-hook
 */
import { accessSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/**
 * Resolve a relative `.js` specifier to its TypeScript source when one exists.
 * @param specifier - the imported specifier.
 * @param context - Node's resolve context.
 * @param nextResolve - the default resolver.
 * @returns the resolved module.
 */
export async function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith('.') && specifier.endsWith('.js')) {
    for (const extension of ['.ts', '.tsx']) {
      const candidate = new URL(specifier.replace(/\.js$/, extension), context.parentURL)
      try {
        accessSync(fileURLToPath(candidate))
        return nextResolve(candidate.href, context)
      } catch {
        // Try the next extension, then fall through to the default resolver.
      }
    }
  }
  return nextResolve(specifier, context)
}
