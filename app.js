/* ─────────────── THEME ─────────────── */
const root = document.documentElement;
let theme = localStorage.getItem('pf-theme') || 'dark';
applyTheme(theme);

function applyTheme(t) {
  theme = t;
  root.setAttribute('data-theme', t);
  document.getElementById('theme-btn').textContent = t === 'dark' ? '☀️' : '🌙';
  localStorage.setItem('pf-theme', t);
}
function toggleTheme() { applyTheme(theme === 'dark' ? 'light' : 'dark'); }

/* ─────────────── NAV ─────────────── */
function nav(id) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  document.getElementById('page-' + id).classList.add('active');
  document.querySelector(`[data-p="${id}"]`).classList.add('active');
}

/* ─────────────── TOAST ─────────────── */
let _tt;
function toast(msg, type='info') {
  clearTimeout(_tt);
  const el = document.getElementById('toast');
  document.getElementById('t-icon').textContent = type==='success'?'✓':type==='error'?'✕':'ℹ';
  document.getElementById('t-msg').textContent = msg;
  el.className = 'show ' + type; el.id = 'toast';
  _tt = setTimeout(()=> el.classList.remove('show'), 3400);
}

/* ─────────────── UTILS ─────────────── */
function fmtB(b) {
  if(!b) return '—';
  if(b<1024) return b+' B';
  if(b<1048576) return (b/1024).toFixed(1)+' KB';
  return (b/1048576).toFixed(2)+' MB';
}
function pct(a,b) { if(!a||b==null) return '—'; return Math.round((1-b/a)*100)+'%'; }
function outName(n,fmt) { const d=n.lastIndexOf('.'); return (d>0?n.slice(0,d):n)+'_compressed.'+fmt; }
function readURL(f) { return new Promise(r=>{ const fr=new FileReader(); fr.onload=e=>r(e.target.result); fr.readAsDataURL(f); }); }

/* ─────────────── COMPRESS ─────────────── */
const Q = [];

function syncCtrl() {
  document.getElementById('q-lbl').textContent  = document.getElementById('q-sl').value+'%';
  document.getElementById('w-lbl').textContent  = document.getElementById('w-sl').value+'px';
}

const dz = document.getElementById('drop-zone');
document.getElementById('file-input').addEventListener('change', e => addFiles(e.target.files));
dz.addEventListener('dragover',  e => { e.preventDefault(); dz.classList.add('over'); });
dz.addEventListener('dragleave', () => dz.classList.remove('over'));
dz.addEventListener('drop',      e => { e.preventDefault(); dz.classList.remove('over'); addFiles(e.dataTransfer.files); });

async function addFiles(flist) {
  const valid = [...flist].filter(f => f.type.startsWith('image/'));
  if(!valid.length) { toast('No valid image files','error'); return; }
  const keys = new Set(Q.map(q => q.file.name+q.file.size));
  const fresh = valid.filter(f => !keys.has(f.name+f.size));
  if(!fresh.length) { toast('Already in queue','info'); return; }
  for(const f of fresh) {
    const url = await readURL(f);
    const img = new Image();
    await new Promise(r=>{ img.onload=r; img.src=url; });
    Q.push({ file:f, status:'wait', origSize:f.size, compSize:null, url:null, blob:null, thumb:url, w:img.naturalWidth, h:img.naturalHeight });
    // Record upload in user history
    recordUpload({ name:f.name, size:f.size, w:img.naturalWidth, h:img.naturalHeight, type:f.type, thumb:url });
    updatePhotosSub();
  }
  renderQ();
  document.getElementById('compress-btn').disabled = false;
  document.getElementById('table-section').style.display = 'block';
  document.getElementById('summary-section').style.display = 'none';
  document.getElementById('zip-btn').style.display = 'none';
  toast(`Added ${fresh.length} file${fresh.length>1?'s':''}`, 'success');
}

