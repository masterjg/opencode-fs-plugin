import { expect, it } from 'vitest';
import { curlSystemSupport } from '@support/tools/system/network/curl-system-support.js';
import { IdTool } from '@/tools/system/id-tool.js';

const PASSWD_PATH = '/etc/passwd';

it('exposes the id tool and reads default identity files through runtime overrides', async (): Promise<void> => {
  const tool = new IdTool();
  expect(tool.description).toContain('uid');
  expect(tool).toMatchObject({
    mutates: false,
    name: 'id',
    pipeable: false,
    schema: { type: 'object' },
  });

  /**
   * Reads the file.
   *
   * @param file The file input.
   * @returns The resulting value.
   */
  const readFile = async (file: string): Promise<string> => {
    await Promise.resolve();
    return file === PASSWD_PATH
      ? 'root:x:0:0::/root:/bin/sh\nuser:x:1000:1000::/home/user:/bin/sh\n'
      : 'root:x:0:\nusers:x:1000:user\n';
  };
  await curlSystemSupport.withFixture(async (fixture): Promise<void> => {
    const result = await curlSystemSupport.calls(tool, fixture).invoke({ only: 'user' });
    expect(curlSystemSupport.text(result)).toMatch(/^\d+\n$/u);
    const uid: unknown = result.metadata.uid;
    expect(typeof uid).toBe('number');
    expect(fixture.permission.trusted).toContainEqual(['*']);
  }, { fs: { readFile } });
});
