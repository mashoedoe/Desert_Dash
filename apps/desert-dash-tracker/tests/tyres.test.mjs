import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

const read=name=>readFileSync(new URL('../public/'+name,import.meta.url),'utf8');
function calculator() {
  const elements={},listeners={};
  function element(value='') {
    const classes=new Set();
    return {value,defaultValue:value,validity:{valid:true},dataset:{},
      classList:{toggle:(c,on)=>on?classes.add(c):classes.delete(c),
        remove:c=>classes.delete(c),add:c=>classes.add(c),contains:c=>classes.has(c)},
      addEventListener(type,fn){this[type]=fn;}};
  }
  const inputs={front:'',rear:'','front-custom':'','rear-custom':'',balance:'46.5',
    mass:'',unit:'1','width-front':'','width-rear':'',surface:'187',diameter:'622',
    speed:'17.5',casing:'1',crr:'',pressure:'',setup:''};
  for(const [id,value] of Object.entries(inputs))elements['tyre-'+id]=element(value);
  elements['weather-mass']=element('110');
  const surface=elements['tyre-surface'];
  const names={'261':'New pavement','246.5':'Worn pavement / cracks','235.5':'Category 1 gravel',
    '225':'Poor pavement / chipseal','212.5':'Category 2 gravel','199':'Cobblestone',
    '187':'Category 3 gravel','170':'Category 4 gravel','354':'Indoor wood track','294':'Outdoor concrete track'};
  Object.defineProperty(surface,'selectedOptions',{get:()=>[{textContent:names[surface.value]}]});
  const document={getElementById:id=>elements[id],dispatchEvent(){},
    addEventListener:(type,fn)=>listeners[type]=fn};
  const context=vm.createContext({window:{},document,Event:class {}});
  vm.runInContext(read('tyre-data.js'),context);
  vm.runInContext(read('tyres.js'),context);
  listeners.DOMContentLoaded();
  return {api:context.window.DashTyres,data:context.window.DashTyreData.tyres,
    field:id=>elements['tyre-'+id],change:()=>elements['tyre-setup'].change()};
}
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-12,`${actual} != ${expected}`);
const rs='schwalbe-g-one-rs-pro-700-45',rx='schwalbe-g-one-rx-pro-700-45';

test('all tyre records retain the agreed measured surface anchors',()=>{
  const {api,data}=calculator();
  assert.equal(Object.keys(data).length,60);
  for(const tyre of Object.values(data)) {
    for(const [surface,column] of [[261,'pavement'],[246.5,'drum'],[212.5,'cat1'],[187,'cat2'],[170,'cat3']]) {
      const result=api.surfaceCoefficient(tyre,surface);
      if(tyre[column]===null){
        if(result)assert.equal(result.estimated,true);
      }
      else {close(result.value,tyre[column]);assert.equal(result.estimated,false);}
    }
  }
});

test('intermediate surfaces use the correct bounding anchors and SILCA positions',()=>{
  const {api,data}=calculator(),tyre=data[rs];
  close(api.surfaceCoefficient(tyre,235.5).value,0.006508823529411765);
  close(api.surfaceCoefficient(tyre,225).value,0.007280882352941177);
  close(api.surfaceCoefficient(tyre,199).value,0.009841176470588235);
  for(const surface of [235.5,225,199])assert.equal(api.surfaceCoefficient(tyre,surface).estimated,true);
});

