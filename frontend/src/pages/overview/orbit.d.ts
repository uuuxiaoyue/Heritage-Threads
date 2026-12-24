export interface Term {name: string; count: number; kind: string}
export interface Bucket {name: string; color: string; total: number; terms: Term[]}
export function orbitRadius(width: number,height: number): number;
export const TAU:number;
export function shortest(radians:number):number;
export function ease(t:number):number;
export function clamp01(t:number):number;
export class FlowerMotion {
  phase: "idle" | "aligning" | "dragging" | "blooming" | "folding" | "expanded";
  rotationAngle:number;
  selected:number;
  open:number;
  page:number;
  growth:number;
  pending:{index:number;page:number}|null;
  reset():void;
  choose(index:number):void;
  request(index:number,page:number):void;
  beginDrag():void;
  dragBy(delta:number,ms:number):void;
  endDrag(inertia:boolean):void;
  tick(ms:number,running:boolean,keyboardFocused:boolean,reduced:boolean):void;
}
export function crownLayout(width:number):{capacity:number;length:number};
export function petalsFor(terms:Term[],width:number):Array<Term & {
  slot:number; deg:number; len:number; breadth:number; lines:string[]; delay:number
}>;
export const groups:string[];
