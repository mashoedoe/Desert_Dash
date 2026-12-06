(() => {
  'use strict';
  let stages, selected=0;
  const byId=id=>document.getElementById(id);
  function row(values, headings=false) {
    const tr=document.createElement('tr');
    values.forEach((value,index)=>{
      const cell=document.createElement(headings||index===0?'th':'td');
      if(cell.tagName==='TH') cell.scope=headings?'col':'row';
      cell.textContent=value;
      tr.append(cell);
    });
    return tr;
  }

  function show(stage) {
    selected=stage;
    if(!stages) return;
    const table=document.createElement('table');
    table.createTHead().append(row(['Stage','Ascent','Descent','+4% to +8%','Above +8%'],true));
    const body=table.createTBody();
    stages.forEach((stats,index)=>{
      if(stage&&stage!==index+1)return;
      body.append(row([String(index+1),
        stats.ascent.toLocaleString('en-GB')+' m',
        stats.descent.toLocaleString('en-GB')+' m',
        stats.moderate.toFixed(1)+'%',stats.steep.toFixed(1)+'%']));
    });
    byId('terrain-status').textContent=stage?'Stage '+stage+' · GPX':'Five stages · GPX';
    const scroll=document.createElement('div');
    scroll.className='terrain-scroll';
    scroll.append(table);
    byId('terrain-content').replaceChildren(scroll);
  }

  window.DashTerrain={show};
  fetch('terrain-2024.json').then(response=>{
    if(!response.ok)throw new Error('GPX statistics unavailable');
    return response.json();
  }).then(result=>{stages=result;show(selected);}).catch(()=>{
    byId('terrain-status').textContent='GPX stage statistics could not load.';
  });
})();
