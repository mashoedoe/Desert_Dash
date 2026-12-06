(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const value = key => Number(byId('tyre-'+key).value);
  const distribution = {50:[1,1],48:[.985,1.01],47:[.975,1.02],46.5:[.97,1.03]};
  function coefficient(wheel) {
    const field=byId('tyre-'+wheel);
    if(field.value==='custom'){
      const custom=byId('tyre-'+wheel+'-custom');
      return custom.validity.valid ? Number(custom.value) || null : null;
    }
    return Number(field.value)||null;
  }
  function crr() {
    const front=coefficient('front'),rear=coefficient('rear');
    if(front===null||rear===null)return null;
    const frontLoad=value('balance')/100;
    return front*frontLoad+rear*(1-frontLoad);
  }

  function pressure(width,kg,surface,diameter,speed,casing,balance) {
    const stiffness=(kg-50)/2+surface;
    const radius=width+diameter/2;
    const displacement=.5*9.81/(stiffness*(20/width));
    const widthCurve=((-0.00006*width+.0079)*width-.4102)*width+12.725;
    const center=226.44*widthCurve/(displacement*(2*radius-displacement));
    const speedScale=.97+.06*(speed-10)/23;
    const casingScale=casing || (width<=32?1.05:width<=40?1.06:width<=48?1.07:1.08);
    return center*speedScale*casingScale*balance;
  }

  function update() {
    for(const wheel of ['front','rear']){
      const selection=byId('tyre-'+wheel).value;
      const field=byId('tyre-'+wheel+'-custom');
      field.disabled=false;
      field.readOnly=selection!=='custom';
      if(selection!=='custom')field.value=selection;
      else if(field.dataset.crrSource!=='custom')field.value='';
      field.dataset.crrSource=selection;
    }
    const result=crr();
    byId('tyre-crr').classList.toggle('tyre-result-ready',result!==null);
    byId('tyre-crr').textContent=result===null?'Select both tyres and enter any measured Crr values to calculate setup Crr. The planner uses an example Crr of 0.0090 meanwhile.':
      'Karrasch Category 2 setup Crr: '+result.toFixed(5)+' (weighted by front/rear load).';
    byId('tyre-pressure').classList.remove('tyre-result-ready');
    const kg=value('mass') ? value('mass')*value('unit') : Number(byId('weather-mass').value || byId('weather-mass').defaultValue);
    const front=value('width-front'),rear=value('width-rear');
    if(!front||!rear||kg<35||kg>180||['mass','width-front','width-rear'].some(key=>!byId('tyre-'+key).validity.valid)){
      byId('tyre-pressure').textContent='Enter both measured widths and a valid system weight to estimate pressure.';
      return;
    }
    const inputs=[kg,value('surface'),value('diameter'),value('speed'),value('casing')];
    const [frontBalance,rearBalance]=distribution[value('balance')];
    const f=pressure(front,...inputs,frontBalance),r=pressure(rear,...inputs,rearBalance);
    const display=p=>(Math.round(p*2)/2).toFixed(1)+' psi ('+(p*.0689476).toFixed(1)+' bar)';
    byId('tyre-pressure').classList.add('tyre-result-ready');
    byId('tyre-pressure').textContent='SILCA-model estimate · Front '+display(f)+' · Rear '+display(r)+'.';
  }
  window.DashTyres={crr,pressure};
  document.addEventListener('DOMContentLoaded',()=>{
    byId('tyre-setup').addEventListener('change',()=>{
      update();
      document.dispatchEvent(new Event('dash-tyres-change'));
    });
    byId('weather-mass').addEventListener('change',update);
    update();
  });
})();
