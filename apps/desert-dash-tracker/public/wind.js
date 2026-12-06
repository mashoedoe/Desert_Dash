(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.RaceWind=api;})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 function windEffect(v,head,rho,cda=.30,eta=.975){
  if(![v,head,rho,cda,eta].every(Number.isFinite)||v<0||rho<=0||cda<0||eta<=0)throw new Error('Invalid aerodynamic inputs');
  const va=v+head;
  return .5*rho*cda*(va*Math.abs(va)-v*v)*v/eta;
 }
 function colour(watts,limit){
  if(!Number.isFinite(watts)||!Number.isFinite(limit)||limit<=0)return '#6b7280';
  const calm=[255,224,138],end=watts<0?[7,130,63]:[169,20,41];
  const intensity=Math.sqrt(Math.min(1,Math.abs(watts)/limit));
  return '#'+calm.map((v,i)=>Math.round(v+(end[i]-v)*intensity).toString(16).padStart(2,'0')).join('');
 }
 function segmentAt(segments,km){
  if(!segments?.length||!Number.isFinite(km))return -1;
  return Math.max(0,Math.min(segments.length-1,Math.floor(km*10)));
 }
 function direction(degrees){
  return ['N','NNE','NE','ENE','E','ESE','SE','SSE','S','SSW','SW','WSW','W','WNW','NW','NNW'][Math.round((((degrees%360)+360)%360)/22.5)%16];
 }
 function clock(start,seconds){
  return new Intl.DateTimeFormat('en-ZA',{timeZone:'Africa/Windhoek',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(+new Date(start)+seconds*1000));
 }
 return {windEffect,colour,segmentAt,direction,clock};
});
