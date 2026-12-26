'use strict';
window.WhDashboard=(()=>{
  const key='reasy-sidebar-collapsed';
  let collapsed=false;
  try{collapsed=localStorage.getItem(key)==='1';}catch{}
  const apply=()=>document.documentElement.classList.toggle('reasy-sidebar-collapsed',collapsed);
  apply();
  const toggleButton=()=>`<button type="button" class="sidebar-toggle" data-sidebar-toggle aria-expanded="${!collapsed}" aria-label="${collapsed?'Expand':'Collapse'} sidebar" title="${collapsed?'Expand':'Collapse'} sidebar"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16M15 9l-3 3 3 3" class="sidebar-chevron"/></svg><span>Collapse sidebar</span></button>`;
  document.addEventListener('click',event=>{
    const button=event.target.closest('[data-sidebar-toggle]');
    if(!button)return;
    collapsed=!collapsed;apply();
    try{localStorage.setItem(key,collapsed?'1':'0');}catch{}
    const label=collapsed?'Expand sidebar':'Collapse sidebar';
    button.setAttribute('aria-expanded',String(!collapsed));
    button.setAttribute('aria-label',label);button.title=label;
  });
  return {toggleButton};
})();
