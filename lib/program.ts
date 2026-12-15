export type Exercise = { name: string; sets: number; range: string; rest: string; substitute: string; cue?: string; timed?: boolean; alternativePrescriptions?: {name:string;sets:number;range:string;cue?:string}[] };
const e = (name: string, sets: number, range: string, rest: string, substitute: string, cue?: string): Exercise => ({ name, sets, range, rest, substitute, cue });
export const program: Record<string, { title: string; exercises: Exercise[]; finish: string }> = {
 Monday: { title: 'Upper A', exercises: [e('Flat bench press',3,'6–8','120–180 s','Standing chest press or dumbbells','Use a spotter or safeties for barbell.'),e('Lat pulldown',3,'8–12','90 s','Pneumatic pulldown'),e('Incline machine press',2,'8–12','120 s','Incline bench'),e('Seated cable row',3,'8–12','90 s','One-arm dumbbell row'),e('Lateral raise',2,'12–20','60 s','Machine raise'),e('EZ-bar curl',2,'8–12','60 s','Preacher machine or hammer curl'),e('Triceps pushdown',2,'10–15','60 s','Overhead extension'),e('Crunches',3,'10–15','45–60 s',''),{...e('Plank',2,'20–40 seconds','45–60 s',''),timed:true}], finish:'15-minute walk at 4–8% incline.' },
 Tuesday: { title: 'Lower A', exercises:[e('Squat',3,'6–8','120–180 s','Pneumatic squat or leg press'),{...e('Light good morning',2,'8–10','120 s','Coached dumbbell Romanian deadlift','Skip until trainer checks technique.'),alternativePrescriptions:[{name:'Dumbbell Romanian deadlift',sets:2,range:'8–10',cue:'Use this replacement only when coached.'}]},e('Leg press',3,'10–15','120 s','Leg extension if leg press replaced squat'),e('Seated leg curl',3,'10–15','90 s','Lying or pneumatic leg curl'),e('Seated calf raise',3,'12–20','60 s','Supported standing calf raise')],finish:'20-minute walk at 0–4% incline. Ease off for the final two minutes.' },
 Thursday: {title:'Upper B',exercises:[e('Incline machine press',3,'6–8','120–180 s','Incline bench'),e('One-arm dumbbell row',3,'8–12 per side','90 s after both sides','Seated cable row'),e('Machine shoulder press',2,'8–12','90 s','Pneumatic shoulder press'),e('Lat pulldown',2,'8–12','90 s','Alternate grip'),e('Reverse fly',2,'12–20','60 s','Rear-delt machine'),e('Hammer curl',2,'10–15','60 s','EZ-bar or preacher curl'),e('Overhead triceps extension',2,'10–15','60 s','Cable pushdown')],finish:'20-minute walk at 4–8% incline. Ease off for the final two minutes.'},
 Saturday: {title:'Lower B',exercises:[e('Leg press',3,'6–8','120–180 s','Pneumatic leg press or squat'),e('Seated leg curl',3,'10–15','90 s','Lying or pneumatic leg curl'),e('Leg extension',2,'12–15','75 s','Pneumatic leg extension'),e('Seated calf raise',3,'12–20','60 s','Supported standing calf raise'),e('Lateral raise',2,'12–20','60 s','Machine raise'),{...e('Crunches',3,'10–15','45–60 s','Coached reverse crunch 2 × 8–12'),alternativePrescriptions:[{name:'Reverse crunch',sets:2,range:'8–12',cue:'Use this replacement only when coached.'}]},{...e('Plank',2,'20–40 seconds','45–60 s',''),timed:true}],finish:'15-minute walk at 0–4% incline.'}
};
export const recovery: Record<string,string> = {Wednesday:'20 minutes easy walking, then 10 minutes core: three rounds of a 30-second plank and 12 side crunches per side. Rest 60 seconds between rounds.',Friday:'Full rest day.',Sunday:'5-minute walk, 15-minute easy jog, then a 5-minute walk. Walking instead is fine.'};
export function weekday(date = new Date(), timezone = 'America/Chicago') { return new Intl.DateTimeFormat('en-US',{weekday:'long',timeZone:timezone}).format(date); }
export function dateKey(date = new Date(), timezone = 'America/Chicago') { return new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:timezone}).format(date); }
export function progression(reps: number[], rirs: (number | null)[], top: number, prescribed: number, complete: boolean, timed = false) { return complete && !timed && reps.length === prescribed && rirs.length === prescribed && reps.every(r=>r >= top) && rirs.every(r=>r !== null && r >= 2) ? 'Consider the smallest configured increase next time.' : 'Repeat the load and add reps within the range when ready.'; }
/** Monday containing an ISO local date. UTC arithmetic avoids DST-length days. */
export function weekStart(localDate: string): string {
 const date = new Date(`${localDate}T12:00:00Z`);
 date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
 return date.toISOString().slice(0,10);
}
export function sameWeek(a: string, b: string): boolean { return weekStart(a) === weekStart(b); }
/** Immutable source for the initial version; user edits create later versions. */
export function defaultProgramTemplate(){
 return {
  version:1,
  timezone:'America/Chicago',
  liftingDays:program,
  recoveryDays:recovery,
  warmup:'Three minutes walking or cycling, then two progressively heavier warm-up sets of the first exercise, about seven minutes total.',
  effort:'Leave about two reps in reserve.',
  liftingMinutes:{Monday:45,Tuesday:48,Thursday:48,Saturday:45},
  coreMinutes:{Monday:8,Saturday:8,Wednesday:10},
  constraints:['One new lift at a time.','No extra lifting days or automatic program changes.'],
 };
}
