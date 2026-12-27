/** One filesystem access rule in a procage policy document. */
export interface PolicyRule {
  access: string;
  target: { subpath: string };
}
