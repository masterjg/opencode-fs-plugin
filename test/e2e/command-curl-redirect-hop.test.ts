import { expect, vi } from 'vitest';
import { getRuntime, withRuntime } from '../../src/core/runtime.js';
import {
  loadPlugin,
  sandbox,
  toolNamed,
} from './command-security-support-env.js';
import { magic1, magic302 } from '../magic-numbers.js';
import { makeToolContext, runSpec } from '../helpers.js';
import { suite, type SuiteCase } from './command-security-support.js';
import { curlTool } from '../../src/tools/curl.js';
import { NO_VALUE } from '../../src/core/absent.js';
import type { PermissionAssertInput } from '../../src/core/permissions.js';
import { sameFixture } from './command-security-support-http.js';

const CASES: readonly SuiteCase[] = [
  [
    'rejects an HTTPS to HTTP redirect before the second request',
    async (): Promise<void> => {
      const fetchMock = vi.fn(async (): Promise<Response> => {
        await Promise.resolve();
        return new Response(null, {
          headers: { location: 'http://example.com/next' },
          status: magic302,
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
      expect(fetchMock).toHaveBeenCalledTimes(magic1);
    },
  ],
  [
    'propagates a denied permission on a redirect hop',
    async (): Promise<void> => {
      const loaded = await loadPlugin('fs-curl-hop-');
      const fixture = await sameFixture(
        magic302,
        NO_VALUE,
        '/blocked',
      );
      loaded.harness.context.permission.assert = async (request: PermissionAssertInput): Promise<void> => {
        await Promise.resolve();
        if (request.resources.includes(`${fixture.url}/blocked`)) {
          throw new Error('redirect hop denied');
        }
      };

      await expect(
        toolNamed(loaded.tools, 'curl').execute({ url: `${fixture.url}/start` }, makeToolContext()),
      ).rejects.toThrow('redirect hop denied');
    },
  ],
];

suite('curl redirect security', CASES);
