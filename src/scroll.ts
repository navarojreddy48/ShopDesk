import {useEffect,useLayoutEffect,useRef} from 'react'
// Opens a record at the top of the page and returns to the same place in the list.
export function useRecordScroll(open:boolean){
 const place=useRef(0),was=useRef(open)
 useLayoutEffect(()=>{
  if(was.current===open)return
  was.current=open
  document.documentElement.scrollTop=open?0:place.current
 },[open])
 useEffect(()=>{
  if(open)return
  const keep=()=>{place.current=document.documentElement.scrollTop}
  keep();window.addEventListener('scroll',keep,{passive:true})
  return ()=>window.removeEventListener('scroll',keep)
 },[open])
}