function renderQ() {
  document.getElementById('queue-sub').textContent = Q.length+` file${Q.length!==1?'s':''} in queue`;
  const c = document.getElementById('file-rows');
  if(!Q.length) { c.innerHTML='<div style="padding:32px;text-align:center;color:var(--txt3);font-size:13px">Queue is empty</div>'; return; }
  c.innerHTML = Q.map((f,i) => `
    <div class="file-row ${f.status}" id="fr${i}">
      <div class="fi-cell">
        <img class="fi-thumb" src="${f.thumb}" alt=""/>
        <div>
          <div class="fi-name" title="${f.file.name}">${f.file.name}</div>
          <div class="fi-dims">${f.w}×${f.h}px</div>
          ${f.status==='processing'?`<div class="prog-wrap"><div class="prog-bar" id="pb${i}" style="width:65%"></div></div>`:''}
        </div>
      </div>
      <div class="tcell">${fmtB(f.origSize)}</div>
      <div class="tcell ${f.compSize!=null?(f.compSize<f.origSize?'g':'r'):''}">${fmtB(f.compSize)}</div>
      <div class="tcell ${f.compSize!=null?(f.compSize<f.origSize?'g':'r'):''}">${pct(f.origSize,f.compSize)}</div>
      <div style="text-align:right">
        ${f.status==='done'
          ?`<a class="dl-link" href="${f.url}" download="${outName(f.file.name,document.getElementById('fmt-sel').value)}">↓ Save</a>`
          :f.status==='error'  ?'<span class="status-tag tag-err">Error</span>'
          :f.status==='processing'?'<span class="status-tag tag-proc">Working…</span>'
          :'<span class="status-tag tag-wait">Waiting</span>'}
      </div>
    </div>`).join('');
}

async function compressOne(f, quality, maxW, mime) {
  return new Promise((res,rej)=>{
    const img = new Image();
    img.onerror = ()=>rej(new Error('decode fail'));
    img.onload  = ()=>{
      let w=img.naturalWidth, h=img.naturalHeight;
      if(w>maxW){ h=Math.round(h*maxW/w); w=maxW; }
      const c=document.createElement('canvas');
      c.width=w; c.height=h;
      const ctx=c.getContext('2d');
      if(mime!=='image/png'){ ctx.fillStyle='#fff'; ctx.fillRect(0,0,w,h); }
      ctx.drawImage(img,0,0,w,h);
      c.toBlob(blob=>blob?res(blob):rej(new Error('encode fail')),mime,quality);
    };
    img.src=f.thumb;
  });
}

async function runCompress() {
  const btn=document.getElementById('compress-btn');
  btn.disabled=true; btn.textContent='⏳ Compressing…';
  document.getElementById('summary-section').style.display='none';
  document.getElementById('zip-btn').style.display='none';

  const quality=parseInt(document.getElementById('q-sl').value)/100;
  const maxW=parseInt(document.getElementById('w-sl').value);
  const fmt=document.getElementById('fmt-sel').value;
  const mime={webp:'image/webp',jpeg:'image/jpeg',png:'image/png'}[fmt];

  for(let i=0;i<Q.length;i++){
    const f=Q[i]; f.status='processing'; f.compSize=null;
    if(f.url) URL.revokeObjectURL(f.url);
    renderQ();
    try {
      const blob=await compressOne(f,quality,maxW,mime);
      f.blob=blob; f.compSize=blob.size; f.url=URL.createObjectURL(blob); f.status='done';
    } catch { f.status='error'; }
    renderQ();
  }

  const done=Q.filter(f=>f.status==='done');
  if(done.length){
    const orig=done.reduce((s,f)=>s+f.origSize,0);
    const comp=done.reduce((s,f)=>s+f.compSize,0);
    document.getElementById('s-cnt').textContent   = done.length;
    document.getElementById('s-saved').textContent = fmtB(Math.max(0,orig-comp));
    document.getElementById('s-ratio').textContent = orig>0?Math.round((1-comp/orig)*100)+'%':'0%';
    document.getElementById('s-fmt').textContent   = fmt.toUpperCase();
    document.getElementById('summary-section').style.display='block';
    if(done.length>1) document.getElementById('zip-btn').style.display='inline-flex';
    // Save to user gallery
    done.forEach(f => savePhotoToGallery(f.thumb, f.file.name, 'compressed', fmtB(f.compSize)));
    updatePhotosSub();
    toast(`✓ ${done.length} image${done.length>1?'s':''} compressed!`,'success');
  } else { toast('Compression failed','error'); }

  btn.disabled=false;
  btn.innerHTML='<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg> Compress All';
}

