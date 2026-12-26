import { expect, it } from 'vitest';
import { hostPermissionRulesReaderSupport } from '@support/permissions/host-permission-rules-reader-support.js';

it('reads agent and session permission rules with the location', async (): Promise<void> => {
  const outcome = await hostPermissionRulesReaderSupport.readWithLocation();
  expect(outcome.rules).toEqual([
    ...hostPermissionRulesReaderSupport.rules.agent,
    ...hostPermissionRulesReaderSupport.rules.session,
  ]);
  expect(outcome.calls).toEqual([
    'agent:{"agentID":"a","location":{"directory":"/workspace"}}',
    'session:{"sessionID":"s"}',
  ]);
});

it('reads rules without a location and tolerates missing sources', async (): Promise<void> => {
  const outcome = await hostPermissionRulesReaderSupport.readWithoutLocation();
  expect(outcome.rules).toEqual(hostPermissionRulesReaderSupport.rules.session);
  expect(outcome.empty).toEqual([]);
  expect(outcome.inputs).toEqual([{ agentID: 'a' }]);
});

it('ignores malformed sources, null results, and read failures', async (): Promise<void> => {
  const outcome = await hostPermissionRulesReaderSupport.readMalformed();
  expect(outcome.malformedRules).toEqual([]);
  expect(outcome.nullRules).toEqual([]);
  expect(outcome.rejectedRules).toEqual([]);
});
