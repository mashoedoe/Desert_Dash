'use strict';
const $=id=>document.getElementById(id);
const dialog=$('setup-dialog');
let routeMap, routeLine, courseLayers, waterMarkers=[], selectedStop=null;
let gpsBounds, referenceRoute, selectedStage = 0;
let localPreview = false;
let toastTimer;
let sharedSession=null,sharedCheckFailed=false;
function toast(message){$('toast').textContent=message;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,4500);}
function openSetup(){dialog.showModal();}
['setup-button','add-session','sources-button'].forEach(id=>$(id).addEventListener('click',openSetup));
$('close-setup').addEventListener('click',()=>dialog.close());
dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();}});
async function copyLink(value){try{await navigator.clipboard.writeText(value);toast('Spectator link copied.');return true;}catch{openSetup();$('share-result').hidden=false;$('spectator-url').value=value;$('spectator-url').focus();$('spectator-url').select();toast('Select and copy the link shown in setup.');return false;}}
function refreshSession(){
  $('form-message').textContent='';
  let session=null;
  try{session=RaceTracking.sessionFromHash(location.hash);}catch(error){$('form-message').textContent=error.message;toast('Invalid Garmin session link. Open setup to correct it.');}
  const separateLink=!!session;
  if(!session&&sharedSession?.status==='invitation_received')session=sharedSession.sessionUrl;
  $('remove-session').hidden=!separateLink;
  $('open-garmin').hidden=!session;$('add-session').hidden=!!session;
  if(session){
    $('garmin-url').value=session;
    $('open-garmin').href=session;
    $('tracking-status').textContent=separateLink?'Separate Garmin session link · status unverified':'Latest Garmin invitation · status unverified';
    const received=sharedSession?.receivedAt?new Intl.DateTimeFormat('en-ZA',{timeZone:'Africa/Windhoek',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(sharedSession.receivedAt))+' CAT':'';
    $('tracking-detail').textContent=separateLink?'This link overrides the shared session. Check position and update time on Garmin.':`Received ${received}. Check position and update time on Garmin.${sharedSession.checkingEnabled?'':' Email checking is off.'}${sharedCheckFailed?' Latest update check failed.':''}`;
    $('share-result').hidden=!separateLink;$('spectator-url').value=location.href;
  }else{
    $('open-garmin').removeAttribute('href');$('garmin-url').value='';
    $('tracking-status').textContent=sharedSession?.status==='expired'?'Latest Garmin invitation is over 24 hours old':'Waiting for a Garmin invitation';
    $('tracking-detail').textContent=sharedCheckFailed?'Session lookup unavailable. Try again shortly.':sharedSession?.automaticUpdatesConfigured?(sharedSession.checkingEnabled?'Email checking is on. New invitations will update this link.':'Automatic sharing is off. The owner can enable it from the private control page.'):'Automatic email connection is awaiting owner authorization. No rider feed is shown on this map.';
    $('share-result').hidden=true;
  }
}
$('session-form').addEventListener('submit',e=>{
  e.preventDefault();try{const session=RaceTracking.validateSession($('garmin-url').value);const link=RaceTracking.spectatorLink(location.href,session);history.replaceState(null,'',link);refreshSession();$('form-message').textContent='Link ready. Share the complete link below, then test on a second device.';}catch(error){$('form-message').textContent=error.message;}
});
$('remove-session').addEventListener('click',()=>{history.replaceState(null,'',location.pathname+location.search);refreshSession();$('form-message').textContent='Removed from this link. Copies still work; stop LiveTrack in Garmin to stop broadcasting.';});
$('copy-session').addEventListener('click',()=>copyLink($('spectator-url').value));
$('share-button').addEventListener('click',()=>copyLink(location.href));
window.addEventListener('hashchange',refreshSession);refreshSession();
async function pollSharedSession(){
 try{const response=await fetch('/api/session',{cache:'no-store',signal:AbortSignal.timeout(10000)});if(!response.ok)throw new Error('Session lookup failed');const data=await response.json();if(data.sessionUrl)data.sessionUrl=RaceTracking.validateSession(data.sessionUrl);sharedSession=data;sharedCheckFailed=false;}
 catch{sharedCheckFailed=true;}
 refreshSession();
}
pollSharedSession();setInterval(()=>{if(!document.hidden)pollSharedSession();},30000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)pollSharedSession();});

