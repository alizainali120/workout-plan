import {expect,it} from 'vitest';
import {workoutsCsv} from '../lib/workout-export';
it('exports warm-ups, working sets and quoted notes without spreadsheet formulas',()=>{
 const data=[{date:'2026-12-15',day:'Monday',title:'Upper A',ended:true,trainer:false,cardio:'15',pace:'',incline:'4',entries:[{name:'Synthetic, press',equipment:'Machine',setting:'=2+2',notes:'Text "quoted"',skipped:false,exercise:{},warmups:[{weight:'20',reps:'5',rir:'',done:true}],sets:[{weight:'30',reps:'8',rir:'2',done:true}]}]}];
 const csv=workoutsCsv(data);expect(csv.split('\r\n')).toHaveLength(3);expect(csv).toContain('"warmup"');expect(csv).toContain('"working"');expect(csv).toContain('"\'=2+2"');expect(csv).toContain('"Text ""quoted"""');
});
