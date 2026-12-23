// Dates are stored as YYYY-MM-DD and shown as DD-MM-YYYY everywhere.
export const showDate=(date?:string)=>date?date.split('-').reverse().join('-'):''
const names=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
export const showMonth=(month:string)=>names[Number(month.slice(5,7))-1]+' '+month.slice(0,4)
export const showPeriod=(key:string)=>/^\d{4}-\d\d$/.test(key)?showMonth(key):/^\d{4}-\d\d-\d\d$/.test(key)?showDate(key):key
// Lets a search box accept a date as stored or as shown, with hyphens or slashes.
export const dateText=(date:string)=>[date,showDate(date),showDate(date).replaceAll('-','/')].join(' ')
// Recorded times use the same day order and hyphens as dates.
export const showTime=(at:string|number|Date)=>new Date(at).toLocaleString('en-IN',{day:'2-digit',month:'2-digit',year:'numeric',hour:'numeric',minute:'2-digit',second:'2-digit'}).replaceAll('/','-')