async function downloadZip() {
  const done=Q.filter(f=>f.status==='done'&&f.blob);
  if(!done.length){ toast('Nothing to download','info'); return; }
  if(!window.JSZip){ toast('ZIP library not ready','error'); return; }
  toast('Preparing ZIP…','info');
  try {
    const zip=new JSZip();
    const fmt=document.getElementById('fmt-sel').value;
    done.forEach(f=>zip.file(outName(f.file.name,fmt),f.blob));
    const blob=await zip.generateAsync({type:'blob'});
    const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='pixelforge_compressed.zip';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(()=>URL.revokeObjectURL(a.href),5000);
    toast('ZIP downloaded!','success');
  } catch(e){ toast('ZIP error: '+e.message,'error'); }
}

function clearAll() {
  Q.forEach(f=>{ if(f.url) URL.revokeObjectURL(f.url); }); Q.length=0;
  renderQ();
  document.getElementById('table-section').style.display='none';
  document.getElementById('compress-btn').disabled=true;
  document.getElementById('zip-btn').style.display='none';
}

/* ─────────────── EDITOR ─────────────── */
const E={ img:null, src:null, rot:0, fh:false, fv:false, zoom:1 };
let _locked=true;

const PRESETS={
  none:     {br:100,co:100,sa:100,hu:0,bl:0,sh:0,op:100},
  grayscale:{br:100,co:110,sa:0,  hu:0,bl:0,sh:0,op:100},
  sepia:    {br:110,co:100,sa:50, hu:30,bl:0,sh:0,op:100},
  vivid:    {br:105,co:125,sa:185,hu:0,bl:0,sh:1,op:100},
  cool:     {br:100,co:105,sa:90, hu:-30,bl:0,sh:0,op:100},
  warm:     {br:108,co:105,sa:115,hu:20,bl:0,sh:0,op:100},
  fade:     {br:125,co:80, sa:65, hu:0,bl:0,sh:0,op:90},
  dramatic: {br:88, co:165,sa:110,hu:0,bl:0,sh:2,op:100},
  noir:     {br:78, co:160,sa:0,  hu:0,bl:.5,sh:1,op:100}
};

function edLoad(input) {
  const file=input.files[0]; if(!file) return;
  const fr=new FileReader();
  fr.onload=e=>{
    const img=new Image();
    img.onload=()=>{
      E.img=img; E.src=e.target.result; E.rot=0; E.fh=false; E.fv=false; E.zoom=1;
      document.getElementById('rw').value=img.naturalWidth;
      document.getElementById('rh').value=img.naturalHeight;
      document.getElementById('ci-fmt').textContent=file.type.split('/')[1].toUpperCase();
      document.getElementById('ci-sz').textContent=fmtB(file.size);
      document.getElementById('canvas-empty').style.display='none';
      document.getElementById('editor-canvas').style.display='block';
      document.getElementById('canvas-footer').style.display='flex';
      ['ed-save-btn','ed-save-btn2','ed-reset-btn'].forEach(id=>document.getElementById(id).disabled=false);
      document.getElementById('zoom-lbl').textContent='100%';
      resetSl(); edDraw();
      toast('Image loaded — start editing!','success');
      nav('editor');
    };
    img.src=e.target.result;
  };
  fr.readAsDataURL(file);
}

