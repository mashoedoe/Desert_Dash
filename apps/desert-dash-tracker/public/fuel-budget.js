(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const labels = ['Easy','Balanced','Hard'];

  function summarize(rows, muscleShare, fatLimit) {
    let carbs=0, fat=0;
    for(const row of rows){
      const hours=(row.finish-row.eta)/3600;
      const energy=row.mechanicalPower*hours*3.6/.23;
      const fatEnergy=Math.max(0,Math.min(energy-row.carbGrams*16.7,fatLimit*hours*37));
      fat+=fatEnergy/37;
      carbs+=(energy-fatEnergy)/16.7;
    }
    const seconds = rows.at(-1).finish-rows[0].eta;
    const power = rows.reduce((sum,row)=>sum+row.mechanicalPower*(row.finish-row.eta),0)/seconds;
    return {carbs,fat,seconds,power,muscle:carbs*muscleShare*.9,finish:rows.at(-1).finish};
  }

  function solve(simulate, start, muscleShare, budgets, fatLimit) {
    // Arrival-time weather can make depletion non-monotone with power.
    // Evaluate the same candidates for each budget so feasible sets stay nested.
    const candidates=Array.from({length:66},(_,i)=>summarize(simulate((20+i)/100),muscleShare,fatLimit));
    const fastest=candidates.sort((a,b)=>a.seconds-b.seconds);
    return budgets.map(budget=>fastest.find(candidate=>candidate.muscle<=start*budget));
  }

  function clear(message) {
    byId('team-fuel-status').textContent=message;
    byId('team-fuel-results').replaceChildren();
  }

  function render(selectedStage, riderMass, simulateStage) {
    const bodyFat=byId('fuel-body-fat');
    const hasBodyFat=bodyFat.value.trim()!=='';
    byId('fuel-leg-label').textContent=hasBodyFat?'Leg lean mass (% of fat-free mass)':'Leg lean mass (% of rider)';
    if(hasBodyFat&&(!bodyFat.validity.valid||!Number.isFinite(Number(bodyFat.value)))){
      clear('Enter a valid body-fat percentage from 1 to 65, or leave it blank.');
      return;
    }
    const keys=['leg','density','pool','fill','fat','share','easy','balanced','hard'];
    const fields=keys.map(key=>byId('fuel-'+key));
    if(fields.some(field=>!field.value||!field.validity.valid)){
      clear('Enter a valid value for each glycogen input.');
      return;
    }
    const [leg,density,multiplier,fill,fatLimit,share,...percentages]=fields.map(field=>Number(field.value));
    if(percentages[0]>percentages[1]||percentages[1]>percentages[2]){
      clear('Set budgets in ascending order from Easy to Hard.');
      return;
    }
    const massBasis=hasBodyFat?riderMass*(1-Number(bodyFat.value)/100):riderMass;
    const legMass=massBasis*leg/100;
    const start=legMass*density*multiplier*fill/100;
    clear(Math.round(start)+' g estimated starting muscle glycogen per stage. Estimated leg lean mass: '+legMass.toFixed(1)+' kg from '+massBasis.toFixed(1)+' kg '+(hasBodyFat?'fat-free mass ('+Number(bodyFat.value)+'% body fat).':'rider mass; body fat not supplied.'));
    const table=document.createElement('table');
    const row=(values,heading=false)=>{
      const tr=document.createElement('tr');
      values.forEach(value=>{
        const cell=document.createElement(heading?'th':'td');
        if(heading)cell.scope='col';
        cell.textContent=value;
        tr.append(cell);
      });
      return tr;
    };
    table.createTHead().append(row(['Stage','Budget','Moving time','Avg power','Muscle used','Muscle left','Total carbs used','Fat used'],true));
    const body=table.createTBody();
    for(const stage of selectedStage?[selectedStage]:[1,2,3,4,5]){
      const estimates=solve(fraction=>simulateStage(stage,fraction),start,share/100,percentages.map(n=>n/100),fatLimit);
      estimates.forEach((r,index)=>{
        const budget=labels[index]+' · '+percentages[index]+'%';
        if(!r){
          body.append(row([stage,budget,'Over budget at tested paces','—','—','—','—','—']));
          return;
        }
        const minutes=Math.round(r.seconds/60);
        body.append(row([stage,budget,Math.floor(minutes/60)+'h '+minutes%60+'m',
          Math.round(r.power)+' W',Math.round(r.muscle)+' g',Math.round(start-r.muscle)+' g',Math.round(r.carbs)+' g',Math.round(r.fat)+' g']));
      });
    }
    byId('team-fuel-results').append(table);
  }

  function parsePersonal(data) {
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

  window.DashFuel={render,clear};
})();