function selectWater(i){
  selectedStop=i;
  document.querySelectorAll('.stop').forEach((el,j)=>{el.classList.toggle('active',j===i);el.setAttribute('aria-pressed',String(j===i));});
  document.querySelectorAll('.profile-stop').forEach((el,j)=>{el.setAttribute('fill',j===i?'#142f29':'#d5f56c');el.setAttribute('stroke-width',j===i?'3':'1.5');});
  if(routeMap&&waterMarkers[i]){routeMap.setView(waterMarkers[i].getLatLng(),12,{animate:!matchMedia('(prefers-reduced-motion: reduce)').matches});waterMarkers[i].openPopup();}
}
function buildElevation(data){
  const points=data.points.filter((_,i)=>i%8===0||i===data.points.length-1);
  const min=Math.min(...data.points.map(p=>p[2])),max=Math.max(...data.points.map(p=>p[2]));
  $('elevation-range').textContent=`${Math.round(min)}–${Math.round(max)} m`;
  const x=d=>d/data.distanceKm*1000, y=e=>100-(e-min)/(max-min||1)*83;
  const line=points.map((p,i)=>`${i?'L':'M'}${x(p[3]).toFixed(2)},${y(p[2]).toFixed(2)}`).join(' ');
  const markerSvg=data.water.map(w=>`<g><line x1="${x(w.km)}" x2="${x(w.km)}" y1="5" y2="105" stroke="#c5d2b7" stroke-dasharray="3 4"/><circle class="profile-stop" cx="${x(w.km)}" cy="${y(w.elevation)}" r="6" fill="#d5f56c" stroke="#142f29" stroke-width="1.5"/><text x="${x(w.km)}" y="9" fill="#60746c" font-family="Arial" font-size="12" text-anchor="middle">WP${w.id}</text></g>`).join('');
  $('elevation').innerHTML=`<svg viewBox="0 0 1000 110" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a8bd85" stop-opacity=".5"/><stop offset="1" stop-color="#e9f0de" stop-opacity=".8"/></linearGradient></defs><path d="${line} L1000,110 L0,110 Z" fill="url(#fill)"/><path d="${line}" fill="none" stroke="#6d8b4d" stroke-width="1.6" vector-effect="non-scaling-stroke"/>${markerSvg}</svg>`;
}
function resetCourseView(){
  if(!routeLine)return;
  routeMap.closePopup();routeMap.fitBounds(routeLine.getBounds(),{padding:[38,38],animate:false});selectedStop=null;
  document.querySelectorAll('.stop').forEach(el=>{el.classList.remove('active');el.setAttribute('aria-pressed','false');});
  document.querySelectorAll('.profile-stop').forEach(el=>{el.setAttribute('fill','#d5f56c');el.setAttribute('stroke-width','1.5');});
}
const stages = [
  ['Grove Mall to Kuiseb', 'Rider 1 · Fri 15:30 start', 'Fri 23:00'],
  ['Kuiseb to Hollard halfway', 'Rider 2 · Checkpoint 2', 'Unconfirmed'],
  ['Hollard halfway to Bloed Kopje', 'Rider 3 · Checkpoint 3', 'Sat 09:00'],
  ['Bloed Kopje to Goanikontes', 'Rider 4 · Checkpoint 4', 'Sat 13:00'],
  ['Goanikontes to Platz am Meer', 'All four riders · Finish', 'Sat 15:30'],
];
const tabs = [...document.querySelectorAll('[data-course]')];
const venueBounds = [[-23.0, 14.35], [-22.28, 17.25]];
const fit = () => {
  if (!routeMap) return;
  routeMap.closePopup();
  routeMap.fitBounds(gpsBounds || venueBounds, {padding:[26,26], animate:false});
};

