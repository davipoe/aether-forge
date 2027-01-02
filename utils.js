export const $ = id => document.getElementById(id);
export const clamp = (x,a=0,b=1) => Math.max(a,Math.min(b,x));
export const mix = (a,b,t) => a+(b-a)*t;
export const smooth = (a,b,v) => {const x=clamp((v-a)/(b-a));return x*x*(3-2*x)};
export const uid = () => globalThis.crypto?.randomUUID?.() || ('world-'+Date.now()+'-'+Math.random().toString(36).slice(2));
const icons = {
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  map:'<path d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3ZM9 3v15m6-12v15"/>',
  people:'<circle cx="9" cy="7" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20v-3a6 6 0 0 1 12 0v3m1-5a4 4 0 0 1 5 4v1"/>',
  moon:'<path d="M20 15a9 9 0 0 1-11-11A9 9 0 1 0 20 15Z"/>',
  asteroids:'<circle cx="6" cy="7" r="2"/><circle cx="17" cy="5" r="1.5"/><circle cx="16" cy="15" r="3"/><circle cx="5" cy="19" r="1.5"/>',
  brush:'<path d="m7 14 9-10a2 2 0 0 1 3 3L9 17m-2-3c-5-1-5 4-6 6 5 1 9-2 8-5"/>',
  undo:'<path d="M4 10h10a5 5 0 1 1 0 10M9 5l-5 5 5 5"/>',
  redo:'<path d="M20 10H10a5 5 0 1 0 0 10m5-15 5 5-5 5"/>',
  mountain:'<path d="m2 20 8-15 4 8 2-4 6 11ZM7 11l3 2 2-3"/>',
  forest:'<path d="m12 2-5 7h3l-4 6h4v6h4v-6h4l-4-6h3Z"/>',
  border:'<path d="M5 4v4m0 4v3m0 4v2M12 2v4m0 4v4m0 4v4M19 4v4m0 4v4m0 4v2"/>',
  pin:'<path d="M20 10c0 6-8 11-8 11S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  globe:'<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
  planet:'<circle cx="12" cy="12" r="6"/><ellipse cx="12" cy="12" rx="11" ry="3.5" transform="rotate(-25 12 12)"/>',
  system:'<circle cx="12" cy="12" r="2.5"/><ellipse cx="12" cy="12" rx="10" ry="6" transform="rotate(-25 12 12)"/><circle cx="20.5" cy="8" r="1.5" fill="currentColor"/>',
  panel:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16M8 9l3 3-3 3"/>',
  sparkles:'<path d="m12 2 2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5L12 2ZM5 3v4M3 5h4"/>',
  sliders:'<path d="M4 7h16M4 12h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="#141a2b"/><circle cx="15" cy="12" r="2" fill="#141a2b"/><circle cx="8" cy="17" r="2" fill="#141a2b"/>',
  book:'<path d="M12 6C8 3 4 4 3 5v14c4-2 7-1 9 1 2-2 5-3 9-1V5c-1-1-5-2-9 1ZM12 6v14"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  code:'<path d="m8 6-6 6 6 6m8-12 6 6-6 6m-3-15-2 18"/>',upload:'<path d="M12 16V4m-5 5 5-5 5 5M4 16v4h16v-4"/>',download:'<path d="M12 4v12m-5-5 5 5 5-5M4 17v3h16v-3"/>',
  edit:'<path d="m14 5 5 5M4 20l5-1L20 8a2 2 0 0 0-4-4L5 15l-1 5Z"/>',
  refresh:'<path d="M20 11a8 8 0 1 0-2 6m2-12v6h-6"/>',
  trash:'<path d="M4 6h16M9 6V3h6v3m3 0-1 15H7L6 6m4 5v6m4-6v6"/>',
  mouse:'<rect x="6" y="3" width="12" height="18" rx="6"/><path d="M12 6v5"/>',
  zoom:'<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5M7 10h6m-3-3v6"/>',
  pause:'<path d="M9 5v14m6-14v14" stroke-width="3"/>',
  play:'<path d="m8 5 11 7-11 7Z" fill="currentColor"/>',
  target:'<circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/><path d="M12 2v4m0 12v4M2 12h4m12 0h4"/>',
  expand:'<path d="M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4"/>',
  water:'<path d="M12 3c3 5 7 9 7 13a7 7 0 0 1-14 0c0-4 4-8 7-13Z"/>',
  temp:'<path d="M10 14V5a2 2 0 0 1 4 0v9a4 4 0 1 1-4 0ZM12 10v7"/>',
  cloud:'<path d="M6 19a4 4 0 1 1 .4-8A6 6 0 0 1 18 12a3.5 3.5 0 1 1 0 7Z"/>',
  check:'<path d="m5 12 4 4L19 6"/>',warning:'<path d="m12 3 10 18H2L12 3Zm0 6v5m0 3v1"/>'
};
export const icon = (name) => '<svg class="icon" aria-hidden="true" viewBox="0 0 24 24">'+(icons[name]||'')+'</svg>';
export function mountIcons(root=document){root.querySelectorAll('[data-icon]').forEach(el=>{el.innerHTML=icon(el.dataset.icon);el.style.display='inline-flex';});}