function getFilter(){
  const g=id=>parseFloat(document.getElementById('sl-'+id).value);
  return `brightness(${g('br')}%) contrast(${g('co')}%) saturate(${g('sa')}%) hue-rotate(${g('hu')}deg) blur(${g('bl')}px) opacity(${g('op')}%)`;
}

function updateLabels(){
  const g=id=>document.getElementById('sl-'+id).value;
  document.getElementById('lv-br').textContent=g('br');
  document.getElementById('lv-co').textContent=g('co');
  document.getElementById('lv-sa').textContent=g('sa');
  document.getElementById('lv-hu').textContent=g('hu')+'°';
  document.getElementById('lv-bl').textContent=g('bl')+'px';
  document.getElementById('lv-sh').textContent=g('sh');
  document.getElementById('lv-op').textContent=g('op')+'%';
}

function edDraw(){
  updateLabels(); if(!E.img) return;
  const cv=document.getElementById('editor-canvas'), img=E.img;
  const sw=E.rot===90||E.rot===270;
  cv.width=sw?img.naturalHeight:img.naturalWidth;
  cv.height=sw?img.naturalWidth:img.naturalHeight;
  const ctx=cv.getContext('2d');
  ctx.clearRect(0,0,cv.width,cv.height);
  ctx.save();
  ctx.translate(cv.width/2,cv.height/2);
  ctx.rotate(E.rot*Math.PI/180);
  if(E.fh) ctx.scale(-1,1);
  if(E.fv) ctx.scale(1,-1);
  ctx.filter=getFilter();
  ctx.drawImage(img,-img.naturalWidth/2,-img.naturalHeight/2);
  ctx.restore();
  const sh=parseFloat(document.getElementById('sl-sh').value);
  if(sh>0) applySharpen(ctx,cv.width,cv.height,sh);
  cv.style.transform=`scale(${E.zoom})`;
  cv.style.transformOrigin='center center';
  document.getElementById('ci-w').textContent=cv.width;
  document.getElementById('ci-h').textContent=cv.height;
}

function applySharpen(ctx,w,h,amt){
  const d=ctx.getImageData(0,0,w,h), px=d.data, cp=new Uint8ClampedArray(px);
  const f=amt/5, k=[-f,-f,-f,-f,1+8*f,-f,-f,-f,-f];
  for(let y=1;y<h-1;y++) for(let x=1;x<w-1;x++){
    const i=(y*w+x)*4;
    for(let c=0;c<3;c++){
      let v=0;
      for(let ky=-1;ky<=1;ky++) for(let kx=-1;kx<=1;kx++) v+=cp[((y+ky)*w+(x+kx))*4+c]*k[(ky+1)*3+(kx+1)];
      px[i+c]=Math.min(255,Math.max(0,v));
    }
  }
  ctx.putImageData(d,0,0);
}

function applyPreset(name,btn){
  const p=PRESETS[name]; if(!p) return;
  document.querySelectorAll('.preset-btn').forEach(b=>b.classList.remove('active'));
  btn.classList.add('active');
  Object.entries({br:p.br,co:p.co,sa:p.sa,hu:p.hu,bl:p.bl,sh:p.sh,op:p.op}).forEach(([k,v])=>{
    document.getElementById('sl-'+k).value=v;
  });
  edDraw();
}

function edRotate(d){ E.rot=((E.rot+d)%360+360)%360; edDraw(); }
function edFlip(d){ if(d==='h') E.fh=!E.fh; else E.fv=!E.fv; edDraw(); }

function zoom(f){
  E.zoom=f==='fit'?1:Math.min(5,Math.max(.1,E.zoom*f));
  document.getElementById('editor-canvas').style.transform=`scale(${E.zoom})`;
  document.getElementById('zoom-lbl').textContent=Math.round(E.zoom*100)+'%';
}

