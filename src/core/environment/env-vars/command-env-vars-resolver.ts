/** Resolves and validates command environment variable maps. */
export interface CommandEnvVarsResolver {
  readonly resolve: (raw: unknown, label?: string) => Readonly<Record<string, string>>;
}
