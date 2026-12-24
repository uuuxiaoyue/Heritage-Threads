const files = import.meta.glob("../../../../data/overview/{display_names,material_groups,details,silk_terms}.json", {
  eager: true, import: "default"
});
export const overviewData = Object.fromEntries(
  Object.entries(files).map(([path, value]) => [path.split("/").pop()!.split(".")[0], value])
) as {
  material_groups: Record<string, string | null>;
  display_names: Record<string, string>;
  silk_terms?: Record<string, Record<string,string>>;
  details?: Record<string, [number | null, number | null, string[], string, boolean]>;
};
