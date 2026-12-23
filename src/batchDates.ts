export function batchDates(b:{made:string,expiry:string}){
 const show=(s:string)=>s.split('-').reverse().join('-')
 return [b.made&&'Mfg '+show(b.made),b.expiry&&'Exp '+show(b.expiry)].filter(Boolean).join(' · ')
}