function toggleLock(){
  _locked=!_locked;
  const b=document.getElementById('lock-btn');
  b.textContent=_locked?'🔗':'🔓';
  b.classList.toggle('on',_locked);
}
function syncResize(changed){
  if(!E.img||!_locked) return;
  const ratio=E.img.naturalWidth/E.img.naturalHeight;
  if(changed==='w'){ const w=parseInt(document.getElementById('rw').value)||0; document.getElementById('rh').value=Math.round(w/ratio)||''; }
  else { const h=parseInt(document.getElementById('rh').value)||0; document.getElementById('rw').value=Math.round(h*ratio)||''; }
}
function doResize(){
  if(!E.img){ toast('Load an image first','info'); return; }
  const nw=parseInt(document.getElementById('rw').value), nh=parseInt(document.getElementById('rh').value);
  if(!nw||!nh){ toast('Enter valid dimensions','error'); return; }
  const c=document.createElement('canvas'); c.width=nw; c.height=nh;
  c.getContext('2d').drawImage(E.img,0,0,nw,nh);
  const i=new Image();
  i.onload=()=>{ E.img=i; edDraw(); toast(`Resized to ${nw}×${nh}`,'success'); };
  i.src=c.toDataURL();
}
function resetSl(){
  const p=PRESETS.none;
  Object.entries({br:p.br,co:p.co,sa:p.sa,hu:p.hu,bl:p.bl,sh:p.sh,op:p.op}).forEach(([k,v])=>{ document.getElementById('sl-'+k).value=v; });
  document.querySelectorAll('.preset-btn').forEach((b,i)=>b.classList.toggle('active',i===0));
  updateLabels();
}
function edReset(){
  if(!E.src) return;
  E.rot=0; E.fh=false; E.fv=false; E.zoom=1;
  const i=new Image(); i.onload=()=>{ E.img=i; resetSl(); edDraw(); }; i.src=E.src;
  document.getElementById('zoom-lbl').textContent='100%';
  toast('Editor reset','info');
}
function edSave(){
  if(!E.img){ toast('No image to save','info'); return; }
  edDraw();
  document.getElementById('editor-canvas').toBlob(blob=>{
    if(!blob){ toast('Export failed','error'); return; }
    const a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='pixelforge_edited.webp';
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(()=>URL.revokeObjectURL(a.href),5000);
    // Save to gallery
    const canvas=document.getElementById('editor-canvas');
    savePhotoToGallery(canvas.toDataURL('image/webp',0.92), 'edited_image.webp', 'edited', fmtB(blob.size));
    updatePhotosSub();
    toast('Image saved!','success');
  },'image/webp',0.92);
}

/* ─────────────── AUTH ─────────────── */
function openLogin() {
  switchForm('login');
  document.getElementById('login-modal').style.display = 'flex';
}
function closeLogin() {
  document.getElementById('login-modal').style.display = 'none';
  ['l-email','l-pass','s-name','s-email','s-pass'].forEach(id => document.getElementById(id).value = '');
  ['l-err','s-err'].forEach(id => { const el = document.getElementById(id); el.style.display='none'; el.textContent=''; });
}
function switchForm(type) {
  const isLogin = type === 'login';
  document.getElementById('form-login').style.display  = isLogin ? 'block' : 'none';
  document.getElementById('form-signup').style.display = isLogin ? 'none'  : 'block';
  document.getElementById('modal-title').textContent   = isLogin ? 'Welcome back'              : 'Create account';
  document.getElementById('modal-sub').textContent     = isLogin ? 'Sign in to your PixelForge account' : 'Join PixelForge today — it\'s free';
}

function getUsers() { try { return JSON.parse(localStorage.getItem('pf-users') || '{}'); } catch { return {}; } }
function saveUsers(u) { localStorage.setItem('pf-users', JSON.stringify(u)); }

