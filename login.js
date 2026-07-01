// Login + setup wizard: login -> [2FA code] -> [set password] -> [enroll 2FA] -> app
const $ = s => document.querySelector(s);
const steps = ['stepLogin','stepCode','stepPass','stepEnroll'];
const demoMode = location.protocol === 'file:';
const APP_CFG = Object.assign({
  appName: 'Global Content Calendar',
  appSubtitle: 'Content Calendar',
  appSymbol: 'X',
  loginTitle: 'Sign in',
  authFooterLine1: 'Secure area · sessions last 90 days',
  authFooterLine2: '2FA required via Authenticator app'
}, window.APP_CONFIG || {});

function applyLoginBranding(){
  document.title = `${APP_CFG.appName} · ${APP_CFG.loginTitle}`;
  const brandName = document.querySelector('.auth-brand .bn');
  const brandSub = document.querySelector('.auth-brand .bs');
  const title = document.querySelector('#stepLogin h2');
  const foot = document.querySelector('.auth-foot');
  document.querySelectorAll('.logo').forEach((el)=>{ el.textContent = APP_CFG.appSymbol; });
  if(brandName) brandName.textContent = APP_CFG.appName;
  if(brandSub) brandSub.textContent = APP_CFG.appSubtitle;
  if(title) title.textContent = APP_CFG.loginTitle;
  if(foot) foot.innerHTML = `${APP_CFG.authFooterLine1}<br>${APP_CFG.authFooterLine2}`;
}

applyLoginBranding();
function show(id){ steps.forEach(s=>$('#'+s).hidden = (s!==id)); }
function err(el,msg){ el.textContent = msg||''; }
async function api(path, body){
  if (demoMode) return demoApi(path, body);
  const r = await fetch(path, { method:'POST', headers:{'Content-Type':'application/json'}, body: body?JSON.stringify(body):undefined });
  let j={}; try{ j=await r.json(); }catch{}
  return { ok:r.ok, status:r.status, j };
}

function demoApi(path, body){
  const db = JSON.parse(localStorage.getItem('oy_demo_auth') || '{}');
  const auth = {
    passwordSet: !!db.passwordSet,
    twofaSet: !!db.twofaSet,
    pendingUser: db.pendingUser || null,
    authed: !!db.authed
  };

  if(path === '/api/login'){
    const u = (body?.username || '').trim();
    const p = body?.password || '';
    const t = (body?.token || '').trim();

    if(t){
      if(t !== '123456') return Promise.resolve({ ok:false, status:401, j:{ error:'bad_2fa' } });
      auth.authed = true;
      auth.twofaSet = true;
      localStorage.setItem('oy_demo_authed', '1');
      localStorage.setItem('oy_demo_user', auth.pendingUser || 'Demo User');
      localStorage.setItem('oy_demo_auth', JSON.stringify(auth));
      return Promise.resolve({ ok:true, status:200, j:{ needsPassword:false, needs2FA:false } });
    }

    if(u === 'admin' && p === 'demo123'){
      auth.pendingUser = 'Alex Nguyen';
      localStorage.setItem('oy_demo_auth', JSON.stringify(auth));
      return Promise.resolve({ ok:true, status:200, j:{ step:'2fa' } });
    }

    if(u === 'firstlogin' && p === 'welcome123'){
      auth.pendingUser = 'First Login User';
      auth.passwordSet = false;
      auth.twofaSet = false;
      localStorage.setItem('oy_demo_auth', JSON.stringify(auth));
      return Promise.resolve({ ok:true, status:200, j:{ needsPassword:true, needs2FA:false } });
    }

    return Promise.resolve({ ok:false, status:401, j:{ error:'bad_credentials' } });
  }

  if(path === '/api/set-password'){
    auth.passwordSet = true;
    localStorage.setItem('oy_demo_auth', JSON.stringify(auth));
    return Promise.resolve({ ok:true, status:200, j:{ needs2FA:true } });
  }

  if(path === '/api/2fa/start'){
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="100%" height="100%" fill="white"/><text x="50%" y="45%" text-anchor="middle" font-size="18" font-family="Arial" fill="black">DEMO 2FA</text><text x="50%" y="60%" text-anchor="middle" font-size="14" font-family="Arial" fill="black">Code: 123456</text></svg>';
    return Promise.resolve({ ok:true, status:200, j:{ qr:'data:image/svg+xml;utf8,' + encodeURIComponent(svg), secret:'DEMO-LOCAL-123456' } });
  }

  if(path === '/api/2fa/confirm'){
    if((body?.token || '').trim() !== '123456') return Promise.resolve({ ok:false, status:401, j:{ error:'bad_2fa' } });
    auth.twofaSet = true;
    auth.authed = true;
    localStorage.setItem('oy_demo_authed', '1');
    localStorage.setItem('oy_demo_user', auth.pendingUser || 'Demo User');
    localStorage.setItem('oy_demo_auth', JSON.stringify(auth));
    return Promise.resolve({ ok:true, status:200, j:{} });
  }

  return Promise.resolve({ ok:false, status:404, j:{ error:'not_found' } });
}

