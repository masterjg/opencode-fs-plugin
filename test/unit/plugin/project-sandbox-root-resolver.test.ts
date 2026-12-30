import { expect, it } from 'vitest';
import { ProjectSandboxRootResolver } from '@/plugin/project-sandbox-root-resolver.js';
import type { RootContext } from '@/plugin/root-context.js';

/**
 * Handles the context operation.
 *
 * @param canonical The canonical input.
 * @param directory The directory input.
 * @returns The resulting value.
 */
const context = (canonical: string, directory: string): RootContext => ({
  location: {
    directory,
    project: { canonical },
  },
});

it('prefers the canonical project root over the location directory', (): void => {
  const resolved: string = new ProjectSandboxRootResolver().resolve(
    context('/canonical/repo', '/location/repo'),
  );
  expect(resolved).toBe('/canonical/repo');
});

it('falls back to the location directory when the canonical root is empty', (): void => {
  const resolved: string = new ProjectSandboxRootResolver().resolve(
    context('', '/location/repo'),
  );
  expect(resolved).toBe('/location/repo');
});

it('rejects contexts without any usable root', (): void => {
  const resolver = new ProjectSandboxRootResolver();
  let caught: unknown;
  try {
    resolver.resolve(context('', ''));
  } catch (error: unknown) {
    caught = error;
  }
  expect(caught).toMatchObject({
    code: 'empty',
    message: 'opencode-fs-plugin: could not determine a sandbox root.',
  });
});
