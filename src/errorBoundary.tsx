import {Component,type ReactNode} from 'react'

// Posted records live in SQLite and drafts save as they change, so reloading the screen is safe.
export class ErrorBoundary extends Component<{children:ReactNode},{failed:boolean}>{
 state={failed:false}
 static getDerivedStateFromError(){return {failed:true}}
 componentDidCatch(error:Error){window.reportScreenError?.(String(error.stack||'').slice(0,4000))}
 render(){
  if(!this.state.failed)return this.props.children
  return <main className="panel"><h2>This screen could not be displayed</h2>
   <p role="alert">Your posted records are safe in the local database. Reload ShopDesk, then check the latest entry before repeating it.</p>
   <button onClick={()=>window.location.reload()}>Reload ShopDesk</button></main>
 }
}
