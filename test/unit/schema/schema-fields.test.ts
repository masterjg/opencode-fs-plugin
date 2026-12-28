import { expect, it } from 'vitest';
import { ArchiveModeField } from '@/core/schema/fields/archive-mode-field.js';
import { KeepInputField } from '@/core/schema/fields/keep-input-field.js';
import { MembersField } from '@/core/schema/fields/members-field.js';
import { OptionalAliasField } from '@/core/schema/fields/optional-alias-field.js';
import { OptionalFlagField } from '@/core/schema/fields/optional-flag-field.js';
import { OptionalNonemptyPathsField } from '@/core/schema/fields/optional-nonempty-paths-field.js';
import { OptionalStringArrayField } from '@/core/schema/fields/optional-string-array-field.js';
import { OverwriteOutputField } from '@/core/schema/fields/overwrite-output-field.js';
import { PathsAliasField } from '@/core/schema/fields/paths-alias-field.js';
import { PathsAliasPlainField } from '@/core/schema/fields/paths-alias-plain-field.js';
import { QuietHeadersField } from '@/core/schema/fields/quiet-headers-field.js';
import { ReadPathsField } from '@/core/schema/fields/read-paths-field.js';
import { RecursiveCopyField } from '@/core/schema/fields/recursive-copy-field.js';
import { RequiredPathsField } from '@/core/schema/fields/required-paths-field.js';
import { SourceAliasField } from '@/core/schema/fields/source-alias-field.js';
import { SourcesField } from '@/core/schema/fields/sources-field.js';
import { StringArrayField } from '@/core/schema/fields/string-array-field.js';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';
import { VerboseHeadersField } from '@/core/schema/fields/verbose-headers-field.js';
import { VerboseMembersField } from '@/core/schema/fields/verbose-members-field.js';

const builder = new TypeBoxSchemaBuilder();

it('builds required and optional string list fields', (): void => {
  expect(new StringArrayField(builder).build().type).toBe('array');
  expect(new RequiredPathsField(builder).build().type).toBe('array');
  expect(new OptionalStringArrayField(builder, 'Files.').build().type).toBe('array');
  expect(new OptionalNonemptyPathsField(builder).build().type).toBe('array');
  expect(new MembersField(builder).build().type).toBe('array');
  expect(new ReadPathsField(builder).build().type).toBe('array');
  expect(new SourcesField(builder).build().type).toBe('array');
});

it('builds optional flags and alias fields', (): void => {
  expect(new OptionalAliasField(builder, 'Alias.').build()).toMatchObject({ type: 'string' });
  expect(new OptionalAliasField(
    builder,
    'Alias.',
    false,
  ).build()).toMatchObject({ type: 'string' });
  expect(new OptionalFlagField(builder, 'Flag.').build()).toMatchObject({ type: 'boolean' });
  expect(new SourceAliasField(builder).build()).toMatchObject({ type: 'string' });
  expect(new PathsAliasField(builder).build()).toMatchObject({ type: 'string' });
  expect(new PathsAliasPlainField(builder).build()).toMatchObject({ type: 'string' });
  expect(new RecursiveCopyField(builder).build()).toMatchObject({ type: 'boolean' });
  expect(new QuietHeadersField(builder).build()).toMatchObject({ type: 'boolean' });
  expect(new VerboseHeadersField(builder).build()).toMatchObject({ type: 'boolean' });
  expect(new OverwriteOutputField(builder).build()).toMatchObject({ type: 'boolean' });
  expect(new KeepInputField(builder).build()).toMatchObject({ type: 'boolean' });
  expect(new VerboseMembersField(builder).build()).toMatchObject({ type: 'boolean' });
  expect(new ArchiveModeField(builder, 'Mode.').build()).toHaveProperty('anyOf');
});
