import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
const context=vm.createContext({window:{}});
vm.runInContext(readFileSync(new URL('../public/pace-model.js',import.meta.url),'utf8'),context);
const P=context.window.DashPace;
const config={stage:1,start:100,share:1,fatLimit:10000,density:18,fill:100};
const simulate=f=>[{stage:1,eta:0,finish:3600/f,mechanicalPower:200*f,carbGrams:100*f*f}];
const close=(a,b,tolerance=1e-4)=>assert.ok(Math.abs(a-b)<tolerance,`${a} != ${b}`);

test('editing stores solves different CP settings, burn and time from one scenario',()=>{
  const requests=[20,40,60].map(value=>({mode:'stores',value}));
  const plans=P.calculate(simulate,config,requests);
  plans.forEach((r,i)=>{close(r.usedPercent,requests[i].value);close(r.carbs*.9,r.muscle);close(r.rows[0].finish,r.finish);});
  assert.ok(plans[0].fraction<plans[1].fraction&&plans[1].fraction<plans[2].fraction);
  assert.ok(plans[0].seconds>plans[1].seconds&&plans[1].seconds>plans[2].seconds);
});

test('editing CP recalculates carbohydrate use and depletion rather than retaining a budget label',()=>{
  const [a,b]=P.calculate(simulate,config,[{mode:'cp',value:50},{mode:'cp',value:80}]);
  close(a.usedPercent,22.5);close(b.usedPercent,57.6);
  close(a.carbs,25);close(b.carbs,64);
  assert.notEqual(a.seconds,b.seconds);
});

test('identical requests give identical physical scenarios; capped results expose actual depletion',()=>{
  const capped=f=>simulate(Math.min(.7,f));
  const [a,b]=P.calculate(capped,config,[{mode:'stores',value:80},{mode:'stores',value:90}]);
  close(a.usedPercent,b.usedPercent);close(a.fraction,b.fraction);close(a.seconds,b.seconds);
  assert.match(a.note,/identical/);
  const [c,d]=P.calculate(capped,config,[{mode:'cp',value:80},{mode:'cp',value:90}]);
  close(c.fraction,d.fraction);close(c.usedPercent,d.usedPercent);
});

test('below-range targets are identified and do not fabricate a feasible pace',()=>{
  const [r]=P.calculate(simulate,config,[{mode:'stores',value:0}]);
  assert.ok(r.usedPercent>0);assert.match(r.note,/below the modeled range/);
});

test('missing weather excludes unsupported candidates without swallowing programming errors',()=>{
  const weatherLimited=f=>{
    if(f<.3){const e=new Error('Missing hourly forecast');e.code='WEATHER_COVERAGE';throw e;}
    return simulate(f);
  };
  const [r]=P.calculate(weatherLimited,config,[{mode:'stores',value:40}]);
  assert.ok(r.fraction>=.3);close(r.usedPercent,40);
  assert.throws(()=>P.calculate(()=>{throw new Error('unexpected');},config,[{mode:'stores',value:40}]),/unexpected/);
});

test('warning uses remaining concentration, accounts for loading, and has a precise boundary',()=>{
  const rows=[{stage:1,eta:0,finish:3600,mechanicalPower:200,carbGrams:40}];
  const r=P.summarize(rows,config,.6);
  const boundaryDensity=300*.162/4.28/(1-r.usedPercent/100);
  assert.equal(P.summarize(rows,{...config,density:boundaryDensity+.01},.6).warning,false);
  assert.equal(P.summarize(rows,{...config,density:boundaryDensity-.01},.6).warning,true);
  assert.ok(P.summarize(rows,{...config,fill:150},.6).remainingConcentration>r.remainingConcentration);
});

test('full relay has separate stores per rider and is warned by its most depleted stage',()=>{
  const rows=[...simulate(.8),{stage:2,eta:4500,finish:9000,mechanicalPower:160,carbGrams:128}];
  const r=P.summarize(rows,{...config,stage:null},.8);
  close(r.usedPercent,115.2);close(r.muscleShortage,15.2);close(r.remaining,42.4);
  assert.equal(r.stageCount,2);assert.equal(r.warning,true);
});

test('nonmonotone fuel demand is searched across crossings',()=>{
  const sim=f=>[{stage:1,eta:0,finish:3600/f,mechanicalPower:200*f,carbGrams:30+40*Math.sin(f*10)**2}];
  const [r]=P.calculate(sim,config,[{mode:'stores',value:40}]);
  assert.ok(r.usedPercent<=40.00001);assert.ok(r.fraction>.9);
});

test('durations preserve sub-minute differences and both displays consume shared plans',()=>{
  assert.notEqual(P.duration(3600),P.duration(3601));
  const source=readFileSync(new URL('../public/dash-weather.js',import.meta.url),'utf8');
  assert.match(source,/const plans=window\.DashFuel\.render/);
  assert.doesNotMatch(source,/levels\.map|if\(byId\('team-fuel'\)\.open\)/);
  assert.match(source,/selection=plans\[Number\(byId\('wind-pace'\)\.value\)\]\.rows/);
  const css=readFileSync(new URL('../public/wind.css',import.meta.url),'utf8');
  assert.match(css,/fuel-warning[^}]*color:#a31524;font-weight:800;font-style:italic/);
});
