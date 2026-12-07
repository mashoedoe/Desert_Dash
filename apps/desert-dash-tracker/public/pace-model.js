(() => {
  'use strict';
  const names=['Conservative','Balanced','Brisk'];
  // Same bulk response onset and wet/dry conversion as DashTraining's existing
  // glycogen_availability / fuel modules. A screening warning, not a bonk rule.
  const LOW_GLYCOGEN_MMOL_KG_DM=300, WET_PER_DRY=4.28, RESIDUE_G_PER_MMOL=.162;

  function summarize(input, config, fraction) {
    const stageMuscle=new Map();
    let carbs=0,fat=0;
    const rows=input.map(row=>{
      const hours=(row.finish-row.eta)/3600;
      const energy=row.mechanicalPower*hours*3.6/.23;
      const fatEnergy=Math.max(0,Math.min(energy-row.carbGrams*16.7,config.fatLimit*hours*37));
      const carbGrams=(energy-fatEnergy)/16.7;
      const muscle=carbGrams*config.share*.9;
      carbs+=carbGrams;fat+=fatEnergy/37;
      stageMuscle.set(row.stage,(stageMuscle.get(row.stage)||0)+muscle);
      return {...row,carbGrams,fatGrams:fatEnergy/37};
    });
    const seconds=rows.at(-1).finish-rows[0].eta;
    const muscle=[...stageMuscle.values()].reduce((a,b)=>a+b,0);
    const maxMuscle=Math.max(...stageMuscle.values());
    const usedPercent=100*maxMuscle/config.start;
    const concentration=config.density*config.fill/100*WET_PER_DRY/RESIDUE_G_PER_MMOL;
    const remainingConcentration=concentration*Math.max(0,1-usedPercent/100);
    return {rows,fraction,seconds,carbs,fat,muscle,usedPercent,
      stageCount:stageMuscle.size,remaining:[...stageMuscle.values()].reduce((n,m)=>n+Math.max(0,config.start-m),0),
      muscleShortage:[...stageMuscle.values()].reduce((n,m)=>n+Math.max(0,m-config.start),0),
      remainingConcentration,warning:remainingConcentration<LOW_GLYCOGEN_MMOL_KG_DM,
      power:rows.reduce((n,r)=>n+r.mechanicalPower*(r.finish-r.eta),0)/seconds,
      finish:rows.at(-1).finish};
  }

  function calculate(simulate,config,requests) {
    const cache=new Map();
    const evaluate=fraction=>{
      const key=fraction.toFixed(9);
      if(!cache.has(key)){
        const rows=simulate(fraction).filter(r=>!config.stage||r.stage===config.stage);
        if(!rows.length)throw new Error('No route segments for this stage.');
        cache.set(key,summarize(rows,config,fraction));
      }
      return cache.get(key);
    };
    const trial=fraction=>{
      try{return evaluate(fraction);}catch(error){
        if(error.code==='WEATHER_COVERAGE')return null;
        throw error;
      }
    };
    let grid;
    const plans=requests.map((request,index)=>{
      let result,note='';
      if(request.mode==='cp')result=evaluate(request.value/100);
      else {
        grid ||= Array.from({length:96},(_,i)=>trial((5+i)/100)).filter(Boolean);
        if(!grid.length)throw new Error('Weather does not cover any tested pacing scenario.');
        const candidates=grid.filter(r=>r.usedPercent<=request.value);
        // Weather at arrival can make fuel use non-monotone. Refine every
        // sampled crossing, rather than assuming a single monotone curve.
        for(let i=1;i<grid.length;i++){
          let a=grid[i-1],b=grid[i];
          if((a.usedPercent<=request.value)===(b.usedPercent<=request.value))continue;
          for(let j=0;j<16;j++){
            const mid=trial((a.fraction+b.fraction)/2);
            if(!mid)break;
            if(mid.usedPercent<=request.value)candidates.push(mid);
            if((a.usedPercent<=request.value)===(mid.usedPercent<=request.value))a=mid;else b=mid;
          }
        }
        result=candidates.sort((a,b)=>a.seconds-b.seconds)[0];
        if(!result){
          result=grid.reduce((a,b)=>a.usedPercent<b.usedPercent?a:b);
          note='Requested stores use is below the modeled range; showing the lowest demand found.';
        } else if(Math.abs(result.usedPercent-request.value)>.1){
          note='A power, speed or weather limit prevents using the requested stores at a faster modeled pace. Showing actual use.';
        }
      }
      return {...result,name:names[index],note};
    });
    // If caps/coasting make two complete physical scenarios identical, expose
    // one common setting instead of different CP labels for the same outcome.
    for(let i=0;i<plans.length;i++)for(let j=0;j<i;j++){
      const a=plans[i],b=plans[j];
      if(a.rows.length===b.rows.length&&a.rows.every((r,k)=>
        ['mechanicalPower','eta','finish','carbGrams'].every(key=>Math.abs(r[key]-b.rows[k][key])<1e-9))){
        a.fraction=b.fraction=Math.min(a.fraction,b.fraction);
        a.note=b.note='Power or speed limits make these scenarios identical; their CP setting and actual stores use are shown identically.';
      }
    }
    return plans;
  }

  // Include seconds so distinct scenarios are not hidden by whole-minute rounding.
  function duration(seconds){
    const tenths=Math.round(seconds*10),hours=Math.floor(tenths/36000),minutes=Math.floor(tenths%36000/600);
    return hours+'h '+minutes+'m '+(tenths%600/10).toFixed(1)+'s';
  }
  window.DashPace={calculate,summarize,duration,LOW_GLYCOGEN_MMOL_KG_DM};
})();
