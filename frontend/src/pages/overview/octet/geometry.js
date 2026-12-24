const W=1560,H=800
const museums=['V&A','卢浮宫','北京故宫','大都会','京都国立','台北故宫','澳洲国博','正仓院']
const X=195,R=W-X,Y=i=>122+80*i
const clamp=x=>Math.min(1,Math.max(0,x)),ease=x=>clamp(x)**2*(3-2*clamp(x))
// Round each bend while keeping the horizontal entries and exits tangent.
function path(i,x){
 const dir=i<4?1:-1,a=i<4?740-80*i:500+80*(i-4)
 const ramp=v=>v<-36?0:v>36?v:(v+36)**2/144
 return Y(i)+dir*(ramp(x-a)-ramp(x-a-320))
}
function crossing(i,j){return [780+80*(j-i),162+80*(i+j)]}
export { W,H,X,R,Y,museums,path,crossing,clamp,ease }
