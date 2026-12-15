import {z} from 'zod';
import {ExerciseSchema} from '../sync/validate';
const day=z.object({title:z.string().trim().min(1).max(100),exercises:z.array(ExerciseSchema).min(1).max(20),finish:z.string().max(1000)}).strict();
const minutes=z.number().int().min(0).max(240);
export const ProgramSchema=z.object({
 version:z.number().int().min(1).max(1000000),timezone:z.string().min(1).max(128).refine(value=>{try{new Intl.DateTimeFormat('en',{timeZone:value});return true}catch{return false}}),
 liftingDays:z.object({Monday:day,Tuesday:day,Thursday:day,Saturday:day}).strict(),
 recoveryDays:z.object({Wednesday:z.string().max(2000),Friday:z.string().max(2000),Sunday:z.string().max(2000)}).strict(),
 warmup:z.string().max(2000),effort:z.string().max(1000),
 liftingMinutes:z.object({Monday:minutes,Tuesday:minutes,Thursday:minutes,Saturday:minutes}).strict(),
 coreMinutes:z.object({Monday:minutes,Saturday:minutes,Wednesday:minutes}).strict(),
 constraints:z.array(z.string().max(500)).max(20),
}).strict();
export type Program=z.infer<typeof ProgramSchema>;
