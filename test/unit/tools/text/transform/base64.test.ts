import { expect, it } from 'vitest';
import { LineWrapper as Base64LineWrapper } from '@/tools/text/transform/base64/line-wrapper.js';
import { Base64Tool } from '@/tools/text/transform/base64-tool.js';
import { FIVE } from '@/core/support/numbers/digits/five.js';
import { FOUR } from '@/core/support/numbers/digits/four.js';
import { toolFixtureSupport as textToolSupport } from '@support/tools/text/tool-fixture-support.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

it('exposes base64 tool metadata and schema', (): void => {
  const tool = new Base64Tool();
  expect(tool.name).toBe('base64');
  expect(tool.mutates).toBe(false);
  expect(tool.pipeable).toBe('source');
  expect(tool.description).toContain('base64');
  expect(tool.schema).toBeDefined();
});

it('wraps base64 text at custom and zero widths', (): void => {
  const wrapper = new Base64LineWrapper();
  expect(wrapper.wrap('abcdef', FOUR)).toBe('abcd\nef\n');
  expect(wrapper.wrap('abc', ZERO)).toBe('abc\n');
});

it('encodes base64 files and stdin with wrapping modes', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    await fixture.write('hello.txt', 'hello');
    const tool = new Base64Tool();
    const fileResult = await textToolSupport.invoke(tool, fixture, {
      paths: ['hello.txt'],
    });
    expect(textToolSupport.text(fileResult)).toBe('aGVsbG8=\n');
    expect(fileResult.metadata).toEqual({ bytes: FIVE, encoded: true });
    const wrapped = await textToolSupport.invoke(tool, fixture, { wrap: FOUR }, {
      stdin: textToolSupport.stdin(fixture, 'hello'),
    });
    expect(textToolSupport.text(wrapped)).toBe('aGVs\nbG8=\n');
    const unwrapped = await textToolSupport.invoke(tool, fixture, { wrap: ZERO }, {
      stdin: textToolSupport.stdin(fixture, 'hello'),
    });
    expect(textToolSupport.text(unwrapped)).toBe('aGVsbG8=\n');
  });
});

it('decodes base64 stdin with and without ignored garbage', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    const tool = new Base64Tool();
    const cleaned = await textToolSupport.invoke(tool, fixture, { decode: true }, {
      stdin: textToolSupport.stdin(fixture, 'aGVs bG8=\n'),
    });
    expect(textToolSupport.text(cleaned)).toBe('hello');
    expect(cleaned.metadata).toEqual({ bytes: FIVE, encoded: false });
    const garbage = await textToolSupport.invoke(
      tool,
      fixture,
      { decode: true, ignoreGarbage: true },
      { stdin: textToolSupport.stdin(fixture, 'a!G@VsbG8=') },
    );
    expect(textToolSupport.text(garbage)).toBe('hello');
  });
});

it('rejects invalid base64 input lengths and alphabets', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    const tool = new Base64Tool();
    await expect(textToolSupport.invoke(tool, fixture, { decode: true }, {
      stdin: textToolSupport.stdin(fixture, 'A'),
    })).rejects.toMatchObject({ code: 'invalid' });
    await expect(textToolSupport.invoke(tool, fixture, { decode: true }, {
      stdin: textToolSupport.stdin(fixture, '!!!!'),
    })).rejects.toMatchObject({ code: 'invalid' });
  });
});

it('rejects base64 without files or stdin', async (): Promise<void> => {
  await textToolSupport.withTextFixture(async (fixture): Promise<void> => {
    await expect(textToolSupport.invoke(
      new Base64Tool(),
      fixture,
      {},
    ))
      .rejects.toMatchObject({ code: 'invalid' });
  });
});
