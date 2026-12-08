(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const keys=['easy','balanced','hard'];
  const modes=['stores','stores','stores'];
  const targets=[35,50,65];
  function edit(target) {
    keys.forEach((key,index)=>{
      if(target.id==='fuel-'+key){modes[index]='stores';targets[index]=Number(target.value);}
      if(target.id==='pace-cp-'+index){modes[index]='cp';targets[index]=Number(target.value);}
    });
  }

  function clear(message) {
    byId('team-fuel-status').textContent=message;
    byId('team-fuel-results').replaceChildren();
    byId('pace-status').textContent='';
  }

  function render(selectedStage, riderMass, simulateStage) {
    const bodyFat=byId('fuel-body-fat');
    const hasBodyFat=bodyFat.value.trim()!=='';
    byId('fuel-leg-label').textContent=hasBodyFat?'Leg + hip muscle (% of fat-free mass)':'Leg + hip muscle (% of rider)';
    if(hasBodyFat&&(!bodyFat.validity.valid||!Number.isFinite(Number(bodyFat.value)))){
      clear('Enter a valid body-fat percentage from 1 to 65, or leave it blank.');
      return;
    }
    const inputKeys=['leg','density','fill','fat','share'];
    const fields=inputKeys.map(key=>byId('fuel-'+key));
    fields.push(...keys.map((key,i)=>byId(modes[i]==='cp'?'pace-cp-'+i:'fuel-'+key)));
    if(fields.some(field=>!field.value||!field.validity.valid)){
      clear('Enter a valid value for each glycogen input.');
      return;
    }
    const [leg,density,fill,fatLimit,share]=fields.map(field=>Number(field.value));
    const massBasis=hasBodyFat?riderMass*(1-Number(bodyFat.value)/100):riderMass;
    const legMass=massBasis*leg/100;
    const start=legMass*density*fill/100;
    clear(Math.round(start)+' g estimated starting muscle glycogen per stage = '+legMass.toFixed(1)+' kg muscle × '+density+' g/kg × '+fill+'% starting fill. Estimated leg + hip muscle, including glutes: '+legMass.toFixed(1)+' kg from '+massBasis.toFixed(1)+' kg '+(hasBodyFat?'fat-free mass ('+Number(bodyFat.value)+'% body fat).':'rider mass; body fat not supplied.'));
    const requests=keys.map((key,i)=>({mode:modes[i],value:targets[i]}));
    const plans=window.DashPace.calculate(simulateStage,{stage:selectedStage,start,share:share/100,fatLimit,density,fill},requests);
    const table=document.createElement('table');
    const row=(values,heading=false)=>{
      const tr=document.createElement('tr');
      values.forEach(value=>{
        const cell=document.createElement(heading?'th':'td');
        if(heading)cell.scope='col';
        cell.textContent=value;tr.append(cell);
      });
      return tr;
    };
    table.createTHead().append(row(['Scenario','Adjusted CP','Stores used','Moving time','Avg power','Muscle used','Muscle left','Total carbs used','Fat used','Muscle shortage'],true));
    const body=table.createTBody();
    plans.forEach((r,i)=>{
      if(r.note)targets[i]=modes[i]==='cp'?r.fraction*100:r.usedPercent;
      byId('pace-cp-'+i).value=(r.fraction*100).toFixed(1);
      byId('fuel-'+keys[i]).value=r.usedPercent.toFixed(1);
      const tr=row([r.name+(r.warning?' · LOW GLYCOGEN':''),(r.fraction*100).toFixed(1)+'%',r.usedPercent.toFixed(1)+'%',
        window.DashPace.duration(r.seconds),Math.round(r.power)+' W',Math.round(r.muscle)+' g',Math.round(r.remaining)+' g',Math.round(r.carbs)+' g',Math.round(r.fat)+' g',Math.round(r.muscleShortage)+' g']);
      tr.className=r.warning?'fuel-warning':'';
      tr.title=r.note||(r.warning?'Estimated remaining muscle concentration is below 300 mmol/kg dry mass.':'');
      body.append(tr);
    });
    byId('team-fuel-results').append(table);
    byId('pace-status').textContent=(selectedStage?'Stage '+selectedStage+'.':'Full relay: a fresh rider starts each stage; stores-used % is the highest stage depletion. Table grams total all stages.')+' '+plans.filter(r=>r.note).map(r=>r.name+': '+r.note).join(' ');
    return plans;
  }

  function parsePersonal(data) {
    const basis=data?.glycogen_store_basis ?? data?.stores?.glycogen_store_basis;
    if(data?.fuel_version!=='2026-12-08-anatomical-stores-v1'||basis?.legacy_pool_scenario||basis?.history_requires_replay){
      throw new Error('Rerun this scenario with the updated DashTraining anatomical-store model. Older or unreplayed store assumptions cannot be used as a current result.');
    }
    const used=data?.muscle_glycogen_used_g ?? data?.stores?.muscle_glycogen_used_g;
    const remaining=data?.muscle_glycogen_left_g ?? data?.stores?.muscle_glycogen_left_g;
    const carbs=data?.cho_g;
    if(![used,remaining,carbs].every(n=>Number.isFinite(n)&&n>=0))throw new Error('This result needs cho_g, muscle_glycogen_used_g and muscle_glycogen_left_g.');
    return {used,remaining,carbs,fat:data.fat_g,unmet:data.cho_unmet_g};
  }

  document.addEventListener('DOMContentLoaded',()=>{
    const privateResults=new Map();
    const stage=byId('personal-fuel-stage');
    const output=byId('personal-fuel-result');
    const fileInput=byId('personal-fuel-file');
    let generation=0;
    function display(){
      const r=privateResults.get(stage.value);
      output.textContent=r?'Stage '+stage.value+' · '+r.used+' g muscle glycogen used · '+r.remaining+' g muscle glycogen left · '+r.carbs+' g carbohydrate energy equivalent.'+(Number.isFinite(r.fat)?' Fat used: '+r.fat+' g.':'')+(Number.isFinite(r.unmet)?' Unmet carbohydrate demand: '+r.unmet+' g.':''):'No private result loaded for Stage '+stage.value+'.';
    }
    stage.addEventListener('change',display);
    fileInput.addEventListener('change',async()=>{
      const file=fileInput.files[0],target=stage.value,token=++generation;
      if(!file)return;
      try{
        if(file.size>5000000)throw new Error('Choose a summary JSON under 5 MB.');
        const result=parsePersonal(JSON.parse(await file.text()));
        if(token!==generation)return;
        privateResults.set(target,result);
        display();
      }catch(error){if(token===generation)output.textContent=error.message;}
      if(token===generation)fileInput.value='';
    });
    byId('personal-fuel-clear').addEventListener('click',()=>{
      generation++;
      privateResults.clear();
      fileInput.value='';
      display();
    });
    display();
  });

  window.DashFuel={render,clear,edit,parsePersonal};
})();
