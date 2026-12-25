export interface ExhibitionOptions {
  section: "overview" | "explore" | "exchange";
  onCollection?: (items: import("../pages/overview/gallery").Exhibit[]) => void;
  onFilter?: (museum:number, material:number, era:number) => void;
  onOrbit?: (mode: number, running: boolean) => void;
  onMaterials?: (buckets: import("../pages/overview/orbit").Bucket[]) => void;
  toggleMaterial?: (index:number) => void;
  resetOrbit?: () => void;
  overviewData?: typeof import("../pages/overview/data").overviewData;
  view: number;
  object?: string;
  inspect: (id: string) => void;
  navigate: (section: "explore" | "exchange", view: number, id?: number) => void;
}
export function mountExhibition(root: HTMLElement, options: ExhibitionOptions): {
  start: (rows: import("../data/useAtlas").AtlasRecord[]) => void;
  setRotation: (radians: number) => void;
  locate(id:string): void;
  pickMaterial(index:number): void;
  dispose: () => void;
};