function showReferenceMaps(stage) {
  const maps = stage === 0
    ? [['overview', 'Route and support overview'], ['start', 'Start zone']]
    : [['stage-' + stage, 'Stage ' + stage + ' route and support map']];
  if (stage === 5) maps.push(['finish', 'Finish zone']);
  $('stage-map-title').textContent = stage
    ? 'Stage ' + stage + ' · ' + stages[stage - 1][0]
    : 'Full Dash overview';
  $('stage-map-images').replaceChildren(...maps.map(([file, label]) => {
    const link = document.createElement('a');
    link.href = 'map-2025-' + file + '.jpg';
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.setAttribute('aria-label', 'Open full-size 2025 map: ' + label);
    const image = document.createElement('img');
    image.src = link.href;
    image.alt = '2025 Nedbank Desert Dash · ' + label;
    image.loading = 'lazy';
    link.append(image);
    return link;
  }));
}

function drawReferenceRoute() {
  if (!routeMap || !referenceRoute || localPreview) return;
  const {points,cuts} = referenceRoute;
  const first = selectedStage ? cuts[selectedStage - 1] : cuts[0];
  const last = selectedStage ? cuts[selectedStage] : cuts.at(-1);
  const profile = points.slice(first,last+1).map(([lat,lon,ele,km]) => [lat,lon,ele,km-points[first][3]]);
  const distanceKm = profile.at(-1)[3];
  courseLayers.clearLayers();
  routeLine = L.polyline(profile.map(p => p.slice(0,2)), {color:'#426c30',weight:4}).addTo(courseLayers);
  gpsBounds = routeLine.getBounds();
  const names = ['Start','Kuiseb','Hollard halfway','Bloedkoppe','Goanikontes','Finish'];
  for (const [index,cut] of cuts.entries()) {
    if (cut < first || cut > last) continue;
    L.circleMarker(points[cut].slice(0,2), {radius:7,color:'#142f29',fillColor:'#d5f56c',fillOpacity:1})
      .bindPopup(names[index] + ' · 2024 GPX reference').addTo(courseLayers);
  }
  buildElevation({points:profile,distanceKm,water:[]});
  $('elevation-axis').textContent = distanceKm.toFixed(1) + ' km · 2024 reference GPX';
  $('route-legend-label').textContent = '2024 reference route';
  $('map-error').hidden = true;
  fit();
  window.DashWeather?.setRoute(referenceRoute,selectedStage,routeMap,courseLayers,routeLine);
}

function showStage(stage, updateUrl = true) {
  selectedStage = stage;
  localPreview = false;
  for (const tab of tabs) {
    const active = Number(tab.dataset.course) === stage;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
  }
  $('course-panel').setAttribute('aria-labelledby', 'tab-' + stage);
  $('course-title').textContent = stage ? 'Stage ' + stage : 'Full Dash course';
  showReferenceMaps(stage);
  window.DashTerrain?.show(stage);
  $('stops').replaceChildren();
  stages.forEach(([name, rider, time], i) => {
    if (stage && i !== stage - 1) return;
    const button = document.createElement('button');
    button.className = 'stop';
    button.type = 'button';
    button.innerHTML = '<span class="stop-num">' + (i+1) + '</span><span class="stop-name"><strong>' + name + '</strong><small>' + rider + '</small></span><span class="stop-time">' + time + '<small>Cut-off</small></span>';
    button.setAttribute('aria-expanded', 'false');
    const details = document.createElement('p');
    details.className = 'stop-note';
    details.textContent = 'Water is planned near mid-stage. Exact location and stage geometry await verification.';
    details.hidden = true;
    button.addEventListener('click', () => {
      details.hidden = !details.hidden;
      button.classList.toggle('active', !details.hidden);
      button.setAttribute('aria-expanded', String(!details.hidden));
    });
    $('stops').append(button, details);
  });
  drawReferenceRoute();
  if (updateUrl) {
    const url = new URL(location.href);
    if (stage) url.searchParams.set('stage', stage);
    else url.searchParams.delete('stage');
    history.replaceState(null, '', url);
    if (!$('share-result').hidden) $('spectator-url').value = location.href;
  }
}

