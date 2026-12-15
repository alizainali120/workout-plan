import {cacheRemote,drain,listDrafts,listPending,saveDraft} from './queue';
import {sessionDocument,sessionFromCloud} from './session-document';
import {sendSessionOperation} from './session-transport';

type LocalSession=Parameters<typeof sessionDocument>[0];
/** Save an invalid in-progress draft locally without claiming it has been queued. */
export async function saveSession(accountId:string,session:LocalSession,timezone:string):Promise<'pending'|'needs_attention'>{
 let document:ReturnType<typeof sessionDocument>;
 try{document=sessionDocument(session,timezone)}catch{await saveDraft(accountId,session.id,session);return 'needs_attention'}
 await saveDraft(accountId,session.id,session,document);return 'pending';
}
export async function syncSessions(accountId:string){return drain(accountId,sendSessionOperation)}
/** Fetch all pages before caching any: malformed or cross-account responses cannot replace local work. */
export async function fetchRemoteSessions(accountId:string){
 const records:ReturnType<typeof sessionFromCloud>[]=[];let page=0;
 for(;;){
  const response=await fetch(`/api/session-operation?page=${page}`,{credentials:'same-origin',cache:'no-store'});if(!response.ok)throw new Error('refresh_failed');
  const data:unknown=await response.json();
  if(!data||typeof data!=='object'||!('accountId' in data)||data.accountId!==accountId||!('sessions' in data)||!Array.isArray(data.sessions)||!('nextPage' in data))throw new Error('invalid_refresh_response');
  records.push(...data.sessions.map(sessionFromCloud));
  if(data.nextPage===null)break;
  if(data.nextPage!==page+1||page>=9999)throw new Error('invalid_refresh_response');page++;
 }
 return records;
}
/** Never replace dirty drafts or pending operations during a refresh. */
export async function refreshSessions(accountId:string){
 const records=await fetchRemoteSessions(accountId);let protectedDrafts=0;for(const record of records)if(!await cacheRemote(accountId,record.session.id,record.revision,record.session))protectedDrafts++;
 return {drafts:await listDrafts(accountId),pending:(await listPending(accountId)).length,protectedDrafts};
}
