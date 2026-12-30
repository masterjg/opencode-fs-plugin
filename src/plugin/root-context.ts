/**
 * Host location data available when the plugin starts.
 */
export interface RootContext {
  readonly location: {
    readonly directory: string;
    readonly project: { readonly canonical: string };
  };
}
