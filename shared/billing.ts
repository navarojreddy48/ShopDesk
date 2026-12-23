import type {View} from './types'
export function seriesBases(refs:Iterable<string>){
 const bases:Record<string,number>={}
 for(const ref of refs){
  const parts=/^SV\/([FPSO][RW])\/(\d+)$/.exec(ref)
  if(parts)bases[parts[1]]=Math.max(bases[parts[1]]||0,Number(parts[2]))
 }
 return bases
}
export function billNumber(bases:Record<string,number>,series:string,seq:number){
 return series+'/'+((bases[series]||0)+seq)
}
// Keep immutable financial-year keys in SQLite and resolve display references only in the active year.
export function displayBills(view:View){
 if(!view.profile||!view.sales)return
 const bases=view.profile.billing||seriesBases((view.originals||[]).map(x=>x.ref))
 view.profile.billing=bases
 for(const o of view.originals||[])if(o.type==='SV')o.ref=o.ref.replace(/^SV\//,'')
 const lookup=new Map<string,string>()
 for(const s of view.sales){
  s.internalNumber=s.number
  s.number=billNumber(bases,s.draft.series,s.seq)
  lookup.set(s.internalNumber,s.number)
 }
 for(const e of view.settlements||[])e.input.invoice=lookup.get(e.input.invoice)||e.input.invoice
}
