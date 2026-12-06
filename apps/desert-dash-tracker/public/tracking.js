(function(root){
  'use strict';
  function validateSession(value){
    if(typeof value!=='string'||value.length>4096)throw new Error('Paste a complete official Garmin LiveTrack session URL.');
    let url;try{url=new URL(value.trim());}catch{throw new Error('Enter a valid HTTPS Garmin LiveTrack URL.');}
    if(url.protocol!=='https:'||url.username||url.password||url.port||!['livetrack.garmin.com','livetrack.garmin.cn'].includes(url.hostname)||!url.pathname.startsWith('/session/')||url.pathname.length<=9){
      throw new Error('Use the official https://livetrack.garmin.com/session/… sharing link from Garmin.');
    }
    url.hash='';return url.href;
  }
  function sessionFromHash(hash){const value=new URLSearchParams(hash.replace(/^#/, '')).get('garmin');return value?validateSession(value):null;}
  function spectatorLink(base,session){const url=new URL(base);const stage=url.searchParams.get('stage');url.search='';if(/^[1-5]$/.test(stage||''))url.searchParams.set('stage',stage);url.hash=new URLSearchParams({garmin:validateSession(session)}).toString();return url.href;}
  root.RaceTracking={validateSession,sessionFromHash,spectatorLink};
  if(typeof module!=='undefined')module.exports=root.RaceTracking;
})(typeof window!=='undefined'?window:globalThis);
