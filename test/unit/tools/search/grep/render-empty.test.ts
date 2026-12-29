import { expect, it } from 'vitest';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { ExitCodes } from '@/core/exit-codes.js';
import { RenderGrepMatch } from '@/tools/search/grep/criteria/render-grep-match.js';

it('renders empty grep results', (): void => {
  const results = new BufferResultFactory();

  const renderer = new RenderGrepMatch(results);
  expect(renderer.empty()).toEqual(results.text(
    '',
    { files: CollectionSizes.empty, matched: false },
    ExitCodes.failure,
  ));
});
