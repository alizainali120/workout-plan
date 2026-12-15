import { z } from 'zod';
const date=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value=>{const d=new Date(`${value}T12:00:00Z`);return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value});
const timezone=z.string().min(1).max(128).refine(value=>{try{new Intl.DateTimeFormat('en',{timeZone:value});return true}catch{return false}});
const datetime=z.iso.datetime({offset:true}).nullable().optional();
const numberText=z.string().max(20).regex(/^(?:|\d+(?:\.\d{1,4})?)$/).refine(value=>value===''||Number(value)<=1000000);
const set=z.object({weight:numberText,reps:numberText,rir:numberText,done:z.boolean()}).strict().refine(value=>!value.done||(value.reps!==''&&Number(value.reps)>0),{message:'A completed set needs reps or seconds.'});
export const ExerciseSchema=z.object({name:z.string().min(1).max(200),sets:z.number().int().min(1).max(20),range:z.string().max(100),rest:z.string().max(100),substitute:z.string().max(500),cue:z.string().max(1000).optional(),timed:z.boolean().optional(),alternativePrescriptions:z.array(z.object({name:z.string().min(1).max(200),sets:z.number().int().min(1).max(20),range:z.string().max(100),cue:z.string().max(1000).optional()}).strict()).max(10).optional()}).strict();
const entry=z.object({exercise:ExerciseSchema,name:z.string().trim().min(1).max(200),equipment:z.string().max(200),setting:z.string().max(200),notes:z.string().max(10000),skipped:z.boolean(),goodForm:z.boolean().optional(),warmups:z.array(set).max(20).optional(),sets:z.array(set).max(20)}).strict().refine(value=>value.exercise.timed||[...value.sets,...(value.warmups||[])].every(item=>item.reps===''||Number.isInteger(Number(item.reps))),{message:'Reps must be whole numbers.'});
const prescription=z.object({title:z.string().max(200).optional(),day:z.string().max(20).optional(),finish:z.string().max(1000).optional(),warmup:z.string().max(2000).optional(),effort:z.string().max(1000).optional(),templateVersion:z.number().int().positive().optional(),entries:z.array(entry).max(50).optional(),cardio:numberText.optional(),pace:z.string().max(100).optional(),incline:numberText.optional()}).strict();
export const SessionOperation=z.object({
 operationId:z.uuid(),sessionId:z.uuid(),baseRevision:z.number().int().positive().safe().nullable(),
 document:z.object({local_date:date,timezone,prescription,status:z.enum(['in_progress','completed','abandoned']),trainer_led:z.boolean().optional(),notes:z.string().max(10000).optional(),ended_at:datetime,rest_end_at:datetime}).strict(),
}).strict();
