import { expect, it } from 'vitest';
import { ExternalRoots as AddExternalRoots } from '@/tools/system/command/add/external-roots.js';
import { Rule as AddRule } from '@/tools/system/command/add/rule.js';
import { Rules as AddRules } from '@/tools/system/command/add/rules.js';
import { fixtures as commandFixtures } from '@support/tools/system/command/fixtures.js';
import type { Document as ProcagePolicyDocument } from '@/tools/system/command/procage/policy/document.js';

const EXPECTED_GLOB_RULES = [
  {
    access: 'write',
    target: { glob: '/work/**/settings' },
  },
  {
    access: 'read',
    target: { glob: '/work/**/settings' },
  },
  {
    access: 'read',
    target: { glob: '/home/*/cache/**' },
  },
  {
    access: 'write',
    target: { glob: '/home/*/cache/**' },
  },
  {
    access: 'exec',
    target: { glob: '/home/*/cache/**' },
  },
];

it('adds and deduplicates external glob rules', (): void => {
  const ruleAdder = new AddRules(new AddRule());
  let doc: ProcagePolicyDocument = commandFixtures.policyDocument();
  const rule = new AddRule();
  doc = rule.addGlob(
    doc,
    'write',
    '/work/**/settings',
  );
  doc = rule.addGlob(
    doc,
    'write',
    '/work/**/settings',
  );
  doc = ruleAdder.addGlobs(
    doc,
    'read',
    ['/work/**/settings'],
  );
  doc = new AddExternalRoots(ruleAdder).addGlobs(doc, ['/home/*/cache/**']);
  expect(doc.fs).toEqual(EXPECTED_GLOB_RULES);
});
