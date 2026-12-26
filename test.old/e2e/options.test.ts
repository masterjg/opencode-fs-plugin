import { describe } from 'vitest';
import { FILES } from './options-files.js';
import { register } from './misc-tables.js';

describe('filesystem option coverage', (): void => {
  register(FILES);
});
