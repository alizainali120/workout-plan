import {SessionOperation} from './validate';
import type {Operation,SendResult} from './queue';
/** Sends one real authenticated request. Caller retains the operation on any failure. */
export async function sendSessionOperation(operation:Operation):Promise<SendResult>{
 const request=SessionOperation.parse({operationId:operation.id,sessionId:operation.entityId,baseRevision:operation.baseRevision,document:operation.payload});
 const response=await fetch('/api/session-operation',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-Form-Account':operation.accountId},body:JSON.stringify(request),cache:'no-store'});
 if(response.status===409){const value:unknown=await response.json();if(value && typeof value==='object' && 'code' in value && value.code==='stale_revision')return {status:'conflict',code:'stale_revision'};throw new Error('invalid_conflict_response')}
 if(!response.ok)throw new Error('write_failed');
 const value:unknown=await response.json();
 if(!value||typeof value!=='object'||!('status' in value)||value.status!=='applied'||!('revision' in value)||!Number.isSafeInteger(value.revision)||Number(value.revision)<1)throw new Error('invalid_write_response');
 return {status:'applied',revision:Number(value.revision)};
}
