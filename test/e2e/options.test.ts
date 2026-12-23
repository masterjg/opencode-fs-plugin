import { describe } from 'vitest';
import { FILES } from './options-files.js';
import { register } from './options-support.js';

describe('filesystem option coverage', (): void => {
  register(FILES);
});
