type ExportSet={weight:string;reps:string;rir:string;done:boolean};
type ExportEntry={name:string;equipment:string;setting:string;notes:string;skipped:boolean;exercise:{timed?:boolean};sets:ExportSet[];warmups?:ExportSet[]};
type ExportSession={date:string;day:string;title:string;ended:boolean;trainer:boolean;entries:ExportEntry[];cardio:string;pace:string;incline:string};
function cell(value:string|number|boolean):string {
 let text=String(value);if(/^[\t\r\n ]*[=+\-@]/.test(text))text=`'${text}`;
 return `"${text.replaceAll('"','""')}"`;
}
/** Export local workout data; never uploads it. */
export function workoutsCsv(sessions:readonly ExportSession[]):string {
 const rows:(string|number|boolean)[][]=[['date','planned_day','session','status','trainer_led','exercise','equipment','machine_setting','set_type','set_number','weight_lb','reps_or_seconds','measure','rir','completed','skipped','notes','cardio_minutes','pace','incline_percent']];
 for(const session of sessions)for(const entry of session.entries){
  for(const [kind,sets] of [['warmup',entry.warmups||[]],['working',entry.sets]] as const)for(const [index,set] of sets.entries())rows.push([session.date,session.day,session.title,session.ended?'ended':'in_progress',session.trainer,entry.name,entry.equipment,entry.setting,kind,index+1,set.weight,set.reps,entry.exercise.timed?'seconds':'reps',set.rir,set.done,entry.skipped,entry.notes,session.cardio,session.pace,session.incline]);
 }
 return rows.map(row=>row.map(cell).join(',')).join('\r\n');
}
