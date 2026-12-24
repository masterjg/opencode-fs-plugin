import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  expectNoMarker,
  failEnvFile,
  rejectEnvFile,
} from './command-env-support.js';
import type { CaseRun } from './command-support-cli-runner.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import type { EnvContext } from './command-env-a-builders.js';
import { expect } from 'vitest';
import { mv } from '../magic-numbers.js';
import { pathExists } from '../helpers.js';
import { writeFileAt } from './command-support-cli-fixture.js';
interface RejectFileFields {
  readonly content: string;
  readonly fileName: string;
  readonly marker: string;
}
type RejectExpectation = Readonly<{ chmod: boolean; code: string }>;
export type RejectSpec = RejectFileFields & RejectExpectation;

export const rejectEnvCase = (
  spec: DeepReadonly<RejectSpec>,
): CaseRun => async ({ root, sb }: EnvContext): Promise<void> => {
  const file = await writeFileAt(path.join(root, spec.fileName), spec.content);
  if (spec.chmod) {
    await fs.chmod(file, mv('magic0o000'));
  }
  const marker: string = await rejectEnvFile({
    code: spec.code,
    context: { root, sb },
    file,
    markerName: spec.marker,
  });
  expect(await pathExists(marker)).toBe(false);
};

const missingEnvFilesCase = function missingEnvFilesCase(): CaseRun {
  return async ({ root, sb }: EnvContext): Promise<void> => {
    const cases: readonly { readonly code: string; readonly file: string }[] = [
      { code: 'not-found', file: path.join(root, 'missing.env') },
      { code: 'not-file', file: root },
      { code: 'not-file', file: '/dev/null' },
    ];
    await eachSequential(cases.entries(), async ([index, item]): Promise<void> => {
      const outcome = await failEnvFile({
        context: { root, sb },
        file: item.file,
        markerName: `spawned-${String(index)}`,
      });
      expect(outcome.error).toMatchObject({ code: item.code });
      expect(outcome.message).toContain('commandEnvFiles[0] ("');
      await expectNoMarker(outcome);
    });
  };
};

export const rejectedFilesEnvCase = async function rejectedFilesEnvCase(context: EnvContext): Promise<void> {
  const missing = missingEnvFilesCase();
  await missing(context);
  if (process.getuid?.() !== mv('magic0')) {
    await rejectEnvCase({
      chmod: true,
      code: 'access',
      content: 'FS_ENV_UNREADABLE=1\n',
      fileName: 'unreadable.env',
      marker: 'spawned-unreadable',
    })(context);
  }
};

export const malformedEnvCase = (secret: string): CaseRun => async ({ root, sb }: EnvContext): Promise<void> => {
  const cases: readonly { readonly content: string; readonly match: RegExp }[] = [
    { content: `FS_ENV_OK=1\nBROKEN LINE ${secret}\n`, match: /line 2: expected KEY=VALUE/u },
    { content: `PATH=${secret}\n`, match: /cannot set PATH/u },
    { content: `FS_ENV_SECRET=${secret}\0tail\n`, match: /line 1: FS_ENV_SECRET must not contain NUL/u },
    { content: `FS_ENV_SECRET="${secret}\n`, match: /line 1: unterminated double-quoted value/u },
  ];
  await eachSequential(cases.entries(), async ([index, item]): Promise<void> => {
    const file = await writeFileAt(path.join(root, `bad-${String(index)}.env`), item.content);
    const outcome = await failEnvFile({
      context: { root, sb },
      file,
      markerName: `spawned-bad-${String(index)}`,
    });
    expect(outcome.error).toMatchObject({ code: 'invalid' });
    expect(outcome.message).toMatch(item.match);
    expect(outcome.message).not.toContain(secret);
    await expectNoMarker(outcome);
  });
};