function doLogin() {
  const email = document.getElementById('l-email').value.trim();
  const pass  = document.getElementById('l-pass').value;
  const err   = document.getElementById('l-err');
  err.style.display = 'none';
  if (!email || !pass) { err.textContent = 'Please fill in all fields.'; err.style.display='block'; return; }
  const users = getUsers();
  if (!users[email]) { err.textContent = 'No account found with this email.'; err.style.display='block'; return; }
  if (users[email].pass !== btoa(pass)) { err.textContent = 'Incorrect password.'; err.style.display='block'; return; }
  setLoggedIn(users[email].name, email);
  closeLogin();
  toast(`Welcome back, ${users[email].name}!`, 'success');
}

function doSignup() {
  const name  = document.getElementById('s-name').value.trim();
  const email = document.getElementById('s-email').value.trim();
  const pass  = document.getElementById('s-pass').value;
  const err   = document.getElementById('s-err');
  err.style.display = 'none';
  if (!name || !email || !pass) { err.textContent = 'Please fill in all fields.'; err.style.display='block'; return; }
  if (!/^[^@]+@[^@]+\.[^@]+$/.test(email)) { err.textContent = 'Enter a valid email address.'; err.style.display='block'; return; }
  if (pass.length < 6) { err.textContent = 'Password must be at least 6 characters.'; err.style.display='block'; return; }
  const users = getUsers();
  if (users[email]) { err.textContent = 'An account with this email already exists.'; err.style.display='block'; return; }
  users[email] = { name, pass: btoa(pass) };
  saveUsers(users);
  setLoggedIn(name, email);
  closeLogin();
  toast(`Account created! Welcome, ${name}!`, 'success');
}

function setLoggedIn(name, email) {
  localStorage.setItem('pf-session', JSON.stringify({ name, email }));
  document.getElementById('login-btn').style.display = 'none';
  const chip = document.getElementById('user-chip');
  chip.style.display = 'flex';
  document.getElementById('user-name-lbl').textContent = '👤 ' + name;
  document.getElementById('nav-photos-btn').style.display = 'inline-flex';
  updatePhotosSub();
}

function logout() {
  localStorage.removeItem('pf-session');
  document.getElementById('login-btn').style.display = 'inline-flex';
  document.getElementById('user-chip').style.display = 'none';
  document.getElementById('nav-photos-btn').style.display = 'none';
  nav('compress');
  toast('Logged out successfully', 'info');
}

// Restore session on load
(function() {
  try {
    const s = JSON.parse(localStorage.getItem('pf-session'));
    if (s && s.name) setLoggedIn(s.name, s.email);
  } catch {}
})();

// Close modal on backdrop click
document.getElementById('login-modal').addEventListener('click', function(e) {
  if (e.target === this) closeLogin();
});

/* ─────────────── GALLERY & HISTORY ─────────────── */
function getSession() { try { return JSON.parse(localStorage.getItem('pf-session')); } catch { return null; } }

let _activeTab = 'saved';

function switchTab(tab) {
  _activeTab = tab;
  const isSaved = tab === 'saved';
  document.getElementById('panel-saved').style.display   = isSaved ? 'block' : 'none';
  document.getElementById('panel-history').style.display = isSaved ? 'none'  : 'block';
  const ts = document.getElementById('tab-saved');
  const th = document.getElementById('tab-history');
  ts.style.background = isSaved ? 'var(--accent)' : 'transparent';
  ts.style.color      = isSaved ? '#fff' : 'var(--txt2)';
  th.style.background = isSaved ? 'transparent' : 'var(--accent)';
  th.style.color      = isSaved ? 'var(--txt2)' : '#fff';
  const s = getSession(); if (!s) return;
  if (isSaved) renderGallery(s.email); else renderHistory(s.email);
}

/* ── Saved Photos ── */
function savePhotoToGallery(dataUrl, name, type, size) {
  const s = getSession(); if (!s) return;
  const key = 'pf-gallery-' + s.email;
  let gallery = [];
  try { gallery = JSON.parse(localStorage.getItem(key) || '[]'); } catch {}
  gallery.unshift({ dataUrl, name, type, size, date: new Date().toLocaleString() });
  if (gallery.length > 50) gallery = gallery.slice(0, 50);
  try { localStorage.setItem(key, JSON.stringify(gallery)); } catch {
    toast('Storage full — oldest photo removed', 'info');
    gallery.pop();
    try { localStorage.setItem(key, JSON.stringify(gallery)); } catch {}
  }
}

