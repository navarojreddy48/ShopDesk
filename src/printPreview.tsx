import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import type {PDFDocumentProxy} from 'pdfjs-dist'

export function PrintPreview({close,save,title}:{close:()=>void,save:()=>void,title:string}){
 const modal=useRef<HTMLDialogElement>(null),paper=useRef<HTMLCanvasElement>(null)
 const [doc,setDoc]=useState<PDFDocumentProxy>(),[page,setPage]=useState(1),[zoom,setZoom]=useState(100)
 const [ready,setReady]=useState(false),[failed,fail]=useState(false)
 // Closing before the element is removed lets the browser return focus to the Print button.
 useLayoutEffect(()=>{
  const dialog=modal.current!
  dialog.showModal()
  return ()=>dialog.close()
 },[])
 useEffect(()=>{
  let active=true,dispose=()=>{}
  async function load(){
   const [pdf,worker,bytes]=await Promise.all([import('pdfjs-dist'),
    // @ts-ignore PDF.js distributes its worker bundle without declarations.
    import('pdfjs-dist/build/pdf.worker.mjs'),window.printPreview()])
   if(!active)return
   Object.assign(globalThis,{pdfjsWorker:worker})
   const task=pdf.getDocument({data:new Uint8Array(bytes),useWorkerFetch:false,useSystemFonts:true})
   dispose=()=>{void task.destroy()}
   const document=await task.promise
   if(active)setDoc(document)
  }
  load().catch(e=>{if(active){console.error(e.message);fail(true)}})
  return ()=>{active=false;dispose()}
 },[])
 useEffect(()=>{
  if(!doc)return
  let active=true,cancel=()=>{}
  setReady(false)
  doc.getPage(page).then(async sheet=>{
   if(!active)return
   const canvas=paper.current!,scale=zoom/100*96/72
   const viewport=sheet.getViewport({scale})
   canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height)
   const task=sheet.render({canvas,viewport})
   cancel=()=>task.cancel()
   await task.promise
   if(active){canvas.parentElement!.scrollTop=0;setReady(true)}
  }).catch(e=>{if(active){console.error(e.message);fail(true)}})
  return ()=>{active=false;cancel()}
 },[doc,page,zoom])
 return createPortal(<dialog ref={modal} className="previewDialog" aria-label="Print preview" onCancel={close}>
 <div className="previewBar"><strong>Print preview</strong>
 <button aria-label="Previous page" disabled={!doc||page<=1} onClick={()=>setPage(page-1)}>‹</button>
 <span>{page} / {doc?.numPages||'…'}</span>
 <button aria-label="Next page" disabled={!doc||page>=doc.numPages} onClick={()=>setPage(page+1)}>›</button>
 <select aria-label="Zoom" value={zoom} onChange={e=>setZoom(+e.target.value)}>{[50,75,100,125,150,200].map(n=><option key={n} value={n}>{n}%</option>)}</select>
 <button onClick={()=>{close();save()}}>Save PDF</button>
 <button className="printNow" onClick={()=>{close();requestAnimationFrame(()=>window.print())}}>Print…</button>
 <button onClick={close}>Close</button></div>
 <div className="previewPages">{failed?<p role="alert">Preview unavailable. Save PDF to inspect the pages.</p>:<>{!ready&&<p role="status">Preparing pages…</p>}<canvas hidden={!ready} ref={paper} aria-label={title}/></>}</div>
 </dialog>,document.body)
}
