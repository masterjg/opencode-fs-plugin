import { defineConformance } from './runner.js';
import { MANIFESTS } from './manifests/index.js';

for (const manifest of MANIFESTS) {
  defineConformance(manifest);
}
