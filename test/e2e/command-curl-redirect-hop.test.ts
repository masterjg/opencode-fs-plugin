import {
  denyPermission,
  loadPlugin,
  sandbox,
  toolNamed,
} from './command-security-support-env.js';
import { expect, vi } from 'vitest';
import { getRuntime, withRuntime } from '../../src/core/runtime.js';
import { makeToolContext, runSpec } from '../helpers.js';
import {
  suite,
  suiteCase,
  type SuiteCase,
} from './command-security-support.js';
import { curlTool } from '../../src/tools/curl.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { mv } from '../magic-numbers.js';
import { NO_VALUE } from '../../src/core/absent.js';
import type { PermissionAssertInput } from '../../src/core/permissions.js';
import { sameFixture } from './command-security-support-http.js';
const HOP_CASES: SuiteCase[] = [
  suiteCase('rejects an HTTPS to HTTP redirect before the second request', async (): Promise<void> => {
    const fetchMock = vi.fn(async (): Promise<Response> => {
      await Promise.resolve();
      return new Response(null, {
        headers: { location: 'http://example.com/next' },
        status: mv('magic302'),
      });
    });
    const sb = await sandbox();
    await expect(
      withRuntime(
        { ...getRuntime(), fetch: fetchMock },
        async (): Promise<unknown> => await runSpec(
          curlTool,
          { url: 'https://example.com/start' },
          sb,
        ),
      ),
    ).rejects.toMatchObject({ code: 'unsupported' });
    expect(fetchMock).toHaveBeenCalledTimes(mv('magic1'));
  }),
  suiteCase('propagates a denied permission on a redirect hop', async (): Promise<void> => {
    const fixture = await sameFixture(
      mv('magic302'),
      NO_VALUE,
      '/blocked',
    );
    const loaded = await loadPlugin('fs-curl-hop-');
    denyPermission(
      loaded,
      (request: DeepReadonly<PermissionAssertInput>): boolean => request.resources.includes(`${fixture.url}/blocked`),
      'redirect hop denied',
    );
    await expect(
      toolNamed(loaded.tools, 'curl').execute({ url: `${fixture.url}/start` }, makeToolContext()),
    ).rejects.toThrow('redirect hop denied');
  }),
];

suite('curl redirect security', HOP_CASES);
