/** Durable, account-scoped pending writes. A server must deduplicate by operation ID. */
export type Operation = { id:string; accountId:string; entityId:string; baseRevision:number|null; payload:unknown; createdAt:number; status:'pending'|'conflict'; dependsOn?:string; error?:string };
export type SendResult = {status:'applied'|'duplicate';revision:number} | {status:'conflict'; code:string};
export type SendOperation = (operation:Operation)=>Promise<SendResult>;
const dbName='form-offline-queue-v1';
const storeName='operations';
let openPromise:Promise<IDBDatabase>|undefined;
function database():Promise<IDBDatabase> {
 if (!openPromise) openPromise=new Promise((resolve,reject)=>{
  const request=indexedDB.open(dbName,2);
  request.onupgradeneeded=(event)=>{
   if(event.oldVersion<1){const store=request.result.createObjectStore(storeName,{autoIncrement:true});store.createIndex('account','accountId');store.createIndex('operation',['accountId','id'],{unique:true});request.result.createObjectStore('revisions',{keyPath:['accountId','entityId']})}
   if(event.oldVersion<2){const snapshots=request.result.createObjectStore('snapshots',{keyPath:['accountId','entityId']});snapshots.createIndex('account','accountId');request.transaction!.objectStore('revisions').createIndex('account','accountId')}
  };
  request.onsuccess=()=>{request.result.onversionchange=()=>{request.result.close();openPromise=undefined};resolve(request.result)};
  request.onerror=()=>{openPromise=undefined;reject(request.error)};
  request.onblocked=()=>{openPromise=undefined;reject(new Error('Database upgrade blocked.'))};
 });
 return openPromise;
}
function result<T>(request:IDBRequest<T>):Promise<T> {return new Promise((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)})}
function done(transaction:IDBTransaction):Promise<void>{return new Promise((resolve,reject)=>{transaction.oncomplete=()=>resolve();transaction.onerror=()=>reject(transaction.error);transaction.onabort=()=>reject(transaction.error||new Error('Transaction aborted.'))})}
function accountIdValid(id:string){return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)}
export async function enqueue(accountId:string,entityId:string,payload:unknown,baseRevision:number|null,id=crypto.randomUUID()):Promise<Operation> {
 if(!accountIdValid(accountId)||!accountIdValid(id)||!accountIdValid(entityId))throw new Error('Account, operation and entity IDs must be UUIDs.');
 const db=await database();const tx=db.transaction(storeName,'readwrite');const completion=done(tx);
 const operation:Operation={id,accountId,entityId,payload,baseRevision,createdAt:Date.now(),status:'pending'};
 tx.objectStore(storeName).add(operation);await completion;return operation;
}
export async function listPending(accountId:string):Promise<Operation[]> {
 if(!accountIdValid(accountId))throw new Error('Invalid account ID.');
 const db=await database();const tx=db.transaction(storeName,'readonly');const completion=done(tx);
 const entries=await result(tx.objectStore(storeName).index('account').getAll(accountId));await completion;
 return entries as Operation[];
}
async function markConflict(operation:Operation,code:string):Promise<void>{const db=await database();const tx=db.transaction(storeName,'readwrite');const completion=done(tx);const store=tx.objectStore(storeName);const key=await result(store.index('operation').getKey([operation.accountId,operation.id]));if(key!==undefined)store.put({...operation,status:'conflict',error:code},key);await completion}
type Snapshot = {accountId:string;entityId:string;draft:unknown;tailId:string|null;dirty:boolean;version?:number};
function eachAccount(store:IDBObjectStore,accountId:string,visit:(cursor:IDBCursorWithValue)=>void):void {
 const request=store.index('account').openCursor(accountId);request.onsuccess=()=>{const cursor=request.result;if(cursor){visit(cursor);cursor.continue()}};
}
async function acknowledge(operation:Operation,revision:number):Promise<void>{
 const db=await database();const tx=db.transaction([storeName,'revisions','snapshots'],'readwrite');const completion=done(tx);const operations=tx.objectStore(storeName);const revisions=tx.objectStore('revisions');const snapshots=tx.objectStore('snapshots');
 const key=await result(operations.index('operation').getKey([operation.accountId,operation.id]));
 const previous=await result(revisions.get([operation.accountId,operation.entityId])) as {revision:number}|undefined;
 const snapshot=await result(snapshots.get([operation.accountId,operation.entityId])) as Snapshot|undefined;
 if(key!==undefined){
  revisions.put({accountId:operation.accountId,entityId:operation.entityId,revision:Math.max(revision,previous?.revision||0)});
  eachAccount(operations,operation.accountId,cursor=>{const child=cursor.value as Operation;if(child.dependsOn===operation.id)cursor.update({...child,baseRevision:revision,dependsOn:undefined})});
  if(snapshot?.tailId===operation.id)snapshots.put({...snapshot,tailId:null,version:(snapshot.version||0)+1});
  operations.delete(key);
 }
 await completion;
}
/** Atomically persist a local draft and, when valid, a write that follows its previous write. */
export async function saveDraft(accountId:string,entityId:string,draft:unknown,validDocument?:unknown):Promise<void>{
 if(!accountIdValid(accountId)||!accountIdValid(entityId))throw new Error('Invalid ID.');
 const db=await database();const tx=db.transaction([storeName,'revisions','snapshots'],'readwrite');const completion=done(tx);const snapshots=tx.objectStore('snapshots');
 const previous=await result(snapshots.get([accountId,entityId])) as Snapshot|undefined;
 const revision=await result(tx.objectStore('revisions').get([accountId,entityId])) as {revision:number}|undefined;
 let tailId=previous?.tailId||null;
 if(validDocument!==undefined){const op:Operation={id:crypto.randomUUID(),accountId,entityId,baseRevision:revision?.revision||null,payload:validDocument,createdAt:Date.now(),status:'pending',dependsOn:tailId||undefined};tx.objectStore(storeName).add(op);tailId=op.id}
 snapshots.put({accountId,entityId,draft,tailId,dirty:validDocument===undefined,version:(previous?.version||0)+1});await completion;
}
export async function listDrafts(accountId:string):Promise<Snapshot[]>{
 if(!accountIdValid(accountId))throw new Error('Invalid account ID.');const db=await database();const tx=db.transaction('snapshots','readonly');const completion=done(tx);const records=await result(tx.objectStore('snapshots').index('account').getAll(accountId));await completion;return records as Snapshot[];
}
export async function getRevision(accountId:string,entityId:string):Promise<number|null>{
 if(!accountIdValid(accountId)||!accountIdValid(entityId))throw new Error('Invalid ID.');
 const db=await database();const tx=db.transaction('revisions','readonly');const completion=done(tx);const record=await result(tx.objectStore('revisions').get([accountId,entityId])) as {revision:number}|undefined;await completion;return record?.revision||null;
}
/** Stops on network failure or conflict. No background sync or fabricated acknowledgement. */
export async function drain(accountId:string,send:SendOperation):Promise<{applied:number;pending:number;conflict:boolean}> {
 let applied=0;
 while(true){
  const entries=await listPending(accountId);if(!entries.length)return {applied,pending:0,conflict:false};const operation=entries[0];
  if(operation.status==='conflict'||operation.dependsOn)return {applied,pending:entries.length,conflict:operation.status==='conflict'};
  let response:SendResult;try{response=await send(operation)}catch{return {applied,pending:(await listPending(accountId)).length,conflict:false}}
  if(response.status==='conflict'){await markConflict(operation,response.code);return {applied,pending:(await listPending(accountId)).length,conflict:true}}
  if(response.status!=='applied' && response.status!=='duplicate')return {applied,pending:(await listPending(accountId)).length,conflict:false};
  if(!Number.isSafeInteger(response.revision)||response.revision<1)return {applied,pending:(await listPending(accountId)).length,conflict:false};
  await acknowledge(operation,response.revision);applied++;
 }
}
/** Call only after warning about pending writes; clears all private device state for this account. */
export async function clearAccount(accountId:string):Promise<void>{
 if(!accountIdValid(accountId))throw new Error('Invalid account ID.');const db=await database();const tx=db.transaction([storeName,'revisions','snapshots'],'readwrite');const completion=done(tx);
 for(const name of [storeName,'revisions','snapshots'])eachAccount(tx.objectStore(name),accountId,cursor=>cursor.delete());await completion;
}
/** Explicitly rebases a conflicted write with a new operation ID, retaining queue position. */
export async function resolveConflict(accountId:string,oldId:string,newId:string,baseRevision:number,payload:unknown):Promise<void>{
 if(!accountIdValid(accountId)||!accountIdValid(oldId)||!accountIdValid(newId)||newId===oldId||!Number.isSafeInteger(baseRevision)||baseRevision<1)throw new Error('Invalid conflict resolution.');
 const db=await database();const tx=db.transaction([storeName,'snapshots'],'readwrite');const completion=done(tx);const store=tx.objectStore(storeName);const snapshots=tx.objectStore('snapshots');
 const key=await result(store.index('operation').getKey([accountId,oldId]));
 if(key===undefined){tx.abort();await completion.catch(()=>{});throw new Error('Operation not found.')}
 const existing=await result(store.get(key)) as Operation;
 if(existing.status!=='conflict'){tx.abort();await completion.catch(()=>{});throw new Error('Operation is not in conflict.')}
 const snapshot=await result(snapshots.get([accountId,existing.entityId])) as Snapshot|undefined;
 store.put({...existing,id:newId,baseRevision,payload,status:'pending',error:undefined},key);
 eachAccount(store,accountId,cursor=>{const child=cursor.value as Operation;if(child.dependsOn===oldId)cursor.update({...child,dependsOn:newId})});
 if(snapshot?.tailId===oldId)snapshots.put({...snapshot,tailId:newId,version:(snapshot.version||0)+1});await completion;
}
/** Cache a verified server snapshot only when it cannot overwrite unsent local work. */
export async function cacheRemote(accountId:string,entityId:string,revision:number,draft:unknown):Promise<boolean>{
 if(!accountIdValid(accountId)||!accountIdValid(entityId)||!Number.isSafeInteger(revision)||revision<1)throw new Error('Invalid remote snapshot.');
 const db=await database();const tx=db.transaction([storeName,'revisions','snapshots'],'readwrite');const completion=done(tx);const revisions=tx.objectStore('revisions');const snapshots=tx.objectStore('snapshots');
 const existing=await result(snapshots.get([accountId,entityId])) as Snapshot|undefined;
 const previous=await result(revisions.get([accountId,entityId])) as {revision:number}|undefined;
 const pending=await result(tx.objectStore(storeName).index('account').getAll(accountId)) as Operation[];
 const safe=!existing?.dirty&&!existing?.tailId&&!pending.some(operation=>operation.entityId===entityId)&&(!previous||previous.revision<=revision);
 if(safe){snapshots.put({accountId,entityId,draft,tailId:null,dirty:false,version:(existing?.version||0)+1});revisions.put({accountId,entityId,revision})}
 await completion;return safe;
}

/** Explicitly discard this entity's pending edits only if its draft has not changed since review. */
export async function acceptRemoteSnapshot(accountId:string,entityId:string,expectedVersion:number,revision:number,draft:unknown):Promise<void>{
 if(!accountIdValid(accountId)||!accountIdValid(entityId)||!Number.isSafeInteger(expectedVersion)||expectedVersion<0||!Number.isSafeInteger(revision)||revision<1)throw new Error('Invalid resolution.');
 const db=await database();const tx=db.transaction([storeName,'revisions','snapshots'],'readwrite');const completion=done(tx);const snapshots=tx.objectStore('snapshots');const snapshot=await result(snapshots.get([accountId,entityId])) as Snapshot|undefined;
 if(!snapshot||(snapshot.version||0)!==expectedVersion){tx.abort();await completion.catch(()=>{});throw new Error('Draft changed while reviewing.')}
 eachAccount(tx.objectStore(storeName),accountId,cursor=>{const op=cursor.value as Operation;if(op.entityId===entityId)cursor.delete()});
 snapshots.put({accountId,entityId,draft,tailId:null,dirty:false,version:expectedVersion+1});tx.objectStore('revisions').put({accountId,entityId,revision});await completion;
}
