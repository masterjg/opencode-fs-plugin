import * as path from 'node:path';
import { expect, it } from 'vitest';
import { errorSupport } from '@support/error-support.js';
import { mktempSupport } from '@support/tools/fs-read/mktemp-support.js';
import { ONE } from '@/core/support/numbers/one.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const FIRST_BYTES = Buffer.from('aabb', 'hex');
const SECOND_BYTES = Buffer.from('ccdd', 'hex');

it('rejects templates without three trailing X characters', async (): Promise<void> => {
  await mktempSupport.withMktempFixture(async (fixture): Promise<void> => {
    await expect(mktempSupport.invoke(fixture, { template: 'plain' }))
      .rejects.toMatchObject({ code: 'invalid' });
    await expect(mktempSupport.invoke(fixture, { template: 'abXX' }))
      .rejects.toMatchObject({ code: 'invalid' });
  });
});

it('rejects multi-component templates and suffixes', async (): Promise<void> => {
  await mktempSupport.withMktempFixture(async (fixture): Promise<void> => {
    await expect(mktempSupport.invoke(fixture, { template: 'dir/aXXX' }))
      .rejects.toMatchObject({ code: 'invalid' });
    await expect(mktempSupport.invoke(fixture, { template: 'dir\\aXXX' }))
      .rejects.toMatchObject({ code: 'invalid' });
    await expect(mktempSupport.invoke(fixture, { template: 'dir\0aXXX' }))
      .rejects.toMatchObject({ code: 'invalid' });
    await expect(mktempSupport.invoke(fixture, { suffix: '.', template: 'ok.XXX' }))
      .rejects.toMatchObject({ code: 'invalid' });
    await expect(mktempSupport.invoke(fixture, { suffix: '..', template: 'ok.XXX' }))
      .rejects.toMatchObject({ code: 'invalid' });
  });
});

it('retries collisions with fresh suffixes', async (): Promise<void> => {
  let call: number = ZERO;
  const tokens: readonly Buffer[] = [FIRST_BYTES, SECOND_BYTES];
  const randomBytes = (size: number): Buffer => {
    const token: Buffer | undefined = tokens[call];
    call += ONE;
    return token ?? Buffer.alloc(size);
  };
  await mktempSupport.withMktempFixture(async (fixture): Promise<void> => {
    await fixture.write('m.aabb', 'taken');
    const result = await mktempSupport.invoke(fixture, { template: 'm.XXXX' });
    const candidate: string = mktempSupport.text(result).trimEnd();
    expect(path.basename(candidate)).toBe('m.ccdd');
    expect(result.metadata).toEqual({ directory: false, path: candidate });
  }, { randomBytes });
});

it('rejects after exhausting unique path attempts', async (): Promise<void> => {
  await mktempSupport.withMktempFixture(async (fixture): Promise<void> => {
    await fixture.write('m.aabb', 'taken');
    await expect(mktempSupport.invoke(fixture, { template: 'm.XXXX' })).rejects.toMatchObject({
      code: 'exists',
      message: 'could not create a unique temporary path.',
    });
  }, { randomBytes: (): Buffer => FIRST_BYTES });
});

it('maps non-collision creation and base mkdir failures', async (): Promise<void> => {
  await mktempSupport.withMktempFixture(async (fixture): Promise<void> => {
    await expect(mktempSupport.invoke(fixture, {})).rejects.toMatchObject({ code: 'access' });
  }, {
    runtimeOverrides: { open: errorSupport.failingFs('EACCES', 'open denied') },
  });
  await mktempSupport.withMktempFixture(async (fixture): Promise<void> => {
    await expect(mktempSupport.invoke(fixture, {})).rejects.toMatchObject({ code: 'access' });
  }, {
    runtimeOverrides: { mkdir: errorSupport.failingFs('EACCES', 'mkdir denied') },
  });
});
