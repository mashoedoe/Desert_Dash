import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
const read=name=>readFileSync(new URL('../public/'+name,import.meta.url),'utf8');

function app() {
  const elements={},ready=[];
  function element(value='') {
    return {value,defaultValue:value,validity:{valid:true},textContent:'',children:[],style:{},listeners:{},checked:false,
      append(...nodes){this.children.push(...nodes);},replaceChildren(...nodes){this.children=nodes;},
      createTHead(){const h=element();this.append(h);return h;},createTBody(){const b=element();this.append(b);return b;},
      addEventListener(type,fn){this.listeners[type]=fn;},setAttribute(key,value){this[key]=value;}};
  }
  const html=read('index.html');
  for(const match of html.matchAll(/<[^>]+\bid="([^"]+)"[^>]*>/g)){
    assert.ok(!elements[match[1]],'duplicate HTML id: '+match[1]);
    elements[match[1]]=element(match[0].match(/\bvalue="([^"]*)"/)?.[1]||'');
    elements[match[1]].id=match[1];
  }
  elements['weather-source'].value='history';elements['wind-pace'].value='1';elements['personal-fuel-stage'].value='1';
  const window={RaceWind:{windEffect:()=>0,colour:()=>'#000'},DashTyres:{crr:()=>.01158}};
  const hourly=Object.fromEntries(Object.entries({wind_speed_10m:15,wind_direction_10m:90,temperature_2m:25,
    relative_humidity_2m:50,shortwave_radiation:250}).map(([k,v])=>[k,Array(72).fill(v)]));
  const context=vm.createContext({window,document:{getElementById:id=>elements[id],createElement:()=>element(),
    addEventListener:(type,fn)=>{if(type==='DOMContentLoaded')ready.push(fn);}},
    fetch:async()=>({ok:true,json:async()=>Array.from({length:9},()=>({hourly}))}),
    Intl,Date,URL,URLSearchParams,AbortSignal,Blob,setTimeout});
  for(const file of ['pace-model.js','fuel-budget.js','dash-weather.js'])vm.runInContext(read(file),context);
  ready.forEach(fn=>fn());
  let plans;
  const render=window.DashFuel.render;
  window.DashFuel.render=(...args)=>(plans=render(...args));
  const route=JSON.parse(read('route-2024.json'));
  async function settle(){await new Promise(setImmediate);assert.equal(elements['weather-plans'].children.length,3,elements['weather-status'].textContent);}
  function compare(){
    const cards=elements['weather-plans'].children;
    const rows=elements['team-fuel-results'].children[0].children[1].children;
    plans.forEach((p,i)=>{
      const cells=rows[i].children.map(c=>c.textContent);
      assert.ok(cards[i].textContent.includes(cells[3]),'card/table time mismatch');
      assert.ok(cards[i].textContent.includes(cells[1]+' adjusted CP'),'card/table CP mismatch');
      assert.ok(cards[i].textContent.includes(cells[2]+' muscle stores used'),'card/table depletion mismatch');
      assert.ok(cards[i].textContent.includes(cells[7]+' total carbohydrate use'),'card/table carbohydrate mismatch');
      assert.equal(cards[i].className.includes('fuel-warning'),p.warning);
      assert.equal(rows[i].className==='fuel-warning',p.warning);
    });
  }
  return {elements,get plans(){return plans;},compare,
    async stage(stage){window.DashWeather.setRoute(route,stage,{}, {removeLayer(){}}, {setStyle(){}});await settle();compare();},
    async edit(id,value){const field=elements[id];field.value=String(value);elements['pace-controls'].listeners.change({target:field});await settle();compare();}};
}

test('real GPX: both displays remain identical through stores/CP edits, stage changes and the full relay',async()=>{
  const a=app();await a.stage(1);
  assert.equal(new Set(a.plans.map(p=>p.seconds)).size,3);
  assert.deepEqual(Array.from(a.plans,p=>p.warning),[false,true,true]);
  const before=a.plans[1];
  await a.edit('fuel-balanced',55);
  assert.notEqual(a.plans[1].fraction,before.fraction);
  assert.notEqual(a.plans[1].seconds,before.seconds);
  const carbs=a.plans[1].carbs;
  await a.edit('pace-cp-1',Math.min(99,a.plans[1].fraction*100+5));
  assert.notEqual(a.plans[1].carbs,carbs);
  for(const stage of [2,3,4,5,0])await a.stage(stage);
  assert.equal(a.plans[0].stageCount,5);
});
