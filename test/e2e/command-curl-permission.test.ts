import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  loadPlugin,
  outside,
  toolNamed,
} from './command-security-support-env.js';
import { suite, type SuiteCase } from './command-security-support.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { denyAllPermission } from './command-mock-runtime.js';
import { expect } from 'vitest';
import { makeToolContext } from '../helpers.js';
import { NO_VALUE } from '../../src/core/absent.js';
import type { PermissionAssertInput } from '../../src/core/permissions.js';
import { textServer } from './command-security-support-http.js';

const CURL_PERMISSION_SUITE = 'curl permission propagation';

type LoadedPlugin = DeepReadonly<Awaited<ReturnType<typeof loadPlugin>>>;

/** Executes the plugin curl tool with a URL and optional output path. */
const execCurl = async function execCurl(loaded: LoadedPlugin, url: string, output?: string): Promise<unknown> {
  const input: Record<string, unknown> = output === NO_VALUE ? { url } : { output, url };
  return await toolNamed(loaded.tools, 'curl').execute(input, makeToolContext());
};

const CASES: readonly SuiteCase[] = [
  [
    'propagates a webfetch denial through plugin execute',
    async (): Promise<void> => {
      const loaded = await loadPlugin('fs-curl-deny-');
      denyAllPermission(loaded.harness);
      await expect(
        toolNamed(loaded.tools, 'curl').execute({ url: 'https://example.com/' }, makeToolContext()),
      ).rejects.toThrow('permission denied by test');
    },
  ],
  [
    'gates external curl output on the containing directory',
    async (): Promise<void> => {
      const loaded = await loadPlugin('fs-curl-out-boundary-');
      const fixture = await textServer('body');
      const realOutside: string = await fs.realpath((await outside()).dir);
      const requests: PermissionAssertInput[] = [];
      loaded.harness.context.permission.assert = async (request: PermissionAssertInput): Promise<void> => {
        await Promise.resolve();
        requests.push(request);
      };

      await execCurl(
        loaded,
        `${fixture.url}/body`,
        path.join(realOutside, 'out.txt'),
      );

      const external: PermissionAssertInput | undefined = requests.find(
        (request: PermissionAssertInput): boolean => request.action === 'external_directory',
      );
      expect(external?.resources).toEqual([`${realOutside}/*`]);
      expect(await fs.readFile(path.join(realOutside, 'out.txt'), 'utf8')).toBe('body');
    },
  ],
  [
    'propagates an external output denial through plugin execute',
    async (): Promise<void> => {
      const outsideValue = await outside();
      const loaded = await loadPlugin('fs-curl-out-deny-');
      const fixture = await textServer('body');
      loaded.harness.context.permission.assert = async (request: PermissionAssertInput): Promise<void> => {
        await Promise.resolve();
        if (request.action === 'external_directory') {
          throw new Error('external denied by test');
        }
      };
      await expect(execCurl(
        loaded,
        `${fixture.url}/body`,
        path.join(outsideValue.dir, 'out.txt'),
      )).rejects.toThrow(
        'external denied by test',
      );
    },
  ],
];

suite(CURL_PERMISSION_SUITE, CASES);
