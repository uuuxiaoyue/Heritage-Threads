export interface Exhibit {
  id:string
  name:string
  museum:number
  institution:string
  group:number
  material:string
  era:number
  image:string|null
}
export interface Selection { museum:number; material:number; era:number }

// Pin highlights by Main_ID. Image URLs come only from the atlas.
const preferred = ["130981","131396","491359","136178","131009",
  "56592","492551","10621","58988","401221","134950","59802","135149"]
export function arrange(items:Exhibit[]) {
  const priority=new Map(preferred.map((id,i)=>[id,i]))
  return items.filter(r=>r.image).sort((a,b)=>
    (priority.get(a.id) ?? preferred.length)-(priority.get(b.id) ?? preferred.length))
}
export function matches(r:Exhibit, f:Selection) {
  return (f.museum<0 || r.museum===f.museum) &&
    (f.material<0 || r.group===f.material) && (f.era<0 || r.era===f.era)
}
