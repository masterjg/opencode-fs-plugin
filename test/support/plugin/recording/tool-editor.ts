import type { EditorWriter as ToolEditorWriter } from '@/plugin/tool/editor-writer.js';

type EditorTool = Parameters<ToolEditorWriter['add']>[number];
type EditorNamespace = Parameters<ToolEditorWriter['namespace']>[number];

/**
 * Editor double recording namespace declarations and registered tools.
 */
export class ToolEditor implements ToolEditorWriter {
  public readonly namespaces: EditorNamespace[] = [];

  public readonly tools: EditorTool[] = [];

  /**
   * Adds the configured value.
   *
   * @param tool The tool input.
   */
  public add(tool: EditorTool): void {
    this.tools.push(tool);
  }

  /**
   * Handles the namespace operation.
   *
   * @param namespace The namespace input.
   */
  public namespace(namespace: EditorNamespace): void {
    this.namespaces.push(namespace);
  }
}
