import { expect, it } from 'vitest';
import { FlagDetector as BackgroundFlagDetector } from '@/core/execution/background/flag-detector.js';
import {
  FlagSchemaDecorator as BackgroundFlagSchemaDecorator,
} from '@/core/execution/background/flag-schema-decorator.js';
import { JobBackgroundRunner } from '@/core/execution/background/job-background-runner.js';
import { support as jobSupport } from '@support/jobs/support.js';
import { schema } from '@support/schema.js';
import { TimeUnits } from '@/core/time-units.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';
import { TypeBoxSchemaParser } from '@/core/schema/type-box-schema-parser.js';

const SAMPLE_SCHEMA_PARAM = 1;

const JOB_WAIT_TIMEOUT_MS = TimeUnits.millisecondsPerSecond;

it('detects boolean background flags on object payloads', (): void => {
  const detector = new BackgroundFlagDetector();
  expect(detector.isBackground(null)).toBe(false);
  expect(detector.isBackground('text')).toBe(false);
  expect(detector.isBackground({})).toBe(false);
  expect(detector.isBackground({ background: false })).toBe(false);
  expect(detector.isBackground({ background: true })).toBe(true);
});

it('decorates tool schemas with optional background controls', (): void => {
  const builder = new TypeBoxSchemaBuilder();
  const decorator = new BackgroundFlagSchemaDecorator(builder);
  const parser = new TypeBoxSchemaParser();
  const decorated: TSchema = decorator.decorate(schema);
  expect(parser.parse(
    decorated,
    {
      background: true,
      name: 'value',
    },
    'demo input',
  )).toEqual({
    background: true,
    name: 'value',
  });
  expect((): unknown => parser.parse(
    decorated,
    {
      background: 'yes',
      name: 'value',
    },
    'demo input',
  )).toThrow('Invalid demo input');
  const withParams: TSchema = { ...schema, params: [SAMPLE_SCHEMA_PARAM] };
  expect(decorator.decorate(withParams)).toMatchObject({ type: 'object' });
  const bare: TSchema = { ...schema };
  Reflect.deleteProperty(bare, 'params');
  expect(decorator.decorate(bare)).toMatchObject({ type: 'object' });
});

it('starts background jobs and renders a job handle response', async (): Promise<void> => {
  await jobSupport.withManager({}, async (fixture): Promise<void> => {
    const runner = new JobBackgroundRunner({ jobs: fixture.manager });
    const gate = jobSupport.hold();
    const started = await runner.start({
      owner: 'session',

      /**
       * Runs the configured value.
       *
       * @returns The resulting value.
       */
      run: async (): Promise<typeof jobSupport.ok> => await gate.promise,
      tool: 'demo',
    });
    expect(started.status.state).toBe('running');
    expect(started.rendered.metadata).toMatchObject({
      background: true,
      jobId: started.status.id,
      ok: true,
      statusPath: started.status.statusPath,
    });
    expect(started.rendered.content).toContain(`"jobId": "${started.status.id}"`);
    gate.release(jobSupport.ok);
    const waited = await fixture.manager.wait(
      started.status.id,
      JOB_WAIT_TIMEOUT_MS,
      'session',
    );
    expect(waited.status.state).toBe('completed');
  });
});
