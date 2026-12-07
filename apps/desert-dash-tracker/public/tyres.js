(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const value = key => Number(byId('tyre-'+key).value);
  const distribution = {50:[1,1],48:[.985,1.01],47:[.975,1.02],46.5:[.97,1.03]};
  // Site crosswalk agreed 7 December 2026. SILCA's surface coordinate sets
  // interpolation position; these estimates are not additional field tests.
  const surfaces = {
    261:{column:'pavement'}, 246.5:{column:'drum'},
    235.5:{between:[246.5,212.5]}, 225:{between:[246.5,212.5]},
    212.5:{column:'cat1'}, 199:{between:[212.5,187]},
    187:{column:'cat2'}, 170:{column:'cat3'},
  };
  // SILCA power-calculator reference Crr ratios, anchored to each tyre's
  // pavement Crr. A linear pavement/drum extension can become negative.
  const trackRatios={354:0.0025/0.00375,294:0.0035/0.00375};
  const positive=n=>Number.isFinite(n)&&n>0;
  const pavementRatios=Object.fromEntries(['drum','cat1','cat2','cat3'].map(column=>{
    const ratios=Object.values(window.DashTyreData?.tyres||{})
      .filter(tyre=>positive(tyre.pavement)&&positive(tyre[column]))
      .map(tyre=>tyre.pavement/tyre[column]).sort((a,b)=>a-b);
    const middle=Math.floor(ratios.length/2);
    return [column,ratios.length ? (ratios[middle]+ratios[Math.floor((ratios.length-1)/2)])/2 : null];
  }));
  function pavementForTrack(tyre) {
    if(positive(tyre.pavement))return {value:tyre.pavement,estimated:false};
    // Prefer the closest available source surface. This inferred baseline is
    // used only for track estimates; missing measured pavement stays missing.
    for(const column of ['drum','cat1','cat2','cat3']){
      if(positive(tyre[column])&&positive(pavementRatios[column]))
        return {value:tyre[column]*pavementRatios[column],estimated:true};
    }
    return null;
  }
  function surfaceCoefficient(tyre,surface) {
    if(!tyre)return null;
    if(trackRatios[surface]){
      const pavement=pavementForTrack(tyre);
      return pavement ? {value:pavement.value*trackRatios[surface],estimated:true,
        extrapolated:true,pavementEstimated:pavement.estimated} : null;
    }
    const mapping=surfaces[surface];
    if(!mapping)return null;
    if(mapping.column){
      const crr=tyre[mapping.column];
      return Number.isFinite(crr)&&crr>0 ? {value:crr,estimated:false} : null;
    }
    const [start,end]=mapping.between;
    const a=surfaceCoefficient(tyre,start),b=surfaceCoefficient(tyre,end);
    if(!a||!b)return null;
    return {value:a.value+(start-surface)/(start-end)*(b.value-a.value),estimated:true};
  }
  function coefficient(wheel) {
    const field=byId('tyre-'+wheel);
    if(field.value==='custom'){
      const custom=byId('tyre-'+wheel+'-custom');
      const crr=Number(custom.value);
      return custom.validity.valid&&positive(crr) ? {value:crr,estimated:false} : null;
    }
    return surfaceCoefficient(window.DashTyreData?.tyres[field.value],value('surface'));
  }
  function crr() {
    const front=coefficient('front'),rear=coefficient('rear');
    if(front===null||rear===null)return null;
    const frontLoad=value('balance')/100;
    return front.value*frontLoad+rear.value*(1-frontLoad);
  }

  function pressure(width,kg,surface,diameter,speed,casing,balance) {
    // SILCA's input range is 20-65 mm. The polynomial is not a valid
    // extension to fat-bike widths and can produce negative pressure there.
    if(!Number.isFinite(width)||width<20||width>65)return null;
    const stiffness=(kg-50)/2+surface;
    const radius=width+diameter/2;
    const displacement=.5*9.81/(stiffness*(20/width));
    const widthCurve=((-0.00006*width+.0079)*width-.4102)*width+12.725;
    const center=226.44*widthCurve/(displacement*(2*radius-displacement));
    const speedScale=.97+.06*(speed-10)/23;
    const casingScale=casing || (width<=32?1.05:width<=40?1.06:width<=48?1.07:1.08);
    const psi=center*speedScale*casingScale*balance;
    return Number.isFinite(psi)&&psi>0 ? psi : null;
  }

  function update() {
    for(const wheel of ['front','rear']){
      const selection=byId('tyre-'+wheel).value;
      const field=byId('tyre-'+wheel+'-custom');
      field.disabled=false;
      field.readOnly=selection!=='custom';
      if(selection!=='custom'){
        const crr=coefficient(wheel);
        field.value=crr ? crr.value.toFixed(5) : '';
        field.placeholder=selection ? 'No Crr data for this surface' : 'Select a tyre';
      }
      else {
        if(field.dataset.crrSource!=='custom')field.value='';
        field.placeholder='Enter measured Crr';
      }
      field.dataset.crrSource=selection;
    }
    const result=crr();
    const surface=byId('tyre-surface').selectedOptions[0].textContent;
    const selected=['front','rear'].every(wheel=>byId('tyre-'+wheel).value);
    const estimated=['front','rear'].some(wheel=>coefficient(wheel)?.estimated);
    const extrapolated=['front','rear'].some(wheel=>coefficient(wheel)?.extrapolated);
    const pavementEstimated=['front','rear'].some(wheel=>coefficient(wheel)?.pavementEstimated);
    byId('tyre-crr').classList.toggle('tyre-result-ready',result!==null);
    byId('tyre-crr').textContent=result===null ?
      (selected ? surface+' Crr is unavailable for this setup. Choose "Enter a measured Crr" for any wheel without data and enter its value.' :
      'Select both tyres and enter any measured Crr values to calculate setup Crr.')+' The planner uses an example Crr of 0.0090 meanwhile.' :
      surface+' setup Crr: '+result.toFixed(5)+' (weighted by front/rear load'+
      (extrapolated?'; extrapolated estimate':estimated?'; interpolated estimate':'')+
      (pavementEstimated?'; pavement baseline also estimated':'')+').';
    byId('tyre-pressure').classList.remove('tyre-result-ready');
    const kg=value('mass') ? value('mass')*value('unit') : Number(byId('weather-mass').value || byId('weather-mass').defaultValue);
    const front=value('width-front'),rear=value('width-rear');
    if(front<20||front>65||rear<20||rear>65||!Number.isFinite(kg)||kg<35||kg>180||['mass','width-front','width-rear'].some(key=>!byId('tyre-'+key).validity.valid)){
      byId('tyre-pressure').textContent='Enter measured widths of 20-65 mm and a valid system weight to estimate pressure.';
      return;
    }
    const inputs=[kg,value('surface'),value('diameter'),value('speed'),value('casing')];
    const [frontBalance,rearBalance]=distribution[value('balance')];
    const f=pressure(front,...inputs,frontBalance),r=pressure(rear,...inputs,rearBalance);
    if(f===null||r===null){
      byId('tyre-pressure').textContent='A pressure estimate is unavailable for these inputs.';
      return;
    }
    const display=p=>(Math.round(p*2)/2).toFixed(1)+' psi ('+(p*.0689476).toFixed(1)+' bar)';
    byId('tyre-pressure').classList.add('tyre-result-ready');
    byId('tyre-pressure').textContent='SILCA-model estimate · Front '+display(f)+' · Rear '+display(r)+'.';
  }
  window.DashTyres={crr,pressure,surfaceCoefficient};
  document.addEventListener('DOMContentLoaded',()=>{
    byId('tyre-setup').addEventListener('change',()=>{
      update();
      document.dispatchEvent(new Event('dash-tyres-change'));
    });
    byId('weather-mass').addEventListener('change',update);
    update();
  });
})();
