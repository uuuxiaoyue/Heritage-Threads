export type CollectionScope = "full" | "sample";
// Change the default here, or set VITE_COLLECTION_SCOPE in frontend/.env.local.
export const defaultScope: CollectionScope =
  import.meta.env.VITE_COLLECTION_SCOPE === "sample" ? "sample" : "full";
