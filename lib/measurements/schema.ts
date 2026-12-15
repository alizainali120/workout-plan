import {Temporal} from '@js-temporal/polyfill';
import {z} from 'zod';
export const measurementUnits={weight:'lb',waist:'in',body_fat:'%',inbody_skeletal_muscle:'lb',home_skeletal_muscle_percent:'%',home_muscle_mass:'lb',body_water:'%',bone_mass:'lb',bmi:'index',steps:'count',sleep:'hr'} as const;
const timezone=z.string().min(1).max(128).refine(value=>{try{new Intl.DateTimeFormat('en',{timeZone:value});return true}catch{return false}});
export const MeasurementInput=z.object({id:z.uuid(),observedAt:z.iso.datetime({offset:true}),timezone,metric:z.enum(Object.keys(measurementUnits) as [keyof typeof measurementUnits,...(keyof typeof measurementUnits)[]]),value:z.number().finite().nonnegative().max(1000000),unit:z.string().max(16),source:z.enum(['manual','inbody','home_scale','vesync_csv']),sourceId:z.string().max(256).optional(),originalTimestamp:z.string().max(100).optional(),originalUnit:z.string().max(20).optional()}).strict().superRefine((v,ctx)=>{
 if(measurementUnits[v.metric]!==v.unit)ctx.addIssue({code:'custom',message:'Unit does not match metric.'});
 if(v.unit==='%'&&v.value>100)ctx.addIssue({code:'custom',message:'Percent must not exceed 100.'});
 if(v.metric==='sleep'&&v.value>24)ctx.addIssue({code:'custom',message:'Sleep must not exceed 24 hours.'});
 if(v.metric==='steps'&&!Number.isInteger(v.value))ctx.addIssue({code:'custom',message:'Steps must be a whole number.'});
 if((v.metric==='home_skeletal_muscle_percent'||v.metric==='home_muscle_mass')&&v.source!=='home_scale')ctx.addIssue({code:'custom',message:'Home-scale muscle requires a home-scale source.'});
 if(v.metric==='inbody_skeletal_muscle'&&v.source!=='inbody')ctx.addIssue({code:'custom',message:'InBody skeletal muscle requires an InBody source.'});
});
export type MeasurementInput=z.infer<typeof MeasurementInput>;
/** Reject ambiguous or nonexistent wall times rather than guessing across DST. */
export function resolveWallTime(wallTime:string,timeZone:string){
 const plain=Temporal.PlainDateTime.from(wallTime,{overflow:'reject'});const zoned=plain.toZonedDateTime(timeZone,{disambiguation:'reject'});
 return {instant:zoned.toInstant().toString(),offset:zoned.offset,localDate:zoned.toPlainDate().toString()};
}
export function measurementLocalDate(iso:string,timeZone:string){return Temporal.Instant.from(iso).toZonedDateTimeISO(timeZone).toPlainDate().toString()}