function renderGallery(email) {
  const key = 'pf-gallery-' + email;
  let gallery = [];
  try { gallery = JSON.parse(localStorage.getItem(key) || '[]'); } catch {}
  const grid = document.getElementById('photos-grid');
  const empty = document.getElementById('photos-empty');
  document.getElementById('clear-photos-btn').style.display = gallery.length ? 'inline-flex' : 'none';
  if (!gallery.length) { grid.style.display='none'; empty.style.display='block'; return; }
  empty.style.display = 'none'; grid.style.display = 'grid';
  grid.innerHTML = gallery.map((p, i) => `
    <div style="background:var(--bg1);border:1px solid var(--line);border-radius:14px;overflow:hidden;transition:transform .18s,border .18s;" onmouseover="this.style.transform='translateY(-3px)';this.style.borderColor='var(--line2)'" onmouseout="this.style.transform='';this.style.borderColor='var(--line)'">
      <div style="position:relative;aspect-ratio:1;background:repeating-conic-gradient(var(--checker1) 0% 25%,var(--checker2) 0% 50%) 0 0/20px 20px;overflow:hidden;">
        <img src="${p.dataUrl}" style="width:100%;height:100%;object-fit:cover;" alt="${p.name}"/>
        <span style="position:absolute;top:8px;left:8px;padding:3px 9px;border-radius:50px;font-size:10px;font-weight:700;letter-spacing:.3px;background:${p.type==='edited'?'var(--violet)':'var(--green)'};color:#fff;">${p.type==='edited'?'✦ Edited':'⚡ Compressed'}</span>
        <button onclick="deletePhoto(${i})" style="position:absolute;top:8px;right:8px;width:26px;height:26px;border-radius:50%;background:rgba(0,0,0,.55);border:none;color:#fff;cursor:pointer;font-size:13px;display:flex;align-items:center;justify-content:center;" title="Delete">✕</button>
      </div>
      <div style="padding:12px 14px;">
        <div style="font-size:12px;font-weight:700;color:var(--txt);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-bottom:4px;" title="${p.name}">${p.name}</div>
        <div style="display:flex;justify-content:space-between;align-items:center;">
          <span style="font-family:'DM Mono',monospace;font-size:10px;color:var(--txt3);">${p.size}</span>
          <span style="font-size:10px;color:var(--txt3);">${p.date}</span>
        </div>
        <a href="${p.dataUrl}" download="${p.name}" style="display:flex;align-items:center;justify-content:center;gap:6px;margin-top:10px;padding:7px;border-radius:8px;background:var(--accent-bg);border:1px solid var(--accent-bd);color:var(--accent);font-size:11px;font-weight:700;text-decoration:none;transition:all .15s;" onmouseover="this.style.background='var(--accent)';this.style.color='#fff'" onmouseout="this.style.background='var(--accent-bg)';this.style.color='var(--accent)'">↓ Download</a>
      </div>
    </div>`).join('');
}

function deletePhoto(idx) {
  const s = getSession(); if (!s) return;
  const key = 'pf-gallery-' + s.email;
  let gallery = [];
  try { gallery = JSON.parse(localStorage.getItem(key) || '[]'); } catch {}
  gallery.splice(idx, 1);
  localStorage.setItem(key, JSON.stringify(gallery));
  renderGallery(s.email);
  toast('Photo deleted', 'info');
}

function clearAllPhotos() {
  const s = getSession(); if (!s) return;
  if (!confirm('Delete all saved photos? This cannot be undone.')) return;
  localStorage.removeItem('pf-gallery-' + s.email);
  renderGallery(s.email);
  toast('All photos cleared', 'info');
}

