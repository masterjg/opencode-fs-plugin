import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  ALLOW,
  permissionRule,
} from './permission-rules-cases.js';
import { expect, it } from 'vitest';
import {
  PermissionGate,
  type PermissionRule,
} from '../../src/core/permissions.js';
import { makeSandbox } from '../helpers.js';
import { ROOT_CASES_A } from './permission-rules-root-cases-a.js';
import { ROOT_CASES_B } from './permission-rules-root-cases-b.js';
import { rootsFromRules } from '../../src/core/permission-rules.js';
import { TWO } from '../../src/core/numbers.js';

const expand = (value: string, root: string): string => value.replaceAll('ROOT', root);
const expandRule = function expandRule(rule: PermissionRule, root: string): PermissionRule {
  return {
    ...rule,
    resource: expand(rule.resource, root),
  };
};

it('derives existing external roots from permission rules', async (): Promise<void> => {
  const { root } = await makeSandbox('fs-permission-roots-');
  await Promise.all([
    fs.mkdir(path.join(root, 'a')),
    fs.mkdir(path.join(root, 'b')),
    fs.mkdir(path.join(root, 'work')),
  ]);
  const cases = [...ROOT_CASES_A, ...ROOT_CASES_B];
  await Promise.all(cases.map(async (item): Promise<void> => {
    const rules: readonly PermissionRule[] = item.rules.map(
      (rule: PermissionRule): PermissionRule => expandRule(rule, root),
    );
    const actual: readonly string[] = await rootsFromRules(rules, TWO);
    const expected: readonly string[] = item.expected.map((value: string): string => expand(value, root));
    expect(actual, item.name).toEqual(expected);
  }));
});

it('filters permission roots to existing directories', async (): Promise<void> => {
  const { root } = await makeSandbox('fs-permission-existing-');
  const dir: string = path.join(root, 'dir');
  const file: string = path.join(root, 'file');
  const missing: string = path.join(root, 'missing');
  const link: string = path.join(root, 'link');
  await Promise.all([
    fs.mkdir(dir),
    fs.writeFile(file, 'x'),
  ]);
  await fs.symlink(dir, link);
  const rules: readonly PermissionRule[] = [
    permissionRule(ALLOW, `${dir}/**`),
    permissionRule(ALLOW, `${file}/**`),
    permissionRule(ALLOW, `${link}/**`),
    permissionRule(ALLOW, `${missing}/**`),
  ];
  expect(await rootsFromRules(rules, TWO)).toEqual([dir]);
  expect(await rootsFromRules([], TWO)).toEqual([]);
});

it('exposes rules from a permission gate provider', async (): Promise<void> => {
  const context = {
    agent: 'a',
    id: 'i',
    messageID: 'm',
    sessionID: 's',
  };
  const rules: readonly PermissionRule[] = [permissionRule(ALLOW, '/tmp/a/**')];
  const provider = async (): Promise<readonly PermissionRule[]> => await Promise.resolve(rules);
  const assertPermission = async (): Promise<void> => await Promise.resolve();
  const same = (full: string): string => full;
  const provided = new PermissionGate(
    context,
    'fs_command',
    same,
    assertPermission,
    provider,
  );
  const plain = new PermissionGate(
    context,
    'fs_command',
    same,
    assertPermission,
  );
  expect(await provided.rules()).toEqual(rules);
  expect(await plain.rules()).toEqual([]);
});