async function previewGpx(file) {
  if (!file || !routeMap) return;
  try {
    if (file.size > 20000000) throw new Error('Choose a GPX file smaller than 20 MB.');
    const doc = new DOMParser().parseFromString(await file.text(), 'application/xml');
    if (doc.documentElement.localName !== 'gpx') throw new Error('Choose a valid GPX file.');
    const segments = [...doc.getElementsByTagNameNS('*','trkseg'), ...doc.getElementsByTagNameNS('*','rte')];
    let distanceKm = 0;
    const tracks = segments.map(segment => [...segment.children]
      .filter(node => ['trkpt','rtept'].includes(node.localName))
      .map(node => {
        const lat = Number(node.getAttribute('lat') ?? NaN);
        const lon = Number(node.getAttribute('lon') ?? NaN);
        if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) throw new Error('GPX contains invalid coordinates.');
        const ele = Number(node.getElementsByTagNameNS('*','ele')[0]?.textContent ?? NaN);
        return [lat, lon, ele];
      })).filter(track => track.length > 1);
    const points = tracks.flatMap(track => track.map((p, i) => {
      if (i) distanceKm += routeMap.distance(track[i-1].slice(0,2),p.slice(0,2)) / 1000;
      return [...p,distanceKm];
    }));
    if (!distanceKm) throw new Error('Choose a GPX with a track or route.');
    localPreview = true;
    window.DashWeather?.clear();
    courseLayers.clearLayers();
    routeLine = L.polyline(tracks.map(track => track.map(p => p.slice(0,2))), {color:'#426c30', weight:4}).addTo(courseLayers);
    gpsBounds = routeLine.getBounds();
    $('elevation').replaceChildren();
    $('elevation-range').textContent = '';
    if (tracks.length === 1 && points.every(p => Number.isFinite(p[2]))) {
      const step = Math.max(1, Math.ceil(points.length / 8000));
      const profile = points.filter((_,i) => i % step === 0 || i === points.length-1);
      buildElevation({points:profile, distanceKm, water:[]});
    } else $('elevation').textContent = 'A continuous elevation profile is unavailable for this file.';
    $('elevation-axis').textContent = distanceKm.toFixed(1) + ' km · Local GPX';
    $('route-legend-label').textContent = 'Local GPX preview';
    $('map-error').textContent = 'Local GPX preview. Stage boundaries and water stops are unverified.';
    $('map-error').hidden = false;
    fit();
  } catch (error) {
    $('map-error').textContent = error.message;
    $('map-error').hidden = false;
  }
}

const stage = Number(new URLSearchParams(location.search).get('stage'));
showStage(Number.isInteger(stage) && stage >= 1 && stage <= 5 ? stage : 0, false);
for (const [i, tab] of tabs.entries()) {
  tab.addEventListener('click', () => showStage(i));
  tab.addEventListener('keydown', event => {
    const next = {ArrowLeft:(i+5)%6, ArrowRight:(i+1)%6, Home:0, End:5}[event.key];
    if (next === undefined) return;
    event.preventDefault();
    tabs[next].focus();
    showStage(next);
  });
}
if (typeof L !== 'undefined') {
  routeMap = L.map('map', {scrollWheelZoom:false});
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom:19, referrerPolicy:'strict-origin-when-cross-origin', attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).addTo(routeMap);
  courseLayers = L.layerGroup().addTo(routeMap);
  for (const [lat, lon, label] of [[-22.56,17.08,'Windhoek area'],[-22.68,14.53,'Swakopmund area']]) {
    L.circleMarker([lat,lon], {radius:7,color:'#142f29',fillColor:'#d5f56c',fillOpacity:1}).bindPopup(label).addTo(routeMap);
  }
  fit();
  $('fit-route').addEventListener('click', fit);
  fetch('route-2024.json').then(response => {
    if (!response.ok) throw new Error('Reference route unavailable');
    return response.json();
  }).then(route => {
    referenceRoute = route;
    drawReferenceRoute();
  }).catch(() => {
    $('map-error').textContent = 'The 2024 GPX could not load. The illustrated stage map is available above.';
    $('map-error').hidden = false;
  });
  $('gpx').addEventListener('change', event => previewGpx(event.target.files[0]));
  new ResizeObserver(() => routeMap.invalidateSize()).observe($('map'));
} else {
  $('fit-route').disabled = true;
  $('gpx').disabled = true;
  $('map-error').hidden = false;
}
