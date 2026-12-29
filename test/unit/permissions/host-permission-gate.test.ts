import { expect, it } from 'vitest';
import { support as permissionGateSupport } from '@support/permissions/gate/support.js';
import { SequenceIndexes } from '@/core/support/sequence-indexes.js';

it('asserts host permission gate scenarios', async (): Promise<void> => {
  const outcomes = await permissionGateSupport.runAll();
  for (const item of outcomes) {
    expect(item.requests, item.name).toEqual(item.expected);
    expect(item.raw, item.name).toHaveLength(item.expected.length);
  }
  expect(outcomes[SequenceIndexes.first]?.raw[SequenceIndexes.first]).toMatchObject({
    action: 'fs_cp',
    agent: 'a',
    resources: ['dir/file'],
    save: ['dir/file'],
    sessionID: 's',
    source: {
      id: 'i',
      messageID: 'm',
      type: 'tool',
    },
  });
});

it('reads rules from an optional reader and defaults to empty rules', async (): Promise<void> => {
  const outcome = await permissionGateSupport.readRules();
  expect(outcome.absent).toEqual([]);
  expect(outcome.provided).toEqual(permissionGateSupport.expectedRules);
  expect(outcome.identities).toEqual([permissionGateSupport.context]);
});
