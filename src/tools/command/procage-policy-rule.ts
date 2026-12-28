/** One filesystem access rule in a procage policy document. */
export interface ProcagePolicyRule {
  access: string;
  target: { subpath: string };
}
