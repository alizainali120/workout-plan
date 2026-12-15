'use client';
import {useEffect,useState} from 'react';
import Tracker from './tracker';
/** Feature-gated until full private persistence and recovery are ready. */
export default function CloudGate(){
 const [account,setAccount]=useState<string|null>(null),[loading,setLoading]=useState(true),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[message,setMessage]=useState('');
 async function check(){const response=await fetch('/api/session-operation?page=0',{cache:'no-store'});if(response.status===401)return null;if(!response.ok)throw new Error('account_unavailable');const body:unknown=await response.json();if(!body||typeof body!=='object'||!('accountId' in body)||typeof body.accountId!=='string')throw new Error('account_unavailable');return body.accountId}
 useEffect(()=>{let cancelled=false;void check().then(value=>{if(!cancelled)setAccount(value)}).catch(()=>{if(!cancelled)setMessage('Unable to verify your account. Check your connection and try again.')}).finally(()=>{if(!cancelled)setLoading(false)});return()=>{cancelled=true}},[]);
 async function signIn(event:React.FormEvent){event.preventDefault();setLoading(true);setMessage('');try{const response=await fetch('/api/owner-login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password}),cache:'no-store'});if(!response.ok)throw new Error('sign_in_failed');const id=await check();if(!id)throw new Error('sign_in_failed');setPassword('');setAccount(id)}catch{setMessage('Sign-in failed. Check your details and connection.')}finally{setLoading(false)}}
 if(account)return <Tracker key={account} cloudAccount={account} onSignedOut={()=>setAccount(null)}/>;
 return <main className="shell"><h1>form<span className="dot">.</span></h1><section className="card"><h2>Sign in</h2><p className="muted">Use your invited owner account.</p><form onSubmit={signIn}><label>Email<input type="email" autoComplete="username" required value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Password<input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/></label><button className="primary" disabled={loading}>{loading?'Checking…':'Sign in'}</button></form>{message&&<p role="alert">{message}</p>}</section></main>;
}