test('two measured values cover every surface; wider brackets retain their provenance',()=>{
  const {api,data}=calculator();
  for(const tyre of Object.values(data)) {
    for(const [surface,a,b] of [[235.5,'drum','cat1'],[225,'drum','cat1'],[199,'cat1','cat2']]) {
      const result=api.surfaceCoefficient(tyre,surface);
      if(tyre[a]===null||tyre[b]===null){
        if(result){
          assert.equal(result.estimated,true);
          assert.equal(result.anchors.length,2);
          for(const anchor of result.anchors)assert.equal(anchor.value,tyre[anchor.column]);
        }
      }
      else assert.ok(result.value>=Math.min(tyre[a],tyre[b])&&result.value<=Math.max(tyre[a],tyre[b]));
    }
  }
  for(const tyre of Object.values(data)){
    const count=['pavement','drum','cat1','cat2','cat3'].filter(key=>tyre[key]!==null).length;
    if(count>=2)for(const surface of [354,294,261,246.5,235.5,225,212.5,199,187,170])
      assert.ok(api.surfaceCoefficient(tyre,surface),`${tyre.name} / ${surface}`);
  }
  const wide=api.surfaceCoefficient({pavement:.004,cat1:.008},246.5);
  close(wide.value,.005195876288659794);
  assert.equal(wide.extrapolated,false);
  const outward=api.surfaceCoefficient({cat1:.008,cat2:.011},170);
  close(outward.value,.013);
  assert.equal(outward.extrapolated,true);
});

test('all 60 tyres have positive, ordered track estimates without altering measurements',()=>{
  const {api,data}=calculator();
  let inferred=0;
  for(const tyre of Object.values(data)) {
    const before=JSON.stringify(tyre);
    const indoor=api.surfaceCoefficient(tyre,354),outdoor=api.surfaceCoefficient(tyre,294);
    assert.ok(Number.isFinite(indoor.value)&&indoor.value>0);
    assert.ok(indoor.value<outdoor.value);
    assert.equal(indoor.extrapolated,true);assert.equal(outdoor.extrapolated,true);
    assert.equal(indoor.pavementEstimated,tyre.pavement===null);
    if(tyre.pavement===null)inferred++;
    else {
      close(indoor.value,tyre.pavement*2/3);
      close(outdoor.value,tyre.pavement*14/15);
      assert.ok(outdoor.value<tyre.pavement);
    }
    assert.equal(JSON.stringify(tyre),before);
  }
  assert.equal(inferred,7);
  close(api.surfaceCoefficient(data[rs],354).value,.0028);
  close(api.surfaceCoefficient(data[rs],294).value,.00392);
  assert.equal(api.surfaceCoefficient({},354),null);
  assert.equal(api.surfaceCoefficient({},294),null);
});

test('missing pavement uses its own nearest two measurements and is labelled',()=>{
  const {api,data,field,change}=calculator();
  close(api.surfaceCoefficient({drum:.006,cat1:.009},354).value,.003147058823529412);
  assert.equal(api.surfaceCoefficient({drum:.006},354),null);
  const id='conti-terra-speed-700-45';
  assert.equal(data[id].pavement,null);
  field('front').value=field('rear').value=id;field('surface').value='354';change();
  assert.equal(field('crr').title,'extrapolated');
  assert.equal(field('front-custom').title,'extrapolated');
  assert.ok(field('crr').classList.contains('tyre-result-ready'));
  field('surface').value='261';change();
  assert.equal(field('crr').title,'extrapolated');
});

test('surface changes refresh both wheel fields, setup Crr, pressure and labels',()=>{
  const {field,change}=calculator();
  field('front').value=rx;field('rear').value=rs;
  field('width-front').value=field('width-rear').value='44';change();
  assert.equal(field('front-custom').value,'0.01190');
  assert.equal(field('rear-custom').value,'0.01130');
  assert.match(field('crr').textContent,/^Category 3 gravel setup Crr: 0.01158/);
  assert.equal(field('crr').title,'');
  assert.equal(field('front-custom').title,'');
  assert.ok(field('crr').classList.contains('tyre-result-ready'));
  const pressure=field('pressure').textContent;
  field('surface').value='246.5';change();
  assert.equal(field('front-custom').value,'0.00540');
  assert.equal(field('rear-custom').value,'0.00570');
  assert.match(field('crr').textContent,/^Worn pavement \/ cracks setup Crr: 0.00556/);
  assert.notEqual(field('pressure').textContent,pressure);
  field('surface').value='225';change();
  assert.match(field('crr').textContent,/^Poor pavement \/ chipseal setup Crr:/);
  assert.equal(field('crr').title,'interpolated');
  assert.equal(field('front-custom').title,'interpolated');
  assert.doesNotMatch(field('crr').textContent,/interpolated|extrapolated/);
  field('surface').value='354';change();
  assert.equal(field('front-custom').value,'0.00307');
  assert.equal(field('rear-custom').value,'0.00280');
  assert.match(field('crr').textContent,/^Indoor wood track setup Crr:/);
  assert.equal(field('crr').title,'extrapolated');
  assert.ok(field('crr').classList.contains('tyre-result-ready'));
  field('surface').value='294';change();
  assert.equal(field('front-custom').value,'0.00429');
  assert.equal(field('rear-custom').value,'0.00392');
  assert.match(field('crr').textContent,/^Outdoor concrete track setup Crr:/);
  assert.equal(field('crr').title,'extrapolated');
});

