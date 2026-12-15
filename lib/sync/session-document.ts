import {z} from 'zod';
import {SessionOperation} from './validate';
/** Convert a session snapshot to the versioned RPC format; never invent timestamps. */
type SessionLike={id:string;date:string;day:string;title:string;finish?:string;warmup?:string;effort?:string;templateVersion?:number;entries:unknown[];ended:boolean;trainer:boolean;timerEnd:number|null;cardio:string;pace:string;incline:string};
export type SessionDocument=z.infer<typeof SessionOperation>['document'];
export function sessionDocument(session:SessionLike,timezone:string):SessionDocument{
 const complete=session.entries.length>0&&session.entries.every(entry=>{
  if(!entry||typeof entry!=='object'||!('sets' in entry)||!Array.isArray(entry.sets))return false;
  return ('skipped' in entry&&entry.skipped===true)||entry.sets.every((set:unknown)=>!!set&&typeof set==='object'&&'done' in set&&set.done===true);
 })&&session.entries.some(entry=>!!entry&&typeof entry==='object'&&'sets' in entry&&Array.isArray(entry.sets)&&entry.sets.some((set:unknown)=>!!set&&typeof set==='object'&&'done' in set&&set.done===true));
 const document={local_date:session.date,timezone,prescription:{title:session.title,day:session.day,finish:session.finish,warmup:session.warmup,effort:session.effort,templateVersion:session.templateVersion,entries:session.entries,cardio:session.cardio,pace:session.pace,incline:session.incline},status:session.ended?(complete?'completed':'abandoned'):'in_progress',trainer_led:session.trainer,rest_end_at:session.timerEnd===null?null:new Date(session.timerEnd).toISOString()};
 return SessionOperation.shape.document.parse(document);
}
/** Reject unknown or incomplete snapshots instead of silently replacing device data. */
export function sessionFromCloud(row:unknown){
 const shape=z.object({id:z.uuid(),local_date:z.string(),timezone:z.string(),prescription:z.unknown(),status:z.enum(['in_progress','completed','abandoned']),trainer_led:z.boolean(),rest_end_at:z.string().nullable(),revision:z.number().int().positive().safe()}).passthrough().parse(row);
 const document=SessionOperation.shape.document.parse({local_date:shape.local_date,timezone:shape.timezone,prescription:shape.prescription,status:shape.status,trainer_led:shape.trainer_led,rest_end_at:shape.rest_end_at});
 const snapshot=document.prescription;
 if(!snapshot.title||!snapshot.day||!snapshot.entries)throw new Error('incomplete_session_snapshot');
 return {revision:shape.revision,session:{id:shape.id,date:shape.local_date,day:snapshot.day,title:snapshot.title,finish:snapshot.finish,warmup:snapshot.warmup,effort:snapshot.effort,templateVersion:snapshot.templateVersion,entries:snapshot.entries,ended:shape.status!=='in_progress',trainer:shape.trainer_led,timerEnd:shape.rest_end_at===null?null:Date.parse(shape.rest_end_at),cardio:snapshot.cardio||'',pace:snapshot.pace||'',incline:snapshot.incline||''}};
}
