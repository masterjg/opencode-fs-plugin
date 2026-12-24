import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type CaseRun,
  externalGranted,
  nodeStage,
  parsed,
  type RunContext,
  runNode,
  runPipe,
} from './command-support-cli-runner.js';
import {
  delay,
  makeOutsideFile,
  type RunView,
  writeFileAt,
} from './command-support-cli-fixture.js';
import {
  makeOutside,
  pathExists,
  type RunSpecResult,
} from '../helpers.js';
import { expect } from 'vitest';
import { NUMBER_1500 } from '../numbers.js';
import { OCTAL_444 } from '../../src/core/numbers-base.js';
import { ONE } from '../../src/core/numbers.js';
import { runFreshNode } from './command-support-cli-fresh.js';
import { runtimeRoots } from '../setup-runtime.js';

const expectBlocked = (result: RunView, directory: string): void => {
  expect(parsed(result)).toMatchObject({
    exitCode: ONE,
    externalPaths: [],
    sandboxBlocked: true,
  });
  expect(externalGranted(result, directory)).toBe(false);
};

const runWriteScript = async function runWriteScript(
  file: string,
  body: string,
): Promise<RunSpecResult<unknown>> {
  const script = `require('fs').writeFileSync(${JSON.stringify(file)}, "${body}")`;
  return await runFreshNode(script);
};

const readonlyMode: number = OCTAL_444;

const makeReadonlyOutside = async function makeReadonlyOutside(): Promise<{ dir: string; file: string }> {
  const made = await makeOutsideFile('readonly.txt', 'ro\n');
  const changed: { dir: string; file: string } = { ...made };
  await fs.chmod(changed.file, readonlyMode);
  return changed;
};

const repeatedDeniedScript = (file: string): string => [
  "const fs=require('fs');try{fs.writeFileSync(",
  JSON.stringify(file),
  ',"no")}catch(e){console.error(e.message);}process.exit(1);',
].join('');

export const runCHooks = [
  async (): Promise<void> => {
    const outside = await makeOutsideFile('out.txt', 'old\n');
    const result = await runWriteScript(outside.file, 'ok');
    expectBlocked(result, outside.dir);
    expect(await fs.readFile(outside.file, 'utf8')).toBe('old\n');
  },
  async function readonlyWriteHook(): Promise<void> {
    const { dir: base, file: target } = await makeReadonlyOutside();
    const result = await runWriteScript(target, 'no');
    expectBlocked(result, base);
    expect(parsed(result).stderr).toMatch(/EACCES|EPERM|EROFS/u);
  },
  async (): Promise<void> => {
    const outside = await makeOutside();
    runtimeRoots().push(outside.dir);
    const fake = path.join(outside.dir, 'printed.txt');
    const quoted = JSON.stringify(fake);
    const script = [
      `console.log(${quoted});`,
      `console.error('EACCES: permission denied, open ' + ${JSON.stringify(quoted)});`,
      `console.error('path: ' + ${JSON.stringify(quoted)});`,
      'process.exit(1);',
    ].join('');
    const result = await runFreshNode(script);
    expect(externalGranted(result, fake)).toBe(false);
    expect(parsed(result).externalPaths).toEqual([]);
    expect(await fs.readFile(fake, 'utf8').catch((): string => 'missing')).toBe('missing');
  },
  async (): Promise<void> => {
    const { dir, file } = await makeReadonlyOutside();
    const result = await runFreshNode(repeatedDeniedScript(file));
    expectBlocked(result, dir);
  },
  async ({ root, sb }: RunContext): Promise<void> => {
    const out = path.join(root, 'child.alive');
    const script = [
      "const {spawn}=require('child_process'),fs=require('fs');",
      `const code='setTimeout(()=>require("fs").writeFileSync(${JSON.stringify(out)},"1"),1000)';`,
      'spawn(process.execPath,["-e",code],{detached:true,stdio:"ignore"}).unref();process.exit(0);',
    ].join('');
    await runNode(sb, script);
    await delay(NUMBER_1500);
    expect(await pathExists(out)).toBe(false);
  },
  async ({ root, sb }: RunContext): Promise<void> => {
    await writeFileAt(path.join(root, 'in.txt'), 'xyz\n');
    const result = await runPipe(sb, {
      stages: [
        { args: { paths: ['in.txt'] }, tool: 'cat' },
        nodeStage('process.stdin.pipe(process.stdout)'),
        { tool: 'cat' },
      ],
    });
    expect(result.result.stdout.toString()).toBe('xyz\n');
  },
] satisfies readonly CaseRun[];
