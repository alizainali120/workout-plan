'use client';
import {useCallback,useEffect,useState} from 'react';
type Flag={id:string;metric:string;local_date:string;existing_source:string;incoming_source:string};
export default function MeasurementReview({account,refreshKey}:{account:string;refreshKey:number}){
 const [flags,setFlags]=useState<Flag[]>([]),[message,setMessage]=useState('');
 const load=useCallback(async()=>{const response=await fetch('/api/measurement-review',{cache:'no-store'});if(!response.ok)throw new Error('load_failed');const value:unknown=await response.json();if(!value||typeof value!=='object'||!('accountId' in value)||value.accountId!==account||!('flags' in value)||!Array.isArray(value.flags))throw new Error('invalid_response');setFlags(value.flags as Flag[])},[account]);
 useEffect(()=>{void Promise.resolve().then(load).catch(()=>setMessage('Could not load overlap reviews.'))},[load,refreshKey]);
 async function dismiss(id:string){try{const response=await fetch('/api/measurement-review',{method:'PATCH',headers:{'Content-Type':'application/json','X-Form-Account':account},body:JSON.stringify({id})});if(!response.ok)throw new Error('failed');await load()}catch{setMessage('Could not update the review.')}}
 if(!flags.length&&!message)return null;
 return <section className="card"><h3>Possible overlaps</h3><p className="muted small">Check the readings below before dismissing a flag. Nothing was automatically deleted.</p>{flags.map(flag=><div className="measurement" key={flag.id}><p className="small">{flag.local_date} · {flag.metric}<br/>{flag.existing_source} / {flag.incoming_source}</p><button onClick={()=>void dismiss(flag.id)}>Dismiss</button></div>)}{message&&<p role="alert">{message}</p>}</section>;
}
