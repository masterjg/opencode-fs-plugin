import { expect, it } from 'vitest';
import { CommandRoots as AddCommandRoots } from '@/tools/system/command/add/command-roots.js';
import { ExternalRoots as AddExternalRoots } from '@/tools/system/command/add/external-roots.js';
import { Rule as AddRule } from '@/tools/system/command/add/rule.js';
import { Rules as AddRules } from '@/tools/system/command/add/rules.js';
import { BlockedHint } from '@/tools/system/command/guards/blocked-hint.js';
import { commandFixtures } from '@support/tools/system/command/command-fixtures.js';
import { Digits } from '@/core/support/numbers/digits.js';
import { HardDenyClasses } from '@/tools/system/command/guards/hard-deny-classes.js';
import { IsPolicyDocument } from '@/tools/system/command/guards/is-policy-document.js';
import { IsSafeExecName } from '@/tools/system/command/surface/is-safe-exec-name.js';
import type { Document as ProcagePolicyDocument } from '@/tools/system/command/procage/policy/document.js';
import { UnsupportedError as ProxyUnsupportedError } from '@/tools/system/command/proxy/unsupported-error.js';

const ruleAdder = new AddRules(new AddRule());

it('adds deduplicated access rules', (): void => {
  let doc: ProcagePolicyDocument = commandFixtures.policyDocument();
  const adder = new AddRule();
  doc = adder.add(
    doc,
    'read',
    '/outside/dir/',
  );
  doc = adder.add(
    doc,
    'read',
    '/outside/dir',
  );
  doc = adder.add(
    doc,
    'exec',
    '/outside/dir',
  );
  expect(doc.fs).toEqual([
    {
      access: 'read',
      target: { subpath: '/outside/dir' },
    },
    {
      access: 'exec',
      target: { subpath: '/outside/dir' },
    },
  ]);
});

it('adds rule lists and command roots', (): void => {
  let doc: ProcagePolicyDocument = commandFixtures.policyDocument();
  doc = ruleAdder.add(
    doc,
    'write',
    ['/one', '/two'],
  );
  doc = new AddCommandRoots(ruleAdder).add(doc, ['/cmd']);
  expect(doc.fs).toEqual(expect.arrayContaining([
    {
      access: 'write',
      target: { subpath: '/one' },
    },
    {
      access: 'write',
      target: { subpath: '/two' },
    },
    {
      access: 'read',
      target: { subpath: '/cmd' },
    },
    {
      access: 'exec',
      target: { subpath: '/cmd' },
    },
  ]));
});

it('adds external roots with read, write, and exec access', (): void => {
  let doc: ProcagePolicyDocument = commandFixtures.policyDocument();
  doc = new AddExternalRoots(ruleAdder).add(doc, ['/ext']);
  expect(doc.fs).toEqual([
    {
      access: 'read',
      target: { subpath: '/ext' },
    },
    {
      access: 'write',
      target: { subpath: '/ext' },
    },
    {
      access: 'exec',
      target: { subpath: '/ext' },
    },
  ]);
});

it('exposes hard-deny waiver classes and probes bare names', (): void => {
  expect(new HardDenyClasses().classes).toContain('secrets');
  const checker = new IsSafeExecName();
  expect(checker.isSafe('node-24.1_a+b')).toBe(true);
  expect(checker.isSafe('/bin/echo')).toBe(false);
  expect(checker.isSafe('echo hi')).toBe(false);
});

it('validates policy document structure', (): void => {
  const guard = new IsPolicyDocument();
  const valid: unknown = commandFixtures.policyDocument();
  expect(guard.isPolicyDocument(valid)).toBe(true);
  expect(guard.isPolicyDocument(null)).toBe(false);
  expect(guard.isPolicyDocument('not-a-record')).toBe(false);
  expect(guard.isPolicyDocument({
    fs: [],
    ipc: commandFixtures.ipc([]),
    net: Digits.one,
  })).toBe(false);
  expect(guard.isPolicyDocument({
    fs: {},
    ipc: commandFixtures.ipc([]),
    net: 'none',
  })).toBe(false);
  expect(guard.isPolicyDocument({
    fs: [],
    ipc: null,
    net: 'none',
  })).toBe(false);
  expect(guard.isPolicyDocument({
    fs: [],
    ipc: commandFixtures.ipc('no'),
    net: 'none',
  })).toBe(false);
});

it('builds mode-specific blocked hints', (): void => {
  const hints = new BlockedHint();
  expect(hints.build('proxy')).toContain('fs_command_network');
  expect(hints.build('disabled')).toContain('Networking is disabled');
  const error = new ProxyUnsupportedError('proxy gap');
  expect(error.name).toBe('UnsupportedError');
  expect(error.message).toBe('proxy gap');
});
