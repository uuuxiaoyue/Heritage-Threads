export interface ExhibitionOptions {
  section: "overview" | "explore" | "exchange";
  view: number;
  object?: string;
  inspect: (id: string) => void;
  navigate: (section: "explore" | "exchange", view: number, id?: number) => void;
}
export function mountExhibition(root: HTMLElement, options: ExhibitionOptions): {
  start: (rows: import("../data/useAtlas").AtlasRecord[]) => void;
  dispose: () => void;
};
