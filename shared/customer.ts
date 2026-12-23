export function phoneKey(raw:string){
 const value=raw.trim()
 if(!/^\+?[\d ()-]+$/.test(value))return ''
 const digits=value.replace(/\D/g,'').replace(/^(?:0091|91|0)(?=\d{10}$)/,'')
 return /^\d{10}$/.test(digits)?digits:''
}
export const cleanId=(s:string)=>s.replace(/[ -]/g,'')
export const validId=(s:string)=>/^[2-9]\d{11}$/.test(s)
