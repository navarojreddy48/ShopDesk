export const noBatch='[NO BATCH]'
export const printedBatch=(s:string)=>s===noBatch||/^UNNUMBERED-\d+$/.test(s)?'':s
export const batchLabel=(s:string)=>printedBatch(s)||'No batch'
// Stock with neither a number nor dates. A product has one such batch; blank stock with dates is kept apart by its dates.
export const plainStock=(b:{number:string,made:string,expiry:string})=>!printedBatch(b.number)&&!b.made&&!b.expiry
export function printedDetails(row:{batch:string,made?:string,expiry:string}){
 const date=(s:string)=>s.split('-').reverse().join('-')
 return [printedBatch(row.batch),row.made&&'Mfg '+date(row.made),row.expiry&&'Exp '+date(row.expiry)].filter(Boolean).join(' · ')
}
type Movement={lot:number,id:number,kind:string,quantity:number}
type Layer={lot:number,units:number}
export function remainingLayers(moves:Movement[],ignore:Set<number>){
 // Earlier decreases consume the oldest units of the same lot, even after replenishment.
 const used=new Map<number,number>(),layers:Layer[]=[]
 for(const m of moves){
  if(ignore.has(m.id))continue
  if(m.kind==='Decrease')used.set(m.lot,(used.get(m.lot)||0)+m.quantity)
  else layers.push({lot:m.lot,units:m.quantity})
 }
 for(const layer of layers){
  const debt=used.get(layer.lot)||0,take=Math.min(layer.units,debt)
  layer.units-=take;used.set(layer.lot,debt-take)
 }
 return layers.filter(x=>x.units>0)
}
export function allocate(layers:Layer[],eligible:Set<number>,units:number){
 const parts=new Map<number,number>()
 for(const l of layers){
  if(!eligible.has(l.lot))continue
  const take=Math.min(units,l.units)
  parts.set(l.lot,(parts.get(l.lot)||0)+take)
  units-=take
  if(!units)return parts
 }
 return undefined
}
