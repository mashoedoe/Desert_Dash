(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const W = window.RaceWind;
  const start = new Date('2026-12-11T15:30:00+02:00');
  const weather = {};
  let view, overlay, selection, csvUrl, generation = 0;

  function sample(points, km) {
    let lo = 0, hi = points.length-1;
    while (hi-lo > 1) {
      const mid = (lo+hi)>>1;
      if (points[mid][3] < km) lo = mid;
      else hi = mid;
    }
    const a=points[lo], b=points[hi];
    const ratio = (km-a[3])/(b[3]-a[3] || 1);
    return a.slice(0,3).map((x,i)=>x+(b[i]-x)*ratio);
  }

  async function request(points, year) {
    const history = year !== 2026;
    const base = history ? 'https://archive-api.open-meteo.com/v1/archive' : 'https://api.open-meteo.com/v1/forecast';
    const params = new URLSearchParams({
      latitude:points.map(p=>p[0].toFixed(3)).join(','),
      longitude:points.map(p=>p[1].toFixed(3)).join(','),
      start_date:year+'-12-11',end_date:year+'-12-13',
      timezone:'Africa/Windhoek',
      hourly:'wind_speed_10m,wind_direction_10m,temperature_2m,relative_humidity_2m,shortwave_radiation',
    });
    const response = await fetch(base+'?'+params,{cache:'no-store',signal:AbortSignal.timeout(20000)});
    if (!response.ok) throw new Error('Weather provider unavailable');
    const result = await response.json();
    if (!Array.isArray(result)||result.length!==points.length) throw new Error('Incomplete weather grid');
    return result.map(location=>location.hourly);
  }

  function conditions(series, seconds) {
    const i = 15 + Math.floor((seconds+1800)/3600);
    const values = series.map(hourly=>{
      const speed=hourly?.wind_speed_10m?.[i], direction=hourly?.wind_direction_10m?.[i], air=hourly?.temperature_2m?.[i];
      const humidity=hourly?.relative_humidity_2m?.[i], sun=hourly?.shortwave_radiation?.[i];
      if (![speed,direction,air,humidity,sun].every(Number.isFinite)) {
        const error=new Error('Missing hourly forecast');error.code='WEATHER_COVERAGE';throw error;
      }
      const angle=direction*Math.PI/180;
      return [speed*Math.sin(angle),speed*Math.cos(angle),air,humidity,sun];
    });
    const mean = values[0].map((_,i)=>values.reduce((n,v)=>n+v[i],0)/values.length);
    return mean;
  }

  function thermalStorage(power, air, humidity, sun, airflow, bodyMass, height) {
    const area=.007184*bodyMass**.425*(height*100)**.725;
    const skin=Math.max(28,Math.min(37,28+.5*(air-20)));
    const convection=8.3*Math.max(.5,airflow)**.6;
    const vapour=t=>.6108*Math.exp(17.27*t/(t+237.3));
    const evaporation=Math.min(729,.85*16.5*convection*(vapour(skin)-humidity/100*vapour(air))*area);
    return power*(1/.23-1)-(convection+4.7)*(skin-air)*area+.175*sun*area-Math.max(0,evaporation);
  }

  function predict(data, grids, cp, fraction, mass, crr, bodyMass, height, initialSeconds=0) {
    let seconds=initialSeconds, coreExcess=0, previousStage=0;
    return data.map(segment=>{
      if(segment.stage!==previousStage){coreExcess=0;previousStage=segment.stage;}
      const [east,north,air,humidity,sun] = conditions(grids.map(grid=>grid[segment.grid]),seconds);
      const head = (east*Math.sin(segment.bearing)+north*Math.cos(segment.bearing))*.72/3.6;
      const altitude=Math.max(0,segment.alt-300)/1000;
      const oxygenFactor=Math.max(.5,1-.063*altitude);
      const heatFactor=Math.max(.60,1-.087*coreExcess);
      const capacity=cp*Math.max(.5,1-.043*altitude)*heatFactor;
      let watts=capacity*fraction;
      if(segment.stage===1 && segment.km>=15 && segment.km<25) watts=Math.min(watts,175);
      const rho = 1.225*Math.exp(-segment.alt/8500)*288.15/(273.15+air);
      const aero = v=>.5*rho*.32*(v+head)*Math.abs(v+head)*v/.975;
      const force=mass*9.81*(crr+segment.grade)/.975;
      let lo=1.2,hi=14;
      for(let i=0;i<18;i++){
        const mid=(lo+hi)/2;
        if(force*mid+aero(mid)>watts) hi=mid;
        else lo=mid;
      }
      const v=(lo+hi)/2, eta=seconds;
      const duration=(segment.end-segment.km)*1000/v;
      seconds+=duration;
      const mechanicalPower=Math.min(watts,Math.max(0,force*v+aero(v)));
      const airflow=Math.hypot(v+head,(east*Math.cos(segment.bearing)-north*Math.sin(segment.bearing))*.72/3.6);
      coreExcess=Math.max(0,coreExcess+thermalStorage(mechanicalPower,air,humidity,sun,airflow,bodyMass,height)*duration/(bodyMass*3470));
      // Screening approximation: express demand against oxygen- and heat-adjusted capacity before splitting energy.
      const relative=mechanicalPower/(cp*oxygenFactor*heatFactor);
      const carbShare=Math.min(1,Math.max(.20,.20+.72*relative**1.6));
      const carbGrams=mechanicalPower/.23*duration*carbShare/16700;
      return {...segment, capacity, oxygenFactor, coreExcess, carbGrams, mechanicalPower, humidity, sun, airflow, windMs:Math.hypot(east,north)/3.6, watts:W.windEffect(v,head,rho,.32), head:head*3.6, air, speed:v*3.6, eta, finish:seconds};
    });
  }

  function clock(seconds) {
    const date=new Date(+start+seconds*1000);
    return new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Windhoek',weekday:'short',hour:'2-digit',minute:'2-digit'}).format(date)+' CAT';
  }

  function details(row) {
    return 'Km '+(row.km-view.offset).toFixed(1)+' · '+clock(row.eta)+' · '+row.speed.toFixed(1)+' km/h · '+
      (row.head<0?'tailwind ':'headwind ')+Math.abs(row.head).toFixed(1)+' km/h · '+Math.round(row.watts)+' W vs calm · '+row.air.toFixed(0)+' °C · '+Math.round(row.capacity)+' W adjusted CP · '+(row.carbGrams*3600/(row.finish-row.eta)).toFixed(0)+' g/h estimated carbohydrate use';
  }

  function inspect(row) {
    if (!row) return;
    const coordinates=row.path[Math.floor(row.path.length/2)].slice(0,2);
    view.map.setView(coordinates,12);
    L.popup().setLatLng(coordinates).setContent(details(row)).openOn(view.map);
    byId('wind-inspection').textContent=details(row);
    byId('map').scrollIntoView({block:'center'});
  }

  function clear() {
    generation++;
    if(overlay && view) view.group.removeLayer(overlay);
    if(view) view.base.setStyle({opacity:1});
    view=null;overlay=null;selection=null;
    byId('wind-csv').hidden=true;
    byId('personal-scenario-export').disabled=true;
    byId('dash-draft').hidden=true;
    byId('weather-plans').replaceChildren();
    window.DashFuel.clear('Loading the selected route scenario.');
    byId('wind-inspection').textContent='';
    byId('weather-status').textContent='Weather and pacing use the stage reference route.';
  }

  async function render() {
    if(!view) return;
    const token=++generation;
    const current=view;
    const key=byId('weather-source').value;
    const history=key==='history';
    const points=current.route.points;
    const end=points.at(-1)[3];
    const grid=Array.from({length:9},(_,i)=>sample(points,i*end/8));
    byId('weather-status').textContent='Fetching '+(history?'December weather history…':'race forecast…');
    try {
      if(!weather[key]){
        weather[key]=Promise.all((history?[2022,2023,2024,2025]:[2026]).map(year=>request(grid,year)));
        weather[key].catch(()=>{delete weather[key];});
      }
      const grids=await weather[key];
      if(token!==generation) return;
      const boundaries=current.route.cuts.map(i=>points[i][3]);
      const segments=boundaries.slice(0,-1).flatMap((from,i)=>{
        const stop=boundaries[i+1];
        return Array.from({length:Math.ceil(stop-from)},(_,n)=>{
          const km=from+n,endKm=Math.min(km+1,stop),a=sample(points,km),b=sample(points,endKm);
          return {km,end:endKm,stage:i+1,alt:(a[2]+b[2])/2,grade:(b[2]-a[2])/((endKm-km)*1000),
            bearing:Math.atan2((b[1]-a[1])*Math.cos(a[0]*Math.PI/180),b[0]-a[0]),
            grid:Math.round((km+endKm)*4/end),path:[a,sample(points,(2*km+endKm)/3),sample(points,(km+2*endKm)/3),b]};
        });
      });
      const ftp=Number(byId('weather-ftp').value || byId('weather-ftp').defaultValue), mass=Number(byId('weather-mass').value || byId('weather-mass').defaultValue);
      if(!byId('weather-ftp').validity.valid||!byId('weather-mass').validity.valid) throw new Error('Check power and mass inputs');
      const bodyMass=Number(byId('weather-body').value || byId('weather-body').defaultValue);
      const height=Number(byId('weather-height').value || byId('weather-height').defaultValue);
      if (!byId('weather-body').validity.valid || !byId('weather-height').validity.valid || bodyMass>mass) throw new Error('Check rider and system mass');
      const scenarioSegments=segments.filter(row=>!current.stage||row.stage<=current.stage);
      const plans=window.DashFuel.render(current.stage,bodyMass,fraction=>predict(scenarioSegments,grids,ftp,fraction,mass,window.DashTyres?.crr() ?? .009,bodyMass,height));
      if(!plans){
        byId('weather-plans').replaceChildren();selection=null;
        if(overlay)current.group.removeLayer(overlay);
        overlay=null;current.base.setStyle({opacity:1});
        byId('dash-draft').hidden=true;
        byId('personal-scenario-export').disabled=true;
        byId('wind-csv').hidden=true;
        byId('weather-status').textContent='Check the pacing and physiology inputs below.';
        return;
      }
      byId('weather-plans').replaceChildren(...plans.map((plan,i)=>{
        const {name,power,seconds,finish,carbs,usedPercent,fraction,warning}=plan;
        const button=document.createElement('button');
        button.className='draft-card'+(warning?' fuel-warning':'');
        button.type='button';
        button.setAttribute('aria-pressed',String(i===Number(byId('wind-pace').value)));
        button.textContent=name+' · '+(fraction*100).toFixed(1)+'% adjusted CP · '+Math.round(power)+' W · '+window.DashPace.duration(seconds)+' · '+clock(finish)+' · '+Math.round(carbs)+' g total carbohydrate use · '+usedPercent.toFixed(1)+'% muscle stores used'+(warning?' · LOW GLYCOGEN':'');
        button.title=plan.note;
        button.onclick=()=>{byId('wind-pace').value=String(i);render();};
        return button;
      }));
      selection=plans[Number(byId('wind-pace').value)].rows;
      current.offset=selection[0].km;
      byId('wind-km').max=(selection.at(-1).end-current.offset).toFixed(2);
      if(overlay) current.group.removeLayer(overlay);
      const enabled=byId('wind-enabled').checked;
      current.base.setStyle({opacity:enabled?.28:1});
      overlay=enabled?L.layerGroup().addTo(current.group):null;
      selection.forEach(row=>{
        if(overlay) L.polyline(row.path.map(p=>p.slice(0,2)),{color:W.colour(row.watts,130),weight:5})
          .bindPopup(details(row)).addTo(overlay);
      });
      byId('route-legend-label').textContent=enabled?'Wind effect · 2024 course':'2024 reference route';
      byId('dash-wind-gradient').style.background='linear-gradient(90deg,'+[-130,0,130].map(w=>W.colour(w,130)).join(',')+')';
      byId('weather-status').textContent=history?'Typical wind at the same hours, 11–13 December 2022–2025 (Open-Meteo reanalysis).':
        'Open-Meteo race forecast fetched '+new Date().toLocaleTimeString('en-GB',{timeZone:'Africa/Windhoek'})+' CAT. Forecasts can change.';
      const rank=[];
      for(let i=0;i+2<selection.length;i++){
        const window=selection.slice(i,i+3);
        if(window.some(row=>row.stage!==window[0].stage||Math.abs(row.grade)>.035||row.head<=0)) continue;
        const score=window.reduce((n,row)=>n+row.watts,0)/3;
        rank.push({i,score});
      }
      const cards=[],chosen=[];
      rank.sort((a,b)=>b.score-a.score);
      for(const {i,score} of rank){
        if(chosen.some(j=>Math.abs(i-j)<3))continue;
        chosen.push(i);
        const b=document.createElement('button');
        b.className='draft-card';
        b.textContent='Km '+(selection[i].km-current.offset).toFixed(1)+'–'+(selection[i+2].end-current.offset).toFixed(1)+' · +'+Math.round(score)+' W';
        b.onclick=()=>inspect(selection[i+1]);
        cards.push(b);
        if(cards.length===3)break;
      }
      byId('draft-sections').replaceChildren(...cards);
      byId('dash-draft').hidden=!cards.length;
      if(csvUrl) URL.revokeObjectURL(csvUrl);
      csvUrl=URL.createObjectURL(new Blob(['km,arrival_utc,speed_kmh,headwind_kmh,wind_cost_w,air_c,adjusted_cp_w,oxygen_factor,core_excess_c,estimated_carb_g\n'+selection.map(r=>[(r.km-current.offset).toFixed(2),new Date(+start+r.eta*1000).toISOString(),r.speed.toFixed(1),r.head.toFixed(1),Math.round(r.watts),r.air.toFixed(1),Math.round(r.capacity),r.oxygenFactor.toFixed(3),r.coreExcess.toFixed(2),r.carbGrams.toFixed(2)].join(',')).join('\n')],{type:'text/csv'}));
      byId('wind-csv').href=csvUrl;
      byId('wind-csv').hidden=false;
      byId('personal-scenario-export').disabled=!current.stage;
    } catch(error){
      if(token!==generation)return;
      if(overlay) current.group.removeLayer(overlay);
      overlay=null; selection=null;
      current.base.setStyle({opacity:1});
      byId('route-legend-label').textContent='2024 reference route';
      byId('wind-csv').hidden=true;
    byId('personal-scenario-export').disabled=true;
      byId('dash-draft').hidden=true;
      byId('weather-plans').replaceChildren();
      window.DashFuel.clear('Weather or rider inputs unavailable for the glycogen calculation.');
      byId('weather-status').textContent=history?'Historical weather unavailable. Try the race forecast or reload.':'Forecast unavailable for the race hours. Try December history.';
    }
  }

  function downloadScenario() {
    if(!view?.stage || !selection) return;
    const scenario={
      schema:'desert-dash-fuel-v1',
      stage:view.stage,
      segments:selection.map(row=>({
        duration_s:Math.max(1,Math.round(row.finish-row.eta)),
        power_w:row.mechanicalPower,
        altitude_m:row.alt,
        speed_ms:row.speed/3.6,
        air_c:row.air,
        humidity_pct:row.humidity,
        sun_wm2:row.sun,
        wind_ms:row.windMs,
        airflow_ms:row.airflow,
      })),
    };
    const url=URL.createObjectURL(new Blob([JSON.stringify(scenario,null,2)],{type:'application/json'}));
    const download=document.createElement('a');
    download.href=url;
    download.download='dash-stage-'+view.stage+'-scenario.json';
    download.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }

  document.addEventListener('DOMContentLoaded',()=>{
    byId('personal-scenario-export').addEventListener('click',downloadScenario);
    document.addEventListener('dash-tyres-change',render);
    const changePace=event=>{window.DashFuel.edit(event.target);render();};
    byId('team-fuel').addEventListener('change',changePace);
    byId('pace-controls').addEventListener('change',changePace);
    for(const id of ['weather-source','wind-pace','weather-ftp','weather-mass','weather-body','weather-height','wind-enabled']) byId(id).addEventListener('change',render);
    byId('wind-inspect-form').addEventListener('submit',event=>{
      event.preventDefault();
      if(selection) inspect(selection.find(row=>row.end>=view.offset+Number(byId('wind-km').value))||selection.at(-1));
    });
  });
  window.DashWeather={clear,setRoute(route,stage,map,group,base){clear();view={route,stage,map,group,base};render();}};
})();
