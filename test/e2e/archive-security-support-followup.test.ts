import * as support from './archive-security-support-api.js';
import {
  cpioSourceTest,
  interruptedWriteTest,
  notFileCodesTest,
  partialWritesTest,
  tarCreateNamesTest,
} from './archive-security-support-followup-actions.js';
import {
  dirMemberTest,
  exclusionTest,
  safeNamesTest,
} from './archive-security-support-followup-extra-actions.js';
import type { DeepReadonly } from '../../src/core/readonly.js';

support.defineArchiveTests([
  [
    'follow-up hardening',
    'gates a cpio file source by its containing external directory',
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => await cpioSourceTest(fixture),
  ],
  [
    'follow-up hardening',
    'preserves stable not-file codes for ar and dd directory outputs',
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => await notFileCodesTest(fixture),
  ],
  [
    'follow-up hardening',
    'retries partial writes and rejects zero progress',
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => await partialWritesTest(fixture),
  ],
  [
    'follow-up hardening',
    'surfaces an aborted signal as interrupted before writing',
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => await interruptedWriteTest(fixture),
  ],
  [
    'follow-up hardening',
    'honors tar create directory and nested source member names',
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => await tarCreateNamesTest(fixture),
  ],
  [
    'follow-up hardening',
    'falls back to safe tar member names for traversing and external sources',
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => await safeNamesTest(fixture),
  ],
  [
    'follow-up hardening',
    'keeps tar exclusion and bounded traversal order',
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => await exclusionTest(fixture),
  ],
  [
    'follow-up hardening',
    'refuses a directory member final symlink even when external is allowed',
    async (fixture: DeepReadonly<support.Fixture>): Promise<void> => await dirMemberTest(fixture),
  ],
]);
