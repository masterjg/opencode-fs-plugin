import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import type { FixtureOp } from './types.js';
import { NO_VALUE } from '../../src/core/absent.js';

type WriteOp = Extract<FixtureOp, { op: 'write' | 'writeBase64' }>;
type SkipOp = Extract<FixtureOp, { op: 'tool' | 'job' }>;
type PlainOp = Exclude<FixtureOp, SkipOp>;

/** Writes one file fixture from text or base64 data. */
const writeFixture = async (fixture: WriteOp, full: string): Promise<void> => {
  const data: string | Buffer = fixture.op === 'write' ? fixture.content : Buffer.from(fixture.data, 'base64');
  await fs.writeFile(full, data);
  if (fixture.mode !== NO_VALUE) {
    await fs.chmod(full, fixture.mode);
  }
};

/** Applies one declarative fixture operation. */
export const applyFixture = async function applyFixture(fixture: PlainOp, root: string): Promise<void> {
  const full: string = path.join(root, fixture.path);
  if (fixture.op === 'mkdir') {
    await fs.mkdir(full, { recursive: true });
    return;
  }
  await fs.mkdir(path.dirname(full), { recursive: true });
  if (fixture.op === 'chmod') {
    await fs.chmod(full, fixture.mode);
    return;
  }
  if (fixture.op === 'utimes') {
    await fs.utimes(
      full,
      new Date(fixture.atime),
      new Date(fixture.mtime),
    );
    return;
  }
  if (fixture.op === 'symlink') {
    await fs.symlink(fixture.target, full);
    return;
  }
  await writeFixture(fixture, full);
};
