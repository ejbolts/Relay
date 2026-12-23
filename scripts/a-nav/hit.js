window.__hits=async(rootSel)=>{
 const SEL='button,a[href],input:not([type=hidden]),select,textarea,[role=button],summary,[role=menuitem],[role=tab],[role=switch],[role=slider]';
 const root=rootSel?document.querySelector(rootSel):document;
 const all=[...root.querySelectorAll(SEL)].filter(e=>{const r=e.getBoundingClientRect();return e.checkVisibility({opacityProperty:true,visibilityProperty:true})&&!e.closest('[inert]')&&r.width>0&&r.height>0});
 const nm=e=>(e.getAttribute('aria-label')||(e.labels&&e.labels[0]?.textContent)||e.textContent||e.placeholder||'').trim().replace(/\s+/g,' ').slice(0,48);
 const cls=e=>(e.className?.baseVal??e.className??'').toString().split(' ')[0];
 const seen=new Map(),out=[];
 for(const e of all){
  let r=e.getBoundingClientRect();
  const key=cls(e)+'|'+e.tagName+'|'+(cls(e)?'':nm(e).replace(/\d+/g,'#'))+'|'+Math.round(r.width/6)+'x'+Math.round(r.height/3);
  const c=seen.get(key)||0;if(c){seen.set(key,c+1);continue;}
  e.scrollIntoView({block:'center',inline:'center',behavior:'instant'});
  await new Promise(f=>requestAnimationFrame(f));
  r=e.getBoundingClientRect();
  const cx=r.x+r.width/2,cy=r.y+r.height/2;
  const own=(x,y)=>{if(x<0||y<0||x>=innerWidth||y>=innerHeight)return false;const t=document.elementFromPoint(x,y);if(!t)return false;if(t===e||e.contains(t))return true;const l=t.closest('label');return !!(l&&(l.control===e||l.contains(e)))&&!t.closest('button');};
  if(!own(cx,cy)){seen.set(key,0);continue;}
  let a=0,b=0,u=0,d=0;while(own(cx-a-1,cy)&&a<400)a++;while(own(cx+b+1,cy)&&b<400)b++;while(own(cx,cy-u-1)&&u<400)u++;while(own(cx,cy+d+1)&&d<400)d++;
  const box={l:cx-a,r:cx+b,t:cy-u,b:cy+d};
  let gap=999,near='';for(const o of all){if(o===e||e.contains(o)||o.contains(e))continue;const q=o.getBoundingClientRect();const dx=Math.max(q.left-box.r,box.l-q.right,0),dy=Math.max(q.top-box.b,box.t-q.bottom,0);const g=Math.hypot(dx,dy);if(g<gap){gap=g;near=nm(o);}}
  seen.set(key,1);
  out.push({key,name:nm(e),cls:cls(e),vis:`${Math.round(r.width)}x${Math.round(r.height)}`,hw:Math.round(a+b+1),hh:Math.round(u+d+1),gap:Math.round(gap),near});
 }
 for(const o of out)o.n=seen.get(o.key);
 return out;
};
