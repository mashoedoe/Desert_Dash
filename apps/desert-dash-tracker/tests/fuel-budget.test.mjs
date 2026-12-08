import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

function calculator() {
  const elements={};
  const element=(value='')=>({value,validity:{valid:true},textContent:'',children:[],
    append(...children){this.children.push(...children);},
    replaceChildren(...children){this.children=children;},
    createTHead(){const head=element();this.append(head);return head;},
    createTBody(){const body=element();this.append(body);return body;}});
  const inputs={'body-fat':'',leg:'18',density:'18',fill:'100',fat:'40',share:'70',easy:'35',balanced:'50',hard:'65'};
  for(const [name,value] of Object.entries(inputs))elements['fuel-'+name]=element(value);
  for(let i=0;i<3;i++)elements['pace-cp-'+i]=element(String(60+i*8));
  for(const name of ['fuel-leg-label','team-fuel-status','team-fuel-results','pace-status'])elements[name]=element();
  const context=vm.createContext({window:{},document:{
    getElementById:id=>elements[id],createElement:()=>element(),addEventListener(){}}});
  vm.runInContext(readFileSync(new URL('../public/pace-model.js',import.meta.url),'utf8'),context);
  vm.runInContext(readFileSync(new URL('../public/fuel-budget.js',import.meta.url),'utf8'),context);
  let simulations=0;
  return {elements,parsePersonal:data=>context.window.DashFuel.parsePersonal(data),render(mass=100){
    context.window.DashFuel.render(1,mass,()=>{simulations++;return [{eta:0,finish:3600,stage:1,mechanicalPower:100,carbGrams:100}];});
  },get simulations(){return simulations;},get status(){return elements['team-fuel-status'].textContent;}};
}

test('unknown body fat uses muscle mass times concentration without invented capacity',()=>{
  const c=calculator();c.render();
  assert.match(c.status,/^324 g/);
  assert.match(c.status,/18\.0 kg from 100\.0 kg rider mass; body fat not supplied/);
  assert.equal(c.elements['fuel-leg-label'].textContent,'Leg + hip muscle (% of rider)');
  assert.equal(c.elements['team-fuel-results'].children.length,1);
});

test('known body fat excludes fat mass and identifies the leg-percentage basis',()=>{
  const c=calculator();c.elements['fuel-body-fat'].value='20';c.render();
  assert.match(c.status,/^259 g/);
  assert.match(c.status,/14\.4 kg from 80\.0 kg fat-free mass \(20% body fat\)/);
  assert.equal(c.elements['fuel-leg-label'].textContent,'Leg + hip muscle (% of fat-free mass)');
  c.elements['fuel-leg'].value='22.5';c.render();
  assert.match(c.status,/^324 g/);
  c.elements['fuel-body-fat'].value='';c.elements['fuel-leg'].value='18';c.render();
  assert.match(c.status,/^324 g/);
  assert.equal(c.elements['fuel-leg-label'].textContent,'Leg + hip muscle (% of rider)');
});

test('different fat fractions prevent total body mass alone from doubling stores',()=>{
  const c=calculator();c.elements['fuel-body-fat'].value='10';c.render(60);
  assert.match(c.status,/^175 g/);
  c.elements['fuel-body-fat'].value='40';c.render(120);
  assert.match(c.status,/^233 g/);
});

test('invalid optional input clears stale results without running the solver',()=>{
  const c=calculator();c.render();const before=c.simulations;
  c.elements['fuel-body-fat'].value='66';c.elements['fuel-body-fat'].validity.valid=false;c.render();
  assert.match(c.status,/valid body-fat percentage/);
  assert.equal(c.simulations,before);
  assert.equal(c.elements['team-fuel-results'].children.length,0);
});

test('the optional body-fat field has bounds and describes the mass conversion',()=>{
  const html=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
  assert.match(html,/<input id="fuel-body-fat" type="number" min="1" max="65" step="\.1" placeholder="Leave blank if unknown" aria-describedby="fuel-mass-note">/);
  assert.match(html,/Fat-free mass includes bone, organs and other tissue/);
  assert.doesNotMatch(html,/id="fuel-pool"/);
});

test('loading changes glycogen concentration rather than adding muscle mass',()=>{
  const c=calculator();c.elements['fuel-fill'].value='150';c.render();
  assert.match(c.status,/^486 g/);
  assert.match(c.status,/18\.0 kg muscle × 18 g\/kg × 150% starting fill/);
});

test('private results must use the corrected store model without legacy or unreplayed stores',()=>{
  const c=calculator();
  const current={fuel_version:'2026-12-08-anatomical-stores-v1',cho_g:200,muscle_glycogen_used_g:100,muscle_glycogen_left_g:200};
  assert.equal(c.parsePersonal(current).remaining,200);
  assert.throws(()=>c.parsePersonal({...current,fuel_version:'2026-11-17-headunit-environment-v3'}),/Rerun this scenario/);
  assert.throws(()=>c.parsePersonal({...current,glycogen_store_basis:{history_requires_replay:true}}),/Rerun this scenario/);
  assert.throws(()=>c.parsePersonal({...current,glycogen_store_basis:{legacy_pool_scenario:2}}),/Rerun this scenario/);
});