/* ── Upload History ── */
function recordUpload(info) {
  const s = getSession(); if (!s) return;
  const key = 'pf-history-' + s.email;
  let history = [];
  try { history = JSON.parse(localStorage.getItem(key) || '[]'); } catch {}
  history.unshift({
    name: info.name,
    size: fmtB(info.size),
    rawSize: info.size,
    w: info.w,
    h: info.h,
    type: info.type,
    thumb: info.thumb,
    datetime: new Date().toLocaleString(),
    ts: Date.now()
  });
  if (history.length > 200) history = history.slice(0, 200);
  try { localStorage.setItem(key, JSON.stringify(history)); } catch {
    history.pop();
    try { localStorage.setItem(key, JSON.stringify(history)); } catch {}
  }
}

function renderHistory(email) {
  const key = 'pf-history-' + email;
  let history = [];
  try { history = JSON.parse(localStorage.getItem(key) || '[]'); } catch {}
  const table = document.getElementById('history-table');
  const empty = document.getElementById('history-empty');
  const clearBtn = document.getElementById('clear-history-btn');
  clearBtn.style.display = history.length ? 'inline-flex' : 'none';
  if (!history.length) { table.style.display='none'; empty.style.display='block'; return; }
  empty.style.display = 'none'; table.style.display = 'block';
  const ext = t => t.split('/')[1]?.toUpperCase() || '—';
  document.getElementById('history-rows').innerHTML = history.map((h, i) => `
    <div style="display:grid;grid-template-columns:minmax(0,2fr) 90px 100px 110px 120px;gap:8px;align-items:center;padding:12px 22px;border-bottom:1px solid var(--line);transition:background .15s;" onmouseover="this.style.background='var(--bg2)'" onmouseout="this.style.background=''">
      <div style="display:flex;align-items:center;gap:10px;min-width:0;">
        <img src="${h.thumb}" style="width:36px;height:36px;border-radius:7px;object-fit:cover;border:1px solid var(--line2);flex-shrink:0;" alt=""/>
        <div style="min-width:0;">
          <div style="font-size:12px;font-weight:600;color:var(--txt);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" title="${h.name}">${h.name}</div>
          <div style="font-size:10px;color:var(--txt3);font-family:'DM Mono',monospace;">#${history.length - i}</div>
        </div>
      </div>
      <div style="text-align:right;font-family:'DM Mono',monospace;font-size:12px;color:var(--txt2);">${h.size}</div>
      <div style="text-align:right;font-family:'DM Mono',monospace;font-size:11px;color:var(--txt3);">${h.w}×${h.h}</div>
      <div style="text-align:right;">
        <span style="padding:3px 9px;border-radius:50px;font-size:10px;font-weight:700;background:var(--accent-bg);border:1px solid var(--accent-bd);color:var(--accent);">${ext(h.type)}</span>
      </div>
      <div style="text-align:right;font-size:10px;color:var(--txt3);">${h.datetime}</div>
    </div>`).join('');
}

function clearUploadHistory() {
  const s = getSession(); if (!s) return;
  if (!confirm('Clear all upload history? This cannot be undone.')) return;
  localStorage.removeItem('pf-history-' + s.email);
  renderHistory(s.email);
  toast('Upload history cleared', 'info');
}

function navPhotos() {
  const s = getSession();
  if (!s) { openLogin(); toast('Please log in to view your photos', 'info'); return; }
  nav('photos');
  switchTab(_activeTab);
}

function updatePhotosSub() {
  const s = getSession(); if (!s) return;
  let g = 0, h = 0;
  try { g = JSON.parse(localStorage.getItem('pf-gallery-' + s.email) || '[]').length; } catch {}
  try { h = JSON.parse(localStorage.getItem('pf-history-' + s.email) || '[]').length; } catch {}
  document.getElementById('photos-sub').textContent = `${g} saved · ${h} uploads tracked`;
}