test('custom Crr remains editable and is not overwritten by surface updates',()=>{
  const {api,field,change}=calculator();
  field('front').value=field('rear').value=rs;change();
  field('front').value='custom';change();
  assert.equal(field('front-custom').value,'');
  assert.equal(field('front-custom').readOnly,false);
  assert.equal(field('front-custom').title,'');
  assert.equal(api.crr(),null);
  field('front-custom').value='.006';change();
  field('surface').value='225';change();
  assert.equal(field('front-custom').value,'.006');
  field('front-custom').validity.valid=false;change();assert.equal(api.crr(),null);
  field('front-custom').validity.valid=true;
  field('front').value=rs;change();
  assert.equal(field('front-custom').readOnly,true);
  assert.equal(field('front-custom').value,'0.00728');
});

test('HTML loads data before calculator and keeps Category 3 gravel as default',()=>{
  const html=read('index.html');
  assert.ok(html.indexOf('src="tyre-data.js"')<html.indexOf('src="tyres.js"'));
  assert.match(html,/<option value="187" selected>Category 3 gravel<\/option>/);
  assert.doesNotMatch(html,/automatically fills in its Karrasch Category 2/);
  for(const wheel of ['front','rear'])assert.match(html,new RegExp('id="tyre-width-'+wheel+'" min="20" max="65"'));
});

test('all 600 tyre/surface slots are covered except seven single-measurement cases',()=>{
  const {api,data}=calculator();
  const counts={354:60,294:60,261:60,246.5:59,235.5:59,225:59,212.5:59,199:59,187:59,170:59};
  let available=0,missing=0;
  for(const [surface,count] of Object.entries(counts)){
    let actual=0;
    for(const tyre of Object.values(data)){
      const result=api.surfaceCoefficient(tyre,Number(surface));
      if(!result){missing++;continue;}
      assert.ok(Number.isFinite(result.value)&&result.value>0&&result.value<.05);
      actual++;available++;
    }
    assert.equal(actual,count);
  }
  assert.equal(available,593);assert.equal(missing,7);
});

test('pressure is positive across 55,200 supported input combinations for both wheels',()=>{
  const {api}=calculator();
  let count=0;
  for(const kg of [35,50,95,110,180])for(let width=20;width<=65;width++)
    for(const surface of [354,294,261,246.5,235.5,225,212.5,199,187,170])
      for(const diameter of [559,571,584,622])for(const speed of [14,24])for(const casing of [0,.91,1]){
        const front=api.pressure(width,kg,surface,diameter,speed,casing,.97);
        const rear=api.pressure(width,kg,surface,diameter,speed,casing,1.03);
        assert.ok(Number.isFinite(front)&&front>0);
        assert.ok(Number.isFinite(rear)&&rear>front);
        count++;
      }
  assert.equal(count,55200);
});

test('unsupported widths and invalid numerical inputs cannot display pressure results',()=>{
  const {api,field,change}=calculator();
  for(const width of [19.9,65.1,80,90,NaN,Infinity])
    assert.equal(api.pressure(width,110,187,622,17.5,1,.97),null);
  assert.equal(api.pressure(44,NaN,187,622,17.5,1,.97),null);
  field('width-front').value=field('width-rear').value='44';change();
  assert.ok(field('pressure').classList.contains('tyre-result-ready'));
  field('width-front').value='80';change();
  assert.match(field('pressure').textContent,/20-65 mm/);
  assert.ok(!field('pressure').classList.contains('tyre-result-ready'));
});
