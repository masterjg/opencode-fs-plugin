import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  arrayOf,
  recordOf,
  stringArrayOf,
  stringOf,
} from '../values.js';
import type { CaseContext } from '../cases.js';
import type { CheckHook } from '../case-builder.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { ONE } from '../../src/core/numbers.js';
import type { PermissionAssertInput } from '../../src/core/permissions.js';
import type { RunSpecResult } from '../helpers.js';

const requested = (
  result: DeepReadonly<RunSpecResult<never>>,
  action: string,
): boolean => result.requests.some((request: PermissionAssertInput): boolean => request.action === action);
const metadataNames = (
  result: DeepReadonly<RunSpecResult<never>>,
  field: string,
): string[] => stringArrayOf(result.result.metadata[field], field)
  .map((entry: string): string => path.basename(entry))
  .sort();
export const listingCheck = (value: unknown, withTrashDir: boolean): CheckHook => {
  const record: Readonly<Record<string, unknown>> = recordOf(value, 'actionList');
  const field: string = stringOf(record.field, 'field');
  const names: readonly string[] = arrayOf(record.names, 'names')
    .map((item: unknown): string => stringOf(item, 'name'));
  const action: string = stringOf(record.action, 'action');
  return async (result, { root }: DeepReadonly<CaseContext>): Promise<void> => {
    expect(metadataNames(result, field)).toEqual(names);
    expect(requested(result, action)).toBe(true);
    if (withTrashDir) {
      expect(await fs.readdir(path.join(root, 'data/Trash/files'))).toEqual(names);
    }
  };
};
export const requestCheck = (value: unknown): CheckHook => {
  const [action, resources] = arrayOf(value, 'request');
  return (result): void => {
    expect(result.requests).toHaveLength(ONE);
    const [first] = result.requests;
    expect(first).toMatchObject({
      action: stringOf(action, 'action'),
      resources: arrayOf(resources, 'resources').map((item: unknown): string => stringOf(item, 'resource')),
    });
  };
};