// where to land after full auth — preserve ?goto=edit/5 from the reminder deep link
function appDest(){
  const g = new URLSearchParams(location.search).get('goto');
  if (demoMode) return g ? 'app.html?goto=' + encodeURIComponent(g) : 'app.html';
  return g ? '/?goto=' + encodeURIComponent(g) : '/';
}
// route to the right step after any successful auth action
function advance(state){
  if(state.needsPassword) return show('stepPass');
  if(state.needs2FA) return startEnroll();
  location.href = appDest();   // fully set up -> app (with deep-link if any)
}

// ---- on load: if already mid-setup with a valid session, jump to the right step ----
(async()=>{
  if (demoMode && localStorage.getItem('oy_demo_authed')) {
    location.href = appDest();
    return;
  }
  const r = await fetch('/api/me'); const me = await r.json();
  if(me.authed){ advance({ needsPassword: me.needsPassword, needs2FA: me.needs2FA }); }
})();

// ---- STEP login ----
let pendingCreds = null;
$('#liBtn').onclick = doLogin;
$('#liPass').addEventListener('keydown', e=>{ if(e.key==='Enter') doLogin(); });
async function doLogin(){
  err($('#loginErr'),'');
  const username = $('#liUser').value.trim(), password = $('#liPass').value;
  if(!username||!password) return err($('#loginErr'),'Enter username and password.');
  const { ok, j } = await api('/api/login', { username, password });
  if(!ok){
    if(j.error==='rate_limited') return err($('#loginErr'), `Too many attempts. Try again in ${j.retryAfter || 60}s.`);
    return err($('#loginErr'), j.error==='bad_credentials'?'Wrong username or password.':'Login failed.');
  }
  if(j.step==='2fa'){ pendingCreds={username,password}; show('stepCode'); $('#liCode').focus(); return; }
  advance(j);
}

// ---- STEP 2FA code (existing users) ----
$('#codeBtn').onclick = doCode;
$('#liCode').addEventListener('keydown', e=>{ if(e.key==='Enter') doCode(); });
$('#codeBack').onclick = ()=>{ show('stepLogin'); };
async function doCode(){
  err($('#codeErr'),'');
  const token = $('#liCode').value.trim();
  const { ok, j } = await api('/api/login', { ...pendingCreds, token });
  if(!ok){
    if(j.error==='rate_limited') return err($('#codeErr'), `Too many attempts. Try again in ${j.retryAfter || 60}s.`);
    return err($('#codeErr'), j.error==='bad_2fa'?'Invalid code, try again.':'Failed.');
  }
  advance(j);
}

// ---- STEP set password ----
$('#npBtn').onclick = doSetPass;
async function doSetPass(){
  err($('#passErr'),'');
  const a=$('#npPass').value, b=$('#npPass2').value;
  if(a.length<8) return err($('#passErr'),'Password must be at least 8 characters.');
  if(a!==b) return err($('#passErr'),'Passwords do not match.');
  const { ok, j } = await api('/api/set-password', { newPassword:a });
  if(!ok) return err($('#passErr'), 'Could not set password.');
  if(j.needs2FA) return startEnroll();
  location.href = appDest();
}

// ---- STEP enroll 2FA ----
async function startEnroll(){
  show('stepEnroll');
  const { ok, j } = await api('/api/2fa/start');
  if(!ok) return err($('#enrollErr'),'Could not start 2FA setup.');
  const manualRow = $('#manualKeyRow');
  $('#qrImg').src = j.qr;
  $('#secretText').textContent = j.secret || '';
  manualRow.hidden = !j.secret;
}
$('#enBtn').onclick = doEnroll;
$('#enCode').addEventListener('keydown', e=>{ if(e.key==='Enter') doEnroll(); });
async function doEnroll(){
  err($('#enrollErr'),'');
  const token = $('#enCode').value.trim();
  const { ok, j } = await api('/api/2fa/confirm', { token });
  if(!ok){
    if(j.error==='rate_limited') return err($('#enrollErr'), `Too many attempts. Try again in ${j.retryAfter || 60}s.`);
    return err($('#enrollErr'),'Invalid code. Make sure your phone time is correct and try again.');
  }
  location.href = appDest();
}
