// What went wrong in a Pi under test. Something this plugin tells another that isn't there waits unread, and Pi says so
// once: with the other installed and off it says nothing.
export const faults = <E extends { readonly kind: string }>(errors: readonly E[]): readonly E[] =>
	errors.filter(({ kind }) => kind !== "registry_undeclared");
