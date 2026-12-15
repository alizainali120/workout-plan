import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {clearAccount,drain,enqueue,listPending,resolveConflict,getRevision, type Operation} from '../lib/sync/queue';
const a='00000000-0000-4000-8000-000000000001',b='00000000-0000-4000-8000-000000000002',entity='10000000-0000-4000-8000-000000000001',op='20000000-0000-4000-8000-000000000001';
beforeEach(async()=>{await clearAccount(a);await clearAccount(b)});
describe('offline queue',()=>{
 it('isolates accounts and rejects duplicate operation IDs',async()=>{await enqueue(a,entity,{reps:8},null,op);await enqueue(b,entity,{reps:7},null,op);await expect(enqueue(a,entity,{reps:9},null,op)).rejects.toThrow();expect(await listPending(a)).toHaveLength(1);expect((await listPending(b))[0].payload).toEqual({reps:7})});
 it('keeps the same operation ID after a lost response and accepts a server duplicate acknowledgement',async()=>{await enqueue(a,entity,{reps:8},2,op);const failed=await drain(a,async()=>{throw new Error('offline')});expect(failed.pending).toBe(1);const sent=vi.fn(async(operation:Operation)=>{expect(operation.id).toBe(op);return {status:'duplicate' as const,revision:3}});const replay=await drain(a,sent);expect(sent.mock.calls[0][0].id).toBe(op);expect(replay).toMatchObject({applied:1,pending:0});expect(await getRevision(a,entity)).toBe(3);});
 it('retains an operation after an unrecognized server response',async()=>{await enqueue(a,entity,{reps:8},null,op);const outcome=await drain(a,async()=>({status:'invalid'} as never));expect(outcome.pending).toBe(1);expect((await listPending(a))[0].id).toBe(op)});
 it('resolves conflicts using a new operation ID in the same queue position',async()=>{await enqueue(a,entity,{reps:8},2,op);await enqueue(a,entity,{reps:9},3,'20000000-0000-4000-8000-000000000002');await drain(a,async()=>({status:'conflict',code:'stale_revision'}));await resolveConflict(a,op,'20000000-0000-4000-8000-000000000003',5,{reps:8});const queued=await listPending(a);expect(queued.map(x=>x.id)).toEqual(['20000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000002']);expect(queued[0].baseRevision).toBe(5)});
 it('stops at a conflict without discarding the operation',async()=>{await enqueue(a,entity,{reps:8},2,op);const response=await drain(a,async()=>({status:'conflict',code:'stale_revision'}));expect(response.conflict).toBe(true);expect((await listPending(a))[0]).toMatchObject({id:op,status:'conflict',error:'stale_revision'});});
});

import {saveDraft,listDrafts} from '../lib/sync/queue';
it('atomically stores drafts and replays consecutive edits with chained revisions',async()=>{
 await saveDraft(a,entity,{reps:'8'},{reps:8});await saveDraft(a,entity,{reps:'9'},{reps:9});
 const queued=await listPending(a);expect(queued).toHaveLength(2);expect(queued[1].dependsOn).toBe(queued[0].id);expect((await listDrafts(a))[0].draft).toEqual({reps:'9'});
 const bases:(number|null)[]=[];let revision=0;const output=await drain(a,async(operation)=>{bases.push(operation.baseRevision);return {status:'applied',revision:++revision}});
 expect(output.pending).toBe(0);expect(bases).toEqual([null,1]);expect(await getRevision(a,entity)).toBe(2);expect((await listDrafts(a))[0].tailId).toBeNull();
});
it('keeps invalid drafts locally without manufacturing a sync operation',async()=>{await saveDraft(a,entity,{reps:'bad'});expect((await listDrafts(a))[0]).toMatchObject({draft:{reps:'bad'},dirty:true});expect(await listPending(a)).toHaveLength(0)});
it('retains dependent writes through a conflict resolution and isolates account clearing',async()=>{
 await saveDraft(a,entity,{reps:'8'},{reps:8});await saveDraft(a,entity,{reps:'9'},{reps:9});await saveDraft(b,entity,{reps:'4'},{reps:4});const first=(await listPending(a))[0];await drain(a,async()=>({status:'conflict',code:'stale_revision'}));
 const replacement='20000000-0000-4000-8000-000000000099';await resolveConflict(a,first.id,replacement,5,{reps:8});expect((await listPending(a))[1].dependsOn).toBe(replacement);
 let revision=5;expect((await drain(a,async()=>({status:'applied',revision:++revision}))).pending).toBe(0);await clearAccount(a);expect(await listDrafts(a)).toHaveLength(0);expect(await getRevision(a,entity)).toBeNull();expect(await listDrafts(b)).toHaveLength(1);
});
import {cacheRemote} from '../lib/sync/queue';
it('never overwrites a dirty or pending draft with a server snapshot',async()=>{
 expect(await cacheRemote(a,entity,1,{reps:'5'})).toBe(true);await saveDraft(a,entity,{reps:'bad'});expect(await cacheRemote(a,entity,2,{reps:'6'})).toBe(false);expect((await listDrafts(a))[0].draft).toEqual({reps:'bad'});
 await saveDraft(a,entity,{reps:'8'},{reps:8});expect(await cacheRemote(a,entity,3,{reps:'7'})).toBe(false);expect((await listDrafts(a))[0].draft).toEqual({reps:'8'});
});
import {acceptRemoteSnapshot} from '../lib/sync/queue';
it('accepts a server version only when the reviewed local draft has not changed',async()=>{
 await saveDraft(a,entity,{reps:'8'},{reps:8});const reviewed=(await listDrafts(a))[0];await saveDraft(a,entity,{reps:'9'},{reps:9});await expect(acceptRemoteSnapshot(a,entity,reviewed.version||0,5,{reps:'7'})).rejects.toThrow('Draft changed');expect((await listPending(a))).toHaveLength(2);
 const current=(await listDrafts(a))[0];await acceptRemoteSnapshot(a,entity,current.version||0,5,{reps:'7'});expect((await listPending(a))).toHaveLength(0);expect((await listDrafts(a))[0].draft).toEqual({reps:'7'});expect(await getRevision(a,entity)).toBe(5);
});
