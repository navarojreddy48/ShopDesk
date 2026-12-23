import {useEffect,useRef} from 'react'

type Keys={buy?:boolean,review:boolean,busy:boolean,edit:()=>void,fresh?:()=>void,step?:(delta:number)=>void,print?:()=>void}
export function EntryKeys({buy,review,busy,edit,fresh,step,print}:Keys){
 const bar=useRef<HTMLDivElement>(null),row=useRef(0)
 useEffect(()=>{
  const form=bar.current!.closest('form')!
  function focus(name:string){
   const field=form.elements.namedItem(name)
   if(field instanceof HTMLElement&&!field.matches(':disabled')){
    field.focus()
    if(field instanceof window.HTMLInputElement)field.select()
   }
  }
  function track(e:Event){
   const n=(e.target as HTMLInputElement).name?.match(/^(?:purchaseProduct|source|qty|purchaseRate|sellingRate|amount)([0-9]+)$/)
   if(n)row.current=Number(n[1])
  }
  function key(e:KeyboardEvent){
   if(e.defaultPrevented||e.isComposing||e.altKey||e.metaKey||document.querySelector('dialog[open]'))return
   const field=document.activeElement as HTMLInputElement
   const i=form.elements.namedItem('purchaseProduct'+row.current)?row.current:0
   const add=form.querySelector<HTMLButtonElement>('[data-add]')
   if(e.key==='Enter'&&!review&&form.contains(field)&&!field.matches('button,summary,textarea,[type=checkbox]')){
    e.preventDefault()
    if(e.repeat||busy)return
    if(!buy&&['addquantity','addrate'].includes(field.name)){
     if(field.name==='addquantity')focus('addrate')
     else add?.click()
    }else if(buy&&e.ctrlKey)add?.click()
    else {
     const inputs=Array.from(form.querySelectorAll<HTMLElement>('input:not(:disabled):not([readonly]),select:not(:disabled)')).filter(x=>x.offsetWidth)
     const next=inputs[inputs.indexOf(field)+1]
     if(next){next.focus();if(next instanceof window.HTMLInputElement)next.select()}
     else form.querySelector<HTMLButtonElement>('[data-submit]')?.focus()
    }
    return
   }
   const k=e.ctrlKey&&e.key.toLowerCase()==='s'?'F9':e.key
   if(!['F2','F3','F4','F5','F6','F7','F8','F9','F10','Escape'].includes(k))return
   e.preventDefault()
   if(e.repeat||busy)return
   if(k==='F9'){form.querySelector<HTMLButtonElement>('[data-submit]')?.click();return}
   if(k==='F10'&&print){print();return}
   if(review){if(k==='Escape')edit();return}
   if(k==='F2')focus(buy?'purchaseProduct'+i:'saleItem')
   if(k==='F3')focus(buy?'findSupplier':'customerPhone')
   if(k==='F4')focus(buy?'source'+i:'saleBatch')
   if(k==='F5'&&fresh&&window.confirm('Discard this draft and start a new entry?'))fresh()
   if(k==='F6'||k==='F7')step?.(k==='F6'?-1:1)
   if(k==='F8')focus(buy&&form.elements.namedItem('amount'+i)?'amount'+i:buy?'note':form.querySelector<HTMLInputElement>('.method input[type=number]:enabled')?.name||'use_cash')
   if(k==='Escape')field?.blur()
  }
  form.addEventListener('focusin',track)
  window.addEventListener('keydown',key)
  return ()=>{form.removeEventListener('focusin',track);window.removeEventListener('keydown',key)}
 })
 const keys=review?[['Escape','Edit'],['F9','Confirm']]:[['F2','Product'],['F3',buy?'Supplier':'Customer'],['F4','Batch'],...(fresh?[['F5','New']]:[]),...(step?[['F6','Previous'],['F7','Next']]:[]),['F8',buy?'Amount / note':'Payment'],['F9','Review']]
 if(print)keys.push(['F10',review?'Confirm & print':'Review & print'])
 return <div className="entryKeys" ref={bar} aria-label="Keyboard shortcuts">{keys.map(([key,label])=><button key={key} type="button" className="secondary" disabled={busy} onClick={()=>window.dispatchEvent(new KeyboardEvent('keydown',{key}))}><kbd>{key==='Escape'?'Esc':key}</kbd>{label}</button>)}</div>
}
