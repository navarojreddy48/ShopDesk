// Amount columns are right aligned; names, dates and references stay left.
const figure=/^(?:—|[−+-]?₹?[\d,]+(?:\.\d+)?%?(?: (?:bag|pack|kg|g|L|ml|unit|tonne)s?)?|Cost missing|Unavailable)$/
const label=/code|row|reference|date|batch|hsn|period/i
export const figures=(heads:string[],rows:string[][])=>heads.map((head,i)=>
 i&&!label.test(head)&&rows.some(r=>r[i])&&rows.every(r=>!r[i]||figure.test(r[i]))?'n'+(i+1):'').filter(Boolean).join(' ')
export function Grid({heads,rows,empty='No records to show.',className='',action}:{action?:(row:number)=>React.ReactNode,heads:string[],rows:string[][],empty?:string,className?:string}){
 return rows.length?<div className={'stocktable '+className}><table className={figures(heads,rows)}><thead><tr>{heads.map((h,i)=><th key={i}>{h}</th>)}{action&&<th className="outputTools"><span className="srOnly">Actions</span></th>}</tr></thead>
 <tbody>{rows.map((row,i)=><tr key={i}>{row.map((cell,j)=><td key={j}>{cell}</td>)}{action&&<td className="outputTools">{action(i)}</td>}</tr>)}</tbody></table></div>:<p>{empty}</p>
}
