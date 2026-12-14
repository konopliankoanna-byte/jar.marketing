/* JAR cookie consent: banner with Accept / Decline, plus "Cookie Settings" for per-category choices.
   Choice is saved in localStorage ("jar-consent"). Nothing non-essential should load until consent:
   listen for the "jar:consent" event or call JARConsent.get() before adding the Meta Pixel or Google tags. */
(function(){
  const KEY='jar-consent',V=1;
  const gpc=navigator.globalPrivacyControl===true;
  const read=()=>{try{const c=JSON.parse(localStorage.getItem(KEY));return c&&c.v===V?c:null}catch(e){return null}};
  const save=(analytics,ads)=>{
    if(gpc)ads=false; /* Global Privacy Control is an opt-out of targeted advertising */
    const c={v:V,analytics:!!analytics,ads:!!ads,at:new Date().toISOString()};
    try{localStorage.setItem(KEY,JSON.stringify(c))}catch(e){}
    dispatchEvent(new CustomEvent('jar:consent',{detail:c}));
    return c;
  };
  window.JARConsent={get:read,open:()=>open(true)};

  const css=`
.ck{position:fixed;left:var(--pad,16px);bottom:var(--pad,16px);z-index:200;width:min(440px,calc(100vw - 2*var(--pad,16px)));background:#282828;color:#F6F5F1;border:1px solid rgba(246,245,241,.16);border-radius:18px;padding:22px 22px 20px;font-family:"Host Grotesk",ui-sans-serif,system-ui,sans-serif;font-size:14.5px;line-height:1.5;box-shadow:0 24px 60px -20px rgba(0,0,0,.5);transform:translateY(calc(100% + 40px));opacity:0;transition:transform .7s cubic-bezier(.2,.7,.1,1),opacity .5s}
.ck.in{transform:none;opacity:1}
.ck *{box-sizing:border-box;margin:0}
.ck-top{display:flex;align-items:center;gap:12px;margin-bottom:12px}
.ck-top svg{width:30px;height:30px;flex:none;fill:none;stroke:#F6F5F1;stroke-width:1.2}
.ck-top svg .d{fill:#7F96FF;stroke:none;animation:ckDot 2.6s ease-in-out infinite}
@keyframes ckDot{50%{transform:translateY(-3px)}}
.ck-k{font-family:"Geist Mono",ui-monospace,monospace;font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:rgba(246,245,241,.55)}
.ck p{color:rgba(246,245,241,.82)}
.ck a{color:#7F96FF;background:linear-gradient(currentColor,currentColor) 0 100%/100% 1px no-repeat}
.ck-row{display:flex;gap:10px;margin-top:18px;align-items:center;flex-wrap:wrap}
.ck-b{font:inherit;font-size:14px;font-weight:500;height:42px;padding:0 20px;border-radius:999px;cursor:pointer;border:1px solid rgba(246,245,241,.35);background:none;color:#F6F5F1;transition:background .25s,color .25s,border-color .25s}
.ck-b:hover{border-color:#F6F5F1}
.ck-b.pr{background:#F6F5F1;color:#141414;border-color:#F6F5F1}
.ck-b.pr:hover{background:#7F96FF;border-color:#7F96FF}
.ck-x{margin-left:auto;font:inherit;font-size:13px;background:none;border:0;color:rgba(246,245,241,.6);cursor:pointer;padding:6px 0}
.ck-x:hover{color:#F6F5F1}
.ck-opts{display:grid;grid-template-rows:0fr;transition:grid-template-rows .5s cubic-bezier(.2,.7,.1,1)}
.ck.more .ck-opts{grid-template-rows:1fr}
.ck-opts>div{overflow:hidden}
.ck-o{display:flex;gap:14px;align-items:flex-start;padding:14px 0;border-top:1px solid rgba(246,245,241,.12)}
.ck-o:first-child{margin-top:16px}
.ck-o b{display:block;font-weight:500}
.ck-o small{display:block;color:rgba(246,245,241,.55);font-size:13px;line-height:1.45}
.ck-o .sw{margin-left:auto;flex:none;position:relative;width:40px;height:24px}
.ck-o .sw input{position:absolute;inset:0;opacity:0;margin:0;cursor:pointer;z-index:1}
.ck-o .sw span{position:absolute;inset:0;border-radius:999px;border:1px solid rgba(246,245,241,.35);transition:background .25s,border-color .25s}
.ck-o .sw span::after{content:"";position:absolute;top:3px;left:3px;width:16px;height:16px;border-radius:50%;background:#F6F5F1;transition:transform .3s cubic-bezier(.2,.7,.1,1)}
.ck-o .sw input:checked+span{background:#7F96FF;border-color:#7F96FF}
.ck-o .sw input:checked+span::after{transform:translateX(16px)}
.ck-o .sw input:disabled{cursor:not-allowed}
.ck-o .sw input:disabled+span{opacity:.5}
.ck-o .sw input:focus-visible+span{outline:2px solid #7F96FF;outline-offset:3px}
.ck-gpc{margin-top:6px;font-size:12.5px;color:#7F96FF}
.ck :focus-visible{outline:2px solid #7F96FF;outline-offset:3px}
@media (max-width:520px){.ck{padding:20px 18px 18px}.ck-row .ck-b{flex:1}.ck-x{width:100%;text-align:center;margin:2px 0 0}}
@media (prefers-reduced-motion:reduce){.ck{transition:opacity .3s}.ck-top svg .d{animation:none}}`;

  let el=null,hideT=0;
  function build(){
    const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
    const policy=location.pathname.endsWith('cookie-policy.html')?'#doc':'cookie-policy.html';
    el=document.createElement('section');
    el.className='ck';el.setAttribute('role','dialog');el.setAttribute('aria-labelledby','ck-t');el.setAttribute('aria-describedby','ck-d');
    el.innerHTML=`
<div class="ck-top"><svg viewBox="0 0 30 30" aria-hidden="true"><path d="M9 8h12M10 8v3c-2 1.5-3 3.5-3 6v6a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-6c0-2.5-1-4.5-3-6V8"/><path d="M8 5h14v3H8z"/><circle class="d" cx="15" cy="19" r="2"/></svg><span class="ck-k" id="ck-t">Cookies</span></div>
<p id="ck-d">We use essential cookies to run this site. With your OK, we'd also use analytics and advertising cookies, like the Meta Pixel, to see what works and measure our ads. <a href="${policy}">Cookie Policy</a></p>
<div class="ck-opts"><div>
  <label class="ck-o"><span><b>Strictly necessary</b><small>Keeps the site, forms and security working. Always on.</small></span><span class="sw"><input type="checkbox" checked disabled aria-label="Strictly necessary cookies, always on"><span></span></span></label>
  <label class="ck-o"><span><b>Analytics</b><small>Visits, page activity and form interactions, so we can improve the site.</small></span><span class="sw"><input type="checkbox" data-k="analytics" aria-label="Analytics cookies"><span></span></span></label>
  <label class="ck-o"><span><b>Advertising</b><small>Meta Pixel and similar tools to measure ads and build audiences.</small>${gpc?'<small class="ck-gpc">Your browser sends a Global Privacy Control signal, so advertising stays off.</small>':''}</span><span class="sw"><input type="checkbox" data-k="ads" aria-label="Advertising cookies"${gpc?' disabled':''}><span></span></span></label>
</div></div>
<div class="ck-row"><button class="ck-b" data-a="decline">Decline</button><button class="ck-b pr" data-a="accept">Accept all</button><button class="ck-x" data-a="more" aria-expanded="false">Customize</button></div>`;
    document.body.appendChild(el);
    const an=el.querySelector('[data-k="analytics"]'),ad=el.querySelector('[data-k="ads"]'),more=el.querySelector('[data-a="more"]');
    el.addEventListener('click',e=>{
      const a=e.target.closest('[data-a]');if(!a)return;
      if(a.dataset.a==='accept'){save(true,true);close()}
      else if(a.dataset.a==='decline'){save(false,false);close()}
      else if(a.dataset.a==='more'){
        if(el.classList.contains('more')){save(an.checked,ad.checked);close()}
        else setMore(true);
      }
    });
    el._sync=()=>{const c=read();an.checked=c?c.analytics:false;ad.checked=c&&!gpc?c.ads:false};
    el._more=more;
  }
  function setMore(on){el.classList.toggle('more',on);el._more.textContent=on?'Save choices':'Customize';el._more.setAttribute('aria-expanded',on)}
  function open(fromSettings){
    if(!el)build();
    el._sync();setMore(!!fromSettings);
    clearTimeout(hideT);el.hidden=false;requestAnimationFrame(()=>requestAnimationFrame(()=>el.classList.add('in')));
    if(fromSettings)setTimeout(()=>el.querySelector('[data-k="analytics"]').focus({preventScroll:true}),350);
  }
  function close(){el.classList.remove('in');clearTimeout(hideT);hideT=setTimeout(()=>{el.hidden=true},700)}

  document.addEventListener('click',e=>{const t=e.target.closest('[data-cookie-settings]');if(t){e.preventDefault();open(true)}});
  const start=()=>{if(!read())setTimeout(()=>open(false),900)};
  document.readyState==='loading'?document.addEventListener('DOMContentLoaded',start):start();
})();
