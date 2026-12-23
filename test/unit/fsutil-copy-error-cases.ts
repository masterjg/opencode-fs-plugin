import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type Case,
  expectCode,
  makeLink,
} from './fsutil-support.js';
import {
  type CopyOptions,
  copyTree,
} from '../../src/core/fsutil.js';
import {
  magic0o000,
  magic0o600,
  magic1,
  magic300,
} from '../magic-numbers.js';
import { eachSequential } from '../../src/core/sequential.js';

type CaseFn = (root: string) => Promise<void>;
type CopyFailure = readonly [
  string,
  string,
  CopyOptions,
  string,
];

const loopFailures = function loopFailures(source: string, root: string): readonly CopyFailure[] {
  return [
    [
      path.join(source, 'a'),
      path.join(
        root,
        'loop',
        'x',
      ),
      { concurrency: magic1 },
      'access',
    ],
    [
      path.join(source, 'a'),
      path.join(
        root,
        'loop',
        'x',
      ),
      { concurrency: magic1, update: true },
      'access',
    ],
  ];
};

const copyExistingBlocker = async function copyExistingBlocker(root: string, source: string): Promise<void> {
  await fs.mkdir(source);
  await fs.writeFile(path.join(source, 'a'), 'a');
  const blocker: string = path.join(root, 'blocker');
  await fs.writeFile(blocker, 'x');
  await expectCode(copyTree(
    source,
    blocker,
    { concurrency: magic1, recursive: true },
  ), 'exists');
};

const copyLoopFailures = async function copyLoopFailures(root: string, source: string): Promise<void> {
  await makeLink(
    root,
    'loop',
    'loop',
  );
  await eachSequential(loopFailures(source, root), async ([
    from,
    to,
    options,
    code,
  ]): Promise<void> => {
    await expectCode(copyTree(
      from,
      to,
      options,
    ), code);
  });
};

const copyLongAndUnreadable = async function copyLongAndUnreadable(root: string, source: string): Promise<void> {
  await makeLink(
    root,
    'src-link',
    path.join(source, 'a'),
  );
  await expectCode(
    copyTree(path.join(root, 'src-link'), path.join(root, 'x'.repeat(magic300)), {
      concurrency: magic1,
      dereference: false,
    }),
    'io',
  );
  const unreadable: string = path.join(root, 'unreadable.txt');
  await fs.writeFile(unreadable, 'x');
  await fs.chmod(unreadable, magic0o000);
  try {
    await expectCode(copyTree(
      unreadable,
      path.join(root, 'blocked-copy.txt'),
      { concurrency: magic1 },
    ), 'access');
  } finally {
    await fs.chmod(unreadable, magic0o600);
  }
};

const copyFailuresCase: CaseFn = async root => {
  const source: string = path.join(root, 'src');
  await copyExistingBlocker(root, source);
  await copyLoopFailures(root, source);
  await copyLongAndUnreadable(root, source);
};

const rows: readonly (readonly [string, CaseFn])[] = [
  ['maps copy failures for an existing target, a link loop and a long name', copyFailuresCase],
];

export const COPY_ERROR_CASES: readonly Case[] = rows.map(
  ([name, check]: readonly [string, CaseFn]): Case => [name, check],
);
