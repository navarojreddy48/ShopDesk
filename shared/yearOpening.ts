export type StockCarry={lot:number,closing:number,change:number,result:number,entered?:number}
export type DueCarry={party:number,closing:string,current:string|null,entered:boolean}
export type CashCarry={account:'Cash'|'Bank',closing:string,current:number|null,entered:boolean,counted:boolean,missing:boolean}
// Entered means the owner typed this opening. It is kept unless selected for replacement.
export type YearPlan={
 to:number,revision:number,opens:string,open:boolean,fingerprint:string,
 products:number,parties:number,stock:StockCarry[],dues:DueCarry[],cash:CashCarry[],
 totals:{batches:number,shortages:number,receivable:string,payable:string},
 drafts:number,pending:number
}
export const yearName=(year:number)=>year+'–'+String(year+1).slice(-2)
export function changes(p:YearPlan){
 return p.products+p.parties+p.stock.filter(x=>x.entered===undefined).length+p.dues.filter(x=>!x.entered).length+
  p.cash.filter(x=>!x.entered&&!x.counted&&String(x.current??0)!==x.closing).length
}
