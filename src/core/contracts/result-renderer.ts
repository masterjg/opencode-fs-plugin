import type { CodedError } from '../support/errors/coded-error.js';
import type { RenderedResult } from './rendered-result.js';
import type { Ro } from '../support/readonly/ro.js';
import type { ToolResult } from './tool-result.js';

/** Converts raw tool results and coded failures into host-facing responses. */
export interface ResultRenderer {
  render: (result: Ro<ToolResult>) => RenderedResult;
  renderError: (error: Ro<CodedError>, blocked?: boolean) => RenderedResult;
}
