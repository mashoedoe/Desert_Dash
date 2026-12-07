// Emit curve inputs using the production calculator, not a second implementation.
import fs from 'node:fs';
import vm from 'node:vm';
const read=name=>fs.readFileSync(new URL('../public/'+name,import.meta.url),'utf8');
const window={};
const context=vm.createContext({window,document:{addEventListener(){}}});
vm.runInContext(read('tyre-data.js'),context);
vm.runInContext(read('tyres.js'),context);
const surfaces=[[354,'Indoor wood track'],[294,'Outdoor concrete track'],[261,'New pavement'],
  [246.5,'Worn pavement / cracks'],[235.5,'Category 1 gravel'],[225,'Poor pavement / chipseal'],
  [212.5,'Category 2 gravel'],[199,'Cobblestone'],[187,'Category 3 gravel'],[170,'Category 4 gravel']];
const assumptions={system_kg:110,wheel_diameter_mm:622,speed_mph:17.5,casing:1,front_load_pct:46.5};
const tyres=Object.entries(window.DashTyreData.tyres).map(([id,tyre])=>{
  const size=parseFloat(tyre.name.split('\u00d7').at(-1));
  const width_mm=size<5?size*25.4:size;
  if(!Number.isFinite(width_mm)||width_mm<20||width_mm>65)throw new Error('Check width: '+tyre.name);
  const points=surfaces.map(([surface,label])=>({surface,label,
    crr:window.DashTyres.surfaceCoefficient(tyre,surface),
    front_psi:window.DashTyres.pressure(width_mm,110,surface,622,17.5,1,.97),
    rear_psi:window.DashTyres.pressure(width_mm,110,surface,622,17.5,1,1.03)}));
  return {id,...tyre,width_mm,measurement_count:['pavement','drum','cat1','cat2','cat3'].filter(k=>tyre[k]!==null).length,points};
});
process.stdout.write(JSON.stringify({source:window.DashTyreData.source,assumptions,tyres}));
