const LOCAL_DEMO = location.protocol === 'file:';
const LOGIN_PATH = LOCAL_DEMO ? 'index.html' : '/login';
const APP_CFG = Object.assign({
  appName: 'Global Content Calendar',
  appSubtitle: 'Content Calendar',
  appSymbol: 'X',
  appHandle: '@globalcalendar',
  dashboardSubtitle: 'Your next moves',
  mediaFilenamePrefix: 'content',
  syncCookiePath: '/tmp/content-calendar.cookies'
}, window.APP_CONFIG || {});

function applyAppBranding(){
  document.title = `${APP_CFG.appName} · ${APP_CFG.appSubtitle}`;
  const sideBrandName = document.querySelector('.side-brand .bn');
  const sideBrandSub = document.querySelector('.side-brand .bs');
  const mobileBrand = document.querySelector('.mobile-brand');
  document.querySelectorAll('.logo').forEach((el)=>{ el.textContent = APP_CFG.appSymbol; });
  if(sideBrandName) sideBrandName.textContent = APP_CFG.appName;
  if(sideBrandSub) sideBrandSub.textContent = APP_CFG.appSubtitle;
  if(mobileBrand){
    mobileBrand.innerHTML = '';
    const logo = document.createElement('span');
    logo.className = 'logo';
    logo.textContent = APP_CFG.appSymbol;
    mobileBrand.appendChild(logo);
    mobileBrand.append(` ${APP_CFG.appName}`);
  }
}

applyAppBranding();

if (LOCAL_DEMO) {
  const realFetch = window.fetch.bind(window);
  const DEMO_CATEGORIES = ['BUILD','THREAD','INSIGHT','COMMUNITY','REPLY','ANNOUNCE','LIGHT','TASK'];

  const toIsoDate = (d) => d.toISOString().slice(0, 10);
  const randomTemp = () => Math.random().toString(36).slice(-10);
  const nowIso = () => new Date().toISOString();

  function normalizePosts(list) {
    return (Array.isArray(list) ? list : []).map((p, idx) => {
      const id = Number(p && p.id) || (idx + 1);
      const date = (p && p.date) || toIsoDate(new Date());
      const utc = (p && (p.timeUTC || p.timeParis)) || '';
      const paris = (p && (p.timeParis || p.timeUTC)) || '';
      return {
        id,
        day: Number(p && p.day) || 1,
        week: Number(p && p.week) || 1,
        dow: (p && p.dow) || new Date(date + 'T12:00:00').toLocaleDateString('en', { weekday: 'short' }),
        date,
        category: DEMO_CATEGORIES.includes(p && p.category) ? p.category : 'LIGHT',
        title: (p && p.title) || 'Untitled',
        content: (p && p.content) || '',
        image: (p && p.image) || null,
        media: Array.isArray(p && p.media) ? p.media : [],
        threadMedia: Array.isArray(p && p.threadMedia) ? p.threadMedia : [],
        timeParis: paris,
        timeUTC: utc,
        slotLabel: (p && p.slotLabel) || (utc ? `${utc} UTC` : 'custom'),
        posted: !!(p && (p.posted || p.status === 'posted')),
        isThread: !!(p && p.isThread),
        isCue: !!(p && p.isCue),
        offPlatform: !!(p && p.offPlatform),
        cue: (p && p.cue) || '',
        mediaNote: (p && p.mediaNote) || '',
        assignedTo: (p && p.assignedTo) || '',
        status: (p && p.status) || ((p && p.posted) ? 'posted' : 'scheduled'),
        createdAt: (p && p.createdAt) || nowIso()
      };
    });
  }

  function seedPosts() {
    const base = new Date();
    base.setHours(12, 0, 0, 0);
    const make = (id, plusDays, category, title, content, utc, extra = {}) => {
      const d = new Date(base);
      d.setDate(base.getDate() + plusDays);
      const date = toIsoDate(d);
      return {
        id,
        day: plusDays + 1,
        week: Math.floor(plusDays / 7) + 1,
        dow: d.toLocaleDateString('en', { weekday: 'short' }),
        date,
        category,
        title,
        content,
        image: null,
        media: [],
        threadMedia: [],
        timeParis: utc,
        timeUTC: utc,
        slotLabel: `${utc} UTC (demo)`,
        posted: false,
        isThread: false,
        isCue: false,
        offPlatform: false,
        cue: '',
        mediaNote: '',
        assignedTo: '',
        status: 'scheduled',
        createdAt: nowIso(),
        ...extra
      };
    };

    return [
      make(1, 0, 'BUILD', 'Ship note: local demo stack', 'Offline mock API now mirrors production flow.', '13:00'),
      make(2, 1, 'INSIGHT', 'Agents need action rails', 'A real agent must execute outcomes, not just answer.', '14:00'),
      make(3, 2, 'COMMUNITY', 'Community pulse check', 'Share one thing you shipped this week.', '13:30'),
      make(4, 2, 'REPLY', 'Reply burst (70/30)', '', '15:00', { isCue: true, cue: 'Reply to 10 relevant posts with concrete insight.' }),
      make(5, 3, 'THREAD', 'Thread: roadmap in 6 bullets', 'Why open-source agent infra matters now.\n---\nPoint 1...', '12:45', { isThread: true }),
      make(6, 4, 'ANNOUNCE', 'Live session announcement', 'Friday live Q&A: bring your architecture questions.', '16:00'),
      make(7, 5, 'LIGHT', 'Weekend builder nudge', 'Quiet weekend? Perfect to ship one small improvement.', '18:00'),
      make(8, 6, 'TASK', 'Weekly planning', '', '', { offPlatform: true, status: 'draft', slotLabel: 'Sunday planning (off-platform)', cue: 'Batch next week posts.' })
    ];
  }

  function sourceSeedPosts() {
    if (Array.isArray(window.__OY_PROD_SEED) && window.__OY_PROD_SEED.length) {
      return normalizePosts(window.__OY_PROD_SEED);
    }
    return normalizePosts(seedPosts());
  }

  function getDb() {
    const raw = localStorage.getItem('oy_demo_db');
    if (raw) {
      try {
        const db = JSON.parse(raw);
        db.posts = normalizePosts(db.posts);
        db.users = Array.isArray(db.users) ? db.users : [];
        db.events = Array.isArray(db.events) ? db.events : [];
        db.nextPostId = Math.max(1, ...db.posts.map((p) => Number(p.id) || 0)) + 1;
        db.nextUserId = Math.max(1, ...db.users.map((u) => Number(u.id) || 0)) + 1;
        return db;
      } catch {}
    }
    const seededPosts = sourceSeedPosts();
    const db = {
      posts: seededPosts,
      users: [
        { id: 1, username: 'dTung', role: 'admin', defaultCategory: 'BUILD', twoFAEnabled: true, mustChangePassword: false },
        { id: 2, username: 'linh', role: 'cm', defaultCategory: 'COMMUNITY', twoFAEnabled: true, mustChangePassword: false },
        { id: 3, username: 'jamie', role: 'cm', defaultCategory: 'INSIGHT', twoFAEnabled: false, mustChangePassword: true }
      ],
      events: [],
      nextPostId: Math.max(1, ...seededPosts.map((p) => Number(p.id) || 0)) + 1,
      nextUserId: 4
    };
    localStorage.setItem('oy_demo_db', JSON.stringify(db));
    return db;
  }

  function saveDb(db) {
    localStorage.setItem('oy_demo_db', JSON.stringify(db));
  }

  function getSession() {
    return {
      authed: localStorage.getItem('oy_demo_authed') === '1',
      username: localStorage.getItem('oy_demo_user') || 'dTung',
      role: localStorage.getItem('oy_demo_role') || 'admin'
    };
  }

  function ensureAuthed() {
    if (!localStorage.getItem('oy_demo_authed')) {
      localStorage.setItem('oy_demo_authed', '1');
      localStorage.setItem('oy_demo_user', 'dTung');
      localStorage.setItem('oy_demo_role', 'admin');
    }
  }
  ensureAuthed();

  function mountDataTools() {
    const sideFoot = document.querySelector('.side-foot');
    if (!sideFoot || document.getElementById('demoDataTools')) return;

    const panel = document.createElement('div');
    panel.id = 'demoDataTools';
    panel.style.borderTop = '1px solid var(--line)';
    panel.style.paddingTop = '10px';
    panel.style.display = 'grid';
    panel.style.gap = '6px';
    panel.innerHTML = `
      <div style="font-size:11px;color:var(--sub);font-weight:700;letter-spacing:.04em">LOCAL DATA</div>
      <div style="font-size:10px;color:var(--sub2)">Seed: ${Array.isArray(window.__OY_PROD_SEED) && window.__OY_PROD_SEED.length ? 'production snapshot' : 'demo sample'}</div>
      <button id="demoExportBtn" class="btn-ghost" style="width:100%;padding:8px 10px;font-size:12px">Export JSON</button>
      <button id="demoImportBtn" class="btn-ghost" style="width:100%;padding:8px 10px;font-size:12px">Import JSON</button>
      <button id="demoSyncHintBtn" class="btn-ghost" style="width:100%;padding:8px 10px;font-size:12px">Sync prod seed (CLI)</button>
      <button id="demoResetBtn" class="btn-ghost" style="width:100%;padding:8px 10px;font-size:12px">Reset from seed</button>
      <input id="demoImportInput" type="file" accept="application/json,.json" hidden>
    `;
    sideFoot.appendChild(panel);

    const exportBtn = document.getElementById('demoExportBtn');
    const importBtn = document.getElementById('demoImportBtn');
    const syncHintBtn = document.getElementById('demoSyncHintBtn');
    const resetBtn = document.getElementById('demoResetBtn');
    const importInput = document.getElementById('demoImportInput');

    if (exportBtn) {
      exportBtn.onclick = () => {
        const db = getDb();
        const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        const slug = (APP_CFG.appName || 'content-calendar').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
        a.download = `${slug || 'content-calendar'}-local-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.json`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(a.href);
      };
    }

    if (importBtn && importInput) {
      importBtn.onclick = () => importInput.click();
      importInput.onchange = async () => {
        const f = importInput.files && importInput.files[0];
        if (!f) return;
        try {
          const parsed = JSON.parse(await f.text());
          const db = getDb();
          const incoming = Array.isArray(parsed) ? { posts: parsed } : parsed;
          if (incoming && Array.isArray(incoming.posts)) db.posts = normalizePosts(incoming.posts);
          if (incoming && Array.isArray(incoming.users)) db.users = incoming.users;
          if (incoming && Array.isArray(incoming.events)) db.events = incoming.events;
          db.nextPostId = Math.max(1, ...db.posts.map((p) => Number(p.id) || 0)) + 1;
          db.nextUserId = Math.max(1, ...db.users.map((u) => Number(u.id) || 0)) + 1;
          saveDb(db);
          location.reload();
        } catch {
          alert('Invalid JSON file.');
        }
      };
    }

    if (syncHintBtn) {
      syncHintBtn.onclick = async () => {
        const cmd = `./sync-production-seed.sh ${APP_CFG.syncCookiePath} && echo "Seed updated. Click Reset from seed in app."`;
        let copied = false;
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(cmd);
            copied = true;
          }
        } catch {}
        alert((copied ? 'Copied command to clipboard:\n\n' : 'Run this command in content-calendar folder:\n\n') + cmd);
      };
    }

    if (resetBtn) {
      resetBtn.onclick = () => {
        localStorage.removeItem('oy_demo_db');
        location.reload();
      };
    }
  }

  setTimeout(mountDataTools, 0);

  function jsonResponse(payload, status = 200) {
    return Promise.resolve(new Response(JSON.stringify(payload), { status, headers: { 'Content-Type': 'application/json' } }));
  }

  async function parseJsonBody(init) {
    if (!init || !init.body) return {};
    if (typeof init.body === 'string') {
      try { return JSON.parse(init.body); } catch { return {}; }
    }
    return {};
  }

  function recordEvent(db, action, target, meta = {}) {
    const ses = getSession();
    db.events.unshift({
      ts: nowIso(),
      user: ses.username,
      action,
      target,
      device: 'Local Demo',
      ip: '127.0.0.1',
      meta
    });
    db.events = db.events.slice(0, 1000);
  }

  function analyticsSummary(db, days) {
    const since = Date.now() - days * 86400000;
    const inRange = db.events.filter((e) => new Date(e.ts).getTime() >= since);
    const byAction = {};
    const byUser = {};
    inRange.forEach((e) => {
      byAction[e.action] = (byAction[e.action] || 0) + 1;
      if (!byUser[e.user]) {
        byUser[e.user] = { name: e.user, total: 0, posts_created: 0, posts_edited: 0, status_changed: 0, posted: 0, media: 0, logins: 0, login_failed: 0, page_views: 0, activeDaysSet: new Set(), last: null, device: e.device || '' };
      }
      const u = byUser[e.user];
      u.total += 1;
      if (e.action === 'post_created') u.posts_created += 1;
      if (e.action === 'post_edited') u.posts_edited += 1;
      if (e.action === 'post_status_changed') u.status_changed += 1;
      if (e.action === 'media_uploaded') u.media += 1;
      if (e.action === 'login') u.logins += 1;
      if (e.action === 'login_failed') u.login_failed += 1;
      if (e.action === 'page_view') u.page_views += 1;
      if (e.action === 'post_status_changed' && e.meta && e.meta.to === 'posted') u.posted += 1;
      const d = e.ts.slice(0, 10);
      u.activeDaysSet.add(d);
      if (!u.last || new Date(e.ts) > new Date(u.last)) u.last = e.ts;
    });

    const sparkDays = [];
    for (let i = 13; i >= 0; i -= 1) {
      const d = new Date();
      d.setHours(0, 0, 0, 0);
      d.setDate(d.getDate() - i);
      sparkDays.push(toIsoDate(d));
    }

    const byDay = {};
    sparkDays.forEach((d) => { byDay[d] = {}; });
    inRange.forEach((e) => {
      const d = e.ts.slice(0, 10);
      if (!byDay[d]) return;
      byDay[d][e.user] = (byDay[d][e.user] || 0) + 1;
    });

    const users = Object.values(byUser).map((u) => ({
      name: u.name,
      total: u.total,
      posts_created: u.posts_created,
      posts_edited: u.posts_edited,
      status_changed: u.status_changed,
      posted: u.posted,
      media: u.media,
      logins: u.logins,
      login_failed: u.login_failed,
      page_views: u.page_views,
      activeDays: u.activeDaysSet.size,
      spark: sparkDays.map((d) => byDay[d][u.name] || 0),
      last: u.last,
      device: u.device
    })).sort((a, b) => b.total - a.total);

    return { total: inRange.length, byAction, sparkDays, byDay, users };
  }

  window.fetch = async (input, init = {}) => {
    const reqUrl = typeof input === 'string' ? input : input.url;
    const url = new URL(reqUrl, location.href);
    const method = ((init && init.method) || (typeof input !== 'string' ? input.method : 'GET') || 'GET').toUpperCase();
    const path = url.pathname;
    if (!path.startsWith('/api/')) return realFetch(input, init);

    const db = getDb();
    const ses = getSession();

    if (path === '/api/me' && method === 'GET') {
      if (!ses.authed) return jsonResponse({ authed: false });
      const me = db.users.find((u) => u.username === ses.username) || { id: 1, username: ses.username, role: ses.role, defaultCategory: null, twoFAEnabled: true, mustChangePassword: false };
      return jsonResponse({ authed: true, user: me, needsPassword: false, needs2FA: false });
    }

    if (path === '/api/logout' && method === 'POST') {
      localStorage.removeItem('oy_demo_authed');
      recordEvent(db, 'logout', 'session');
      saveDb(db);
      return jsonResponse({ ok: true });
    }

    if (!ses.authed) return jsonResponse({ error: 'unauthorized' }, 401);

    if (path === '/api/roster' && method === 'GET') {
      return jsonResponse({ users: db.users.map((u) => ({ username: u.username, defaultCategory: u.defaultCategory || null })) });
    }

    if (path === '/api/posts' && method === 'GET') {
      return jsonResponse({ posts: db.posts, meta: { startDate: db.posts[0]?.date || toIsoDate(new Date()), rebuilt: 'local demo mock' } });
    }

    if (path === '/api/stats' && method === 'GET') {
      const live = db.posts.filter((p) => !p.offPlatform);
      const drafts = live.filter((p) => (p.status || 'scheduled') === 'draft').length;
      const posted = live.filter((p) => (p.status === 'posted') || p.posted).length;
      const scheduled = live.length - drafts - posted;
      const now = toIsoDate(new Date());
      const overdue = live.filter((p) => (p.status !== 'posted' && !p.posted) && p.date < now);
      const next = live.filter((p) => (p.status !== 'posted' && !p.posted) && p.timeUTC).sort((a, b) => `${a.date} ${a.timeUTC}`.localeCompare(`${b.date} ${b.timeUTC}`))[0] || null;
      return jsonResponse({ drafts, scheduled, posted, overdue, next });
    }

    if (path === '/api/posts' && method === 'POST') {
      const body = await parseJsonBody(init);
      const p = {
        id: db.nextPostId++,
        day: 1,
        week: 1,
        dow: new Date((body.date || toIsoDate(new Date())) + 'T12:00:00').toLocaleDateString('en', { weekday: 'short' }),
        date: body.date || toIsoDate(new Date()),
        category: DEMO_CATEGORIES.includes(body.category) ? body.category : 'LIGHT',
        title: body.title || 'Untitled',
        content: body.content || '',
        image: body.image || null,
        media: body.media || [],
        threadMedia: body.threadMedia || [],
        timeParis: body.timeParis || body.timeUTC || '13:00',
        timeUTC: body.timeUTC || body.timeParis || '13:00',
        slotLabel: body.slotLabel || 'custom',
        posted: !!body.posted,
        isThread: !!body.isThread,
        isCue: !!body.isCue,
        offPlatform: !!body.offPlatform,
        cue: body.cue || '',
        mediaNote: body.mediaNote || '',
        assignedTo: body.assignedTo || '',
        status: body.status || (body.posted ? 'posted' : 'scheduled'),
        createdAt: nowIso()
      };
      db.posts.push(p);
      recordEvent(db, 'post_created', `post #${p.id}`, { postId: p.id, title: p.title });
      saveDb(db);
      return jsonResponse({ ok: true, post: p }, 201);
    }

    if (path === '/api/posts/bulk' && method === 'POST') {
      const body = await parseJsonBody(init);
      const ids = Array.isArray(body.ids) ? body.ids.map(Number) : [];
      if (body.action === 'delete') {
        db.posts = db.posts.filter((p) => !ids.includes(p.id));
      } else {
        db.posts.forEach((p) => {
          if (!ids.includes(p.id)) return;
          if (body.action === 'status') {
            p.status = body.value;
            p.posted = body.value === 'posted';
          } else if (body.action === 'category') {
            p.category = DEMO_CATEGORIES.includes(body.value) ? body.value : p.category;
          } else if (body.action === 'assignedTo') {
            p.assignedTo = body.value || '';
          } else {
            p[body.action] = body.value;
          }
        });
      }
      recordEvent(db, 'post_edited', `bulk ${body.action || 'update'}`, { count: ids.length });
      saveDb(db);
      return jsonResponse({ ok: true });
    }

    if (path.startsWith('/api/posts/') && method === 'PUT') {
      const id = Number(path.split('/').pop());
      const body = await parseJsonBody(init);
      const p = db.posts.find((x) => x.id === id);
      if (!p) return jsonResponse({ error: 'not_found' }, 404);
      const prevStatus = p.status || (p.posted ? 'posted' : 'scheduled');
      Object.assign(p, body);
      if ('status' in body) p.posted = body.status === 'posted';
      const nextStatus = p.status || (p.posted ? 'posted' : 'scheduled');
      if (prevStatus !== nextStatus) {
        recordEvent(db, 'post_status_changed', `post #${id}`, { postId: id, title: p.title, from: prevStatus, to: nextStatus, statusChange: `${prevStatus}→${nextStatus}` });
      } else {
        recordEvent(db, 'post_edited', `post #${id}`, { postId: id, title: p.title });
      }
      saveDb(db);
      return jsonResponse({ ok: true, post: p });
    }

    if (path.startsWith('/api/posts/') && method === 'DELETE') {
      const id = Number(path.split('/').pop());
      const p = db.posts.find((x) => x.id === id);
      db.posts = db.posts.filter((x) => x.id !== id);
      recordEvent(db, 'post_deleted', `post #${id}`, { postId: id, title: p?.title || '' });
      saveDb(db);
      return jsonResponse({ ok: true });
    }

    if (path === '/api/upload' && method === 'POST') {
      const fd = init.body;
      const mediaEntries = fd instanceof FormData
        ? [...fd.getAll('media'), ...fd.getAll('file')].filter(Boolean)
        : [];
      const files = mediaEntries.length ? mediaEntries : [null];
      const media = files.map((file) => {
        const fileName = file && file.name ? file.name : `mock-${Date.now()}.png`;
        const ext = fileName.split('.').pop() || 'png';
        return {
          url: `/uploads/m_${Date.now()}_${Math.floor(Math.random() * 999999)}.${ext}`,
          type: (file && file.type && file.type.startsWith('video')) ? 'video' : 'image'
        };
      });
      const first = media[0];
      const label = files.map((f) => (f && f.name) ? f.name : 'mock-upload').join(', ');
      recordEvent(db, 'media_uploaded', label, { count: media.length });
      saveDb(db);
      return jsonResponse({ ok: true, media, url: first.url, type: first.type });
    }

    if (path === '/api/og' && method === 'GET') {
      const u = url.searchParams.get('url') || '';
      let host = '';
      try { host = new URL(u).hostname; } catch {}
      return jsonResponse({
        url: u,
        domain: host,
        title: host ? `Preview from ${host}` : 'Preview card',
        description: 'Mock OG preview generated in local demo mode.',
        image: ''
      });
    }

    if (path === '/api/track' && method === 'POST') {
      const body = await parseJsonBody(init);
      recordEvent(db, 'page_view', body.page || 'page', { page: body.page || '' });
      saveDb(db);
      return jsonResponse({ ok: true });
    }

    if (path === '/api/users' && method === 'GET') {
      if (ses.role !== 'admin') return jsonResponse({ error: 'forbidden' }, 403);
      return jsonResponse({ users: db.users });
    }

    if (path === '/api/users' && method === 'POST') {
      if (ses.role !== 'admin') return jsonResponse({ error: 'forbidden' }, 403);
      const body = await parseJsonBody(init);
      const tempPassword = randomTemp();
      const u = {
        id: db.nextUserId++,
        username: body.username,
        role: body.role === 'admin' ? 'admin' : 'cm',
        defaultCategory: DEMO_CATEGORIES.includes(body.defaultCategory) ? body.defaultCategory : null,
        twoFAEnabled: false,
        mustChangePassword: true
      };
      db.users.push(u);
      recordEvent(db, 'user_created', u.username, { role: u.role });
      saveDb(db);
      return jsonResponse({ ok: true, user: u, username: u.username, tempPassword }, 201);
    }

    if (path.startsWith('/api/users/') && method === 'PUT') {
      if (ses.role !== 'admin') return jsonResponse({ error: 'forbidden' }, 403);
      const id = Number(path.split('/').pop());
      const body = await parseJsonBody(init);
      const u = db.users.find((x) => x.id === id);
      if (!u) return jsonResponse({ error: 'not_found' }, 404);
      if (body.resetPassword) {
        const tempPassword = randomTemp();
        u.mustChangePassword = true;
        recordEvent(db, 'user_updated', u.username, { reason: 'password reset' });
        saveDb(db);
        return jsonResponse({ ok: true, username: u.username, tempPassword });
      }
      if (body.reset2FA) {
        u.twoFAEnabled = false;
        recordEvent(db, 'user_updated', u.username, { reason: '2fa reset' });
        saveDb(db);
        return jsonResponse({ ok: true });
      }
      if (body.username) u.username = body.username;
      if (body.role) u.role = body.role === 'admin' ? 'admin' : 'cm';
      u.defaultCategory = DEMO_CATEGORIES.includes(body.defaultCategory) ? body.defaultCategory : null;
      recordEvent(db, 'user_updated', u.username, { role: u.role });
      saveDb(db);
      return jsonResponse({ ok: true, user: u });
    }

    if (path.startsWith('/api/users/') && method === 'DELETE') {
      if (ses.role !== 'admin') return jsonResponse({ error: 'forbidden' }, 403);
      const id = Number(path.split('/').pop());
      const u = db.users.find((x) => x.id === id);
      db.users = db.users.filter((x) => x.id !== id);
      recordEvent(db, 'user_removed', u ? u.username : `user ${id}`);
      saveDb(db);
      return jsonResponse({ ok: true });
    }

    if (path === '/api/analytics/summary' && method === 'GET') {
      if (ses.role !== 'admin') return jsonResponse({ error: 'forbidden' }, 403);
      const days = Number(url.searchParams.get('days') || '30');
      return jsonResponse(analyticsSummary(db, days));
    }

    if (path === '/api/analytics/feed' && method === 'GET') {
      if (ses.role !== 'admin') return jsonResponse({ error: 'forbidden' }, 403);
      const q = (url.searchParams.get('q') || '').toLowerCase();
      const user = url.searchParams.get('user') || 'all';
      const action = url.searchParams.get('action') || 'all';
      const from = url.searchParams.get('from') || '';
      const to = url.searchParams.get('to') || '';
      const events = db.events.filter((e) => {
        if (user !== 'all' && e.user !== user) return false;
        if (action !== 'all' && e.action !== action) return false;
        if (from && e.ts.slice(0, 10) < from) return false;
        if (to && e.ts.slice(0, 10) > to) return false;
        if (q) {
          const blob = `${e.user} ${e.action} ${e.target || ''} ${JSON.stringify(e.meta || {})}`.toLowerCase();
          if (!blob.includes(q)) return false;
        }
        return true;
      });
      return jsonResponse({ events });
    }

    return jsonResponse({ error: 'not_found' }, 404);
  };
}

// Global Content Calendar X Calendar — SPA with sidebar nav, dedicated pages, breadcrumbs, accurate X preview
const CAT_COLORS = { BUILD:'#16a3b8', THREAD:'#e91e8c', INSIGHT:'#5865F2', COMMUNITY:'#27ae60',
  REPLY:'#e8902a', 'REPLY-DAY':'#e8902a', ANNOUNCE:'#d4a017', LIGHT:'#868ca6', TASK:'#5b6178' };
const CATS = ['BUILD','THREAD','INSIGHT','COMMUNITY','REPLY','ANNOUNCE','LIGHT','TASK'];
// post lifecycle status
const STATUS = {
  draft:     { label:'DRAFT',     color:'#868ca6', dot:'#868ca6' },
  scheduled: { label:'SCHEDULED', color:'#5865F2', dot:'#5865F2' },
  posted:    { label:'POSTED',    color:'#27ae60', dot:'#27ae60' },
};
function statusOf(p){ return p.status || (p.posted ? 'posted' : 'scheduled'); }
// per-category playbook is injected from cat-info.config.js and customized by runtime branding
const CAT_INFO = JSON.parse(JSON.stringify(window.CAT_INFO_TEMPLATES || {}));

function applyCatInfoBranding(){
  const appName = APP_CFG.appName;
  const appHandle = APP_CFG.appHandle;
  for (const k of Object.keys(CAT_INFO)) {
    const info = CAT_INFO[k];
    info.what = String(info.what || '').replace(/__APP_NAME__/g, appName).replace(/__APP_HANDLE__/g, appHandle);
    info.media = String(info.media || '').replace(/__APP_NAME__/g, appName).replace(/__APP_HANDLE__/g, appHandle);
    info.time = String(info.time || '').replace(/__APP_NAME__/g, appName).replace(/__APP_HANDLE__/g, appHandle);
    info.ex = Array.isArray(info.ex)
      ? info.ex.map((x) => String(x).replace(/__APP_NAME__/g, appName).replace(/__APP_HANDLE__/g, appHandle))
      : [];
  }
}

applyCatInfoBranding();
let allPosts = [], filters = { q:'', category:'all', status:'all' };

const $ = s => document.querySelector(s);
const cc = c => CAT_COLORS[c] || '#868ca6';
const esc = s => (s||'').replace(/[&<>]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[m]));
function err(el,msg){
  if(!el) return;
  el.textContent = msg || '';
}
const fmtDate = iso => new Date(iso+'T12:00:00').toLocaleDateString('en',{weekday:'short',day:'numeric',month:'short'});
// ---- time zone: UTC is the source of truth. Paris auto-derived for a given date ----
function parisOffsetHours(dateIso){
  // CEST (+2) Mar-Oct, CET (+1) otherwise. Robust via Intl on the actual date.
  try{
    const d=new Date((dateIso||new Date().toISOString().slice(0,10))+'T12:00:00Z');
    const p=new Date(d.toLocaleString('en-US',{timeZone:'Europe/Paris'}));
    const u=new Date(d.toLocaleString('en-US',{timeZone:'UTC'}));
    return Math.round((p-u)/3600000);
  }catch{ return 2; }
}
function utcToParis(utc,dateIso){
  if(!/^\d{1,2}:\d{2}$/.test(utc||'')) return utc||'';
  const [h,m]=utc.split(':').map(Number); const off=parisOffsetHours(dateIso);
  const t=((h+off)%24+24)%24; return String(t).padStart(2,'0')+':'+String(m).padStart(2,'0');
}
function parisToUtc(paris,dateIso){
  if(!/^\d{1,2}:\d{2}$/.test(paris||'')) return paris||'';
  const [h,m]=paris.split(':').map(Number); const off=parisOffsetHours(dateIso);
  const t=((h-off)%24+24)%24; return String(t).padStart(2,'0')+':'+String(m).padStart(2,'0');
}
// global display-tz toggle for calendar + list. UTC date is canonical; selected timezone can shift day.
const TZ_PRESET_LOCAL = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
const TZ_OPTIONS = [
  { id:'utc', label:'UTC', zone:'UTC' },
  { id:'paris', label:'Paris', zone:'Europe/Paris' },
  { id:'local', label:'Local', zone:TZ_PRESET_LOCAL },
  { id:'newyork', label:'New York', zone:'America/New_York' },
  { id:'tokyo', label:'Tokyo', zone:'Asia/Tokyo' }
];
const TZ_INDEX = Object.fromEntries(TZ_OPTIONS.map((t)=>[t.id, t]));
let displayTZ = localStorage.getItem('displayTZ') || 'paris';
if(!TZ_INDEX[displayTZ]) displayTZ = 'paris';
function displayTZLabel(){
  return (TZ_INDEX[displayTZ] && TZ_INDEX[displayTZ].label) || 'Paris';
}
function utcToZoneGlobal(dateIso,utcTime,zone){
  if(!/^\d{1,2}:\d{2}$/.test(utcTime||'')||!dateIso) return {date:dateIso,time:utcTime||'',dayShift:0};
  const dt=new Date(`${dateIso}T${(utcTime.length===5?utcTime:'0'+utcTime)}:00Z`);
  const pStr=dt.toLocaleString('en-CA',{timeZone:zone,hour12:false,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});
  const [pd,pt]=pStr.split(', ');
  return {date:pd,time:pt,dayShift: pd>dateIso?1:(pd<dateIso?-1:0)};
}
function viewTime(p){
  const tz = TZ_INDEX[displayTZ] || TZ_INDEX.paris;
  if(tz.id==='utc') return {time:p.timeUTC+' UTC', date:p.date, shift:0};
  const local = utcToZoneGlobal(p.date,p.timeUTC,tz.zone);
  return {time:local.time+' '+tz.label, date:local.date, shift:local.dayShift};
}
function parisLocalGlobal(dateIso,utcTime){
  if(!/^\d{1,2}:\d{2}$/.test(utcTime||'')||!dateIso) return {date:dateIso,time:utcTime||'',dayShift:0};
  const dt=new Date(`${dateIso}T${(utcTime.length===5?utcTime:'0'+utcTime)}:00Z`);
  const pStr=dt.toLocaleString('en-CA',{timeZone:'Europe/Paris',hour12:false,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});
  const [pd,pt]=pStr.split(', ');
  return {date:pd,time:pt,dayShift: pd>dateIso?1:(pd<dateIso?-1:0)};
}
function renderTZSwitch(){
  const host = $('#tzSwitch');
  if(!host) return;
  host.innerHTML = TZ_OPTIONS.map((t)=>`<button data-tz="${t.id}" title="${esc(t.zone)}">${esc(t.label)}</button>`).join('');
}
const fmtLong = iso => new Date(iso+'T12:00:00').toLocaleDateString('en',{weekday:'long',day:'numeric',month:'long',year:'numeric'});

// ---- clock ----
function tickClock(){
  const now=new Date();
  const fmt=(tz)=>now.toLocaleTimeString('en-GB',{timeZone:tz,hour:'2-digit',minute:'2-digit'});
  const u=fmt('UTC');
  const p=fmt('Europe/Paris');
  const ny=fmt('America/New_York');
  const tk=fmt('Asia/Tokyo');
  const localTz=(Intl.DateTimeFormat().resolvedOptions().timeZone||'Local').split('/').pop().replace(/_/g,' ');
  const local=fmt(Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC');
  if($('#clock')) $('#clock').innerHTML =
    `<span class="clock-row"><b>UTC ${u}</b> · Paris ${p}</span>` +
    `<span class="clock-row">${esc(localTz)} ${local} · New York ${ny} · Tokyo ${tk}</span>`;
}
setInterval(tickClock,1000);

// ---- current user / auth ----
let ME = null;
let ROSTER = [];   // [{username, defaultCategory}] — for the post "Assigned to" dropdown

function isAdmin(){
  return !!ME && ME.role === 'admin';
}

function toDashboard(){
  location.hash = '#dashboard';
}

async function loadRoster(){
  try{ ROSTER=(await (await fetch('/api/roster')).json()).users||[]; }catch{ ROSTER=[]; }
}
function rosterDefaultCat(username){ const u=ROSTER.find(x=>x.username===username); return (u&&CATS.includes(u.defaultCategory))?u.defaultCategory:null; }
async function loadMe(){
  try{ const r=await fetch('/api/me'); const j=await r.json();
    if(!j.authed){ location.href=LOGIN_PATH; return; }
    ME=j.user;
    renderUserChip();
    if(ME.role!=='admin'){
      const navUsers = $('#navUsers');
      const navAnalytics = $('#navAnalytics');
      if(navUsers) navUsers.remove();
      if(navAnalytics) navAnalytics.remove();
    } else {
      if($('#navUsers')) $('#navUsers').hidden = false;
      if($('#navAnalytics')) $('#navAnalytics').hidden = false;
    }
  }catch{ location.href=LOGIN_PATH; }
}
function renderUserChip(){
  const el=$('#userChip'); if(!el||!ME) return;
  const initials=ME.username.slice(0,2).toUpperCase();
  el.innerHTML=`<div class="user-av">${initials}</div>
    <div class="user-meta"><div class="user-name">${esc(ME.username)}</div><div class="user-role">${ME.role==='admin'?'Admin':'Editor'}</div></div>
    <button class="logout-btn" id="logoutBtn">Logout</button>`;
  $('#logoutBtn').onclick=async()=>{ await fetch('/api/logout',{method:'POST'}); location.href=LOGIN_PATH; };
}

// ---- data ----
async function fetchAll(){
  const r=await fetch('/api/posts');
  if(r.status===401||r.status===403){ location.href=LOGIN_PATH; return; }
  allPosts = (await r.json()).posts;
}
async function fetchStats(){ return (await (await fetch('/api/stats')).json()); }
function livePosts(){ return allPosts.filter(p=>!p.offPlatform && !p.is_deleted); }

function applyFilters(list){
  let r=[...list];
  if(filters.category!=='all') r=r.filter(p=>p.category===filters.category);
  if(['draft','scheduled','posted'].includes(filters.status)) r=r.filter(p=>statusOf(p)===filters.status);
  if(filters.status==='pending') r=r.filter(p=>statusOf(p)!=='posted');
  if(filters.q){ const s=filters.q.toLowerCase(); r=r.filter(p=>(p.content+p.title).toLowerCase().includes(s)); }
  return r.sort((a,b)=>(a.date+a.timeUTC).localeCompare(b.date+b.timeUTC));
}

// ---- sidebar ----
async function renderSidebar(){
  const counts={}; livePosts().forEach(p=>counts[p.category]=(counts[p.category]||0)+1);
  $('#sideCats').innerHTML = CATS.map(c=>`<a class="cat-link" data-route="cat/${c}">
    <span class="cat-dot" style="background:${cc(c)}"></span>${c}<span class="cat-count">${counts[c]||0}</span></a>`).join('');
}
function setActiveNav(route){
  document.querySelectorAll('.nav-item,.cat-link').forEach(a=>a.classList.remove('active'));
  const el=document.querySelector(`[data-route="${route}"]`); if(el) el.classList.add('active');
}
function crumb(parts){
  $('#breadcrumb').innerHTML = parts.map((p,i)=> i<parts.length-1
    ? `<a data-route="${p.route||''}">${p.label}</a><span class="sep">›</span>`
    : `<span class="cur">${p.label}</span>`).join('');
}

// fire-and-forget page-view tracking (one per route load)
function track(page){ try{ fetch('/api/track',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({page})}); }catch{} }

// ================= ROUTER =================
async function route(){
  await fetchAll();
  const h=(location.hash||'#dashboard').slice(1);
  track(h.split('/')[0] || 'dashboard');
  if(h==='dashboard') return viewDashboard();
  if(h==='list'){ filters.category='all'; return viewList('All posts',()=>livePosts()); }
  if(h==='calendar') return viewCalendar();
  if(h==='threads'){ location.hash='#list'; return; }   // Threads page removed -> redirect to All posts
  if(h.startsWith('cat/')){ const c=h.slice(4); filters.category=c; return viewList(c+' posts',()=>livePosts().filter(p=>p.category===c),'cat/'+c); }
  if(h==='analytics'){ if(!isAdmin()) return toDashboard(); return viewAnalytics(); }
  if(h==='users'){ if(!isAdmin()) return toDashboard(); return viewUsers(); }
  if(h==='user/new'){ if(!isAdmin()) return toDashboard(); return viewUserNew(); }
  if(h.startsWith('user/edit/')){ if(!isAdmin()) return toDashboard(); return viewUserEdit(Number(h.slice(10))); }
  if(h==='new') return viewEdit(null);
  if(h.startsWith('edit/')) return viewEdit(Number(h.slice(5)));
  viewDashboard();
}

// ================= ANALYTICS (admin only) =================
const ACTION_LABELS = {
  login:'Logged in', login_failed:'Login failed', logout:'Logged out', password_set:'Set password',
  '2fa_enrolled':'Enabled 2FA', '2fa_enroll_failed':'2FA enroll failed',
  post_created:'Created post', post_edited:'Edited post', post_status_changed:'Changed post status',
  post_deleted:'Deleted post', post_restored:'Restored post', media_uploaded:'Uploaded media', page_view:'Viewed page',
  user_created:'Created user', user_updated:'Updated user', user_removed:'Removed user'
};
const ACTION_COLOR = {
  login:'#27ae60', login_failed:'#e74c3c', logout:'#868ca6', password_set:'#16a3b8', '2fa_enrolled':'#16a3b8',
  '2fa_enroll_failed':'#e74c3c', post_created:'#16a3b8', post_edited:'#5865F2', post_status_changed:'#e8902a',
  post_deleted:'#e74c3c', post_restored:'#27ae60', media_uploaded:'#e91e8c', page_view:'#5b6178',
  user_created:'#d4a017', user_updated:'#d4a017', user_removed:'#e74c3c'
};
const af = { user:'all', action:'all', from:'', to:'', q:'' };
function actLabel(a){ return ACTION_LABELS[a] || a; }
function actColor(a){ return ACTION_COLOR[a] || '#868ca6'; }
function ago(ts){ const s=(Date.now()-new Date(ts).getTime())/1000;
  if(s<60) return 'just now'; if(s<3600) return Math.floor(s/60)+'m ago'; if(s<86400) return Math.floor(s/3600)+'h ago'; return Math.floor(s/86400)+'d ago'; }
// stable per-user colors (for stacked chart + table accents)
const USER_PALETTE = ['#16a3b8','#5865F2','#e8902a','#27ae60','#e91e8c','#d4a017','#9b59b6','#e74c3c','#1abc9c','#3498db','#f39c12','#7f8c8d'];
const _userColorMap = {};
function userColor(name){ if(!(name in _userColorMap)) _userColorMap[name]=USER_PALETTE[Object.keys(_userColorMap).length % USER_PALETTE.length]; return _userColorMap[name]; }
// analytics page state (period + table sort)
const an = { days:30, sortBy:'total', sortDir:'desc' };
// mini inline sparkline (14 bars) for a user row
function sparkHTML(arr,color){ const mx=Math.max(1,...arr);
  return `<div class="an-spark">${arr.map((v,i)=>`<span class="an-sp" style="height:${Math.max(8,v/mx*100)}%;background:${color};opacity:${v?1:.18}" title="${anSparkDays[i]||''}: ${v}"></span>`).join('')}</div>`; }
let anSparkDays=[];

async function viewAnalytics(){
  setActiveNav('analytics');
  crumb([{label:'Dashboard',route:'dashboard'},{label:'Analytics'}]);
  if(!ME||ME.role!=='admin'){ $('#view').innerHTML='<div class="empty">Admins only.</div>'; return; }
  const s = await (await fetch('/api/analytics/summary?days='+an.days)).json();
  anSparkDays = s.sparkDays || [];
  const list = s.users || [];                       // already sorted by total desc on the server
  list.forEach(u=>userColor(u.name));               // assign stable colors in rank order
  const actions = Object.keys(s.byAction).sort((a,b)=>s.byAction[b]-s.byAction[a]);
  const totals = {
    posts_created: list.reduce((a,u)=>a+u.posts_created,0),
    posts_edited:  list.reduce((a,u)=>a+u.posts_edited,0),
    posted:        list.reduce((a,u)=>a+u.posted,0),
    media:         list.reduce((a,u)=>a+u.media,0),
    login_failed:  list.reduce((a,u)=>a+u.login_failed,0)
  };
  const periodLbl = an.days>=90?'90 days':an.days>=30?'30 days':an.days>=7?'7 days':an.days+' days';

  // ---- stacked daily chart (last 14 days), one color band per user ----
  const sd = anSparkDays;
  const chartUsers = list.slice(0,8);               // keep the legend readable
  const dayTotals = sd.map(d=>Object.values(s.byDay[d]||{}).reduce((a,b)=>a+b,0));
  const maxDay = Math.max(1,...dayTotals);
  const stackedBars = sd.map((d,i)=>{
    const segs = chartUsers.filter(u=>(s.byDay[d]||{})[u.name])
      .map(u=>`<span class="an-seg" style="height:${(s.byDay[d][u.name]/maxDay)*100}%;background:${userColor(u.name)}" title="${esc(u.name)} · ${d}: ${s.byDay[d][u.name]}"></span>`).join('');
    return `<div class="an-bar-wrap" title="${d}: ${dayTotals[i]} events"><div class="an-stack">${segs||'<span class="an-seg empty"></span>'}</div><div class="an-bar-x">${d.slice(8)}</div></div>`;
  }).join('');
  const legend = chartUsers.map(u=>`<span class="an-leg"><span class="an-leg-dot" style="background:${userColor(u.name)}"></span>${esc(u.name)}</span>`).join('');

  $('#view').innerHTML=`
   <div class="page-head"><div><h1>Analytics</h1><div class="sub">Per-user activity · last ${periodLbl} · ${s.total} events</div></div>
     <div class="an-period">${[7,30,90].map(d=>`<button data-andays="${d}" class="${an.days===d?'on':''}">${d}d</button>`).join('')}</div></div>

   <div class="an-stats">
     <div class="stat"><div class="stat-num">${s.total}</div><div class="stat-lbl">total events</div></div>
     <div class="stat"><div class="stat-num">${list.length}</div><div class="stat-lbl">active users</div></div>
     <div class="stat"><div class="stat-num" style="color:#16a3b8">${totals.posts_created}</div><div class="stat-lbl">posts created</div></div>
     <div class="stat"><div class="stat-num" style="color:#27ae60">${totals.posted}</div><div class="stat-lbl">marked posted</div></div>
     <div class="stat"><div class="stat-num" style="color:${totals.login_failed>0?'var(--red)':'inherit'}">${totals.login_failed}</div><div class="stat-lbl">failed logins</div></div>
   </div>

   <div class="an-card">
     <h3>Activity by user, last 14 days <span class="an-h-sub">stacked · each color is a user</span></h3>
     <div class="an-chart stacked">${stackedBars}</div>
     <div class="an-legend">${legend||'<span class="an-seen">No activity yet.</span>'}</div>
   </div>

   <div class="an-card">
     <h3>Per-user comparison <span class="an-h-sub">click a column to sort</span></h3>
     <div class="an-table-wrap">
       <table class="an-table" id="anTable">
         <thead><tr>
           ${anTH('name','User','l')}
           ${anTH('total','Total')}
           ${anTH('posts_created','Created')}
           ${anTH('posts_edited','Edited')}
           ${anTH('status_changed','Status △')}
           ${anTH('posted','Posted')}
           ${anTH('media','Media')}
           ${anTH('logins','Logins')}
           ${anTH('page_views','Views')}
           ${anTH('activeDays','Active days')}
           <th class="an-th-c">Last 14d</th>
           ${anTH('last','Last seen')}
         </tr></thead>
         <tbody id="anBody"></tbody>
       </table>
     </div>
   </div>

   <div class="an-card">
     <h3>Per-user cards <span class="an-h-sub">at-a-glance comparison</span></h3>
     <div class="an-ucards">${list.map(u=>userCardHTML(u)).join('') || '<div class="empty">No activity yet.</div>'}</div>
   </div>

   <div class="an-card">
     <h3>Actions breakdown</h3>
     <div class="an-actions">${actions.map(a=>`<div class="an-act"><span class="an-dot" style="background:${actColor(a)}"></span>${actLabel(a)}<b>${s.byAction[a]}</b></div>`).join('') || '<div class="empty">Nothing yet.</div>'}</div>
   </div>

   <div class="an-card">
     <h3>Activity feed</h3>
     <div class="toolbar">
       <input type="search" id="afQ" placeholder="Search who / what / target…" value="${esc(af.q)}">
       <select id="afUser"><option value="all">All users</option>${list.map(u=>`<option ${af.user===u.name?'selected':''}>${esc(u.name)}</option>`).join('')}</select>
       <select id="afAction"><option value="all">All actions</option>${actions.map(a=>`<option value="${a}" ${af.action===a?'selected':''}>${actLabel(a)}</option>`).join('')}</select>
       <input type="date" id="afFrom" value="${af.from}" title="From"><input type="date" id="afTo" value="${af.to}" title="To">
     </div>
     <div id="afFeed" class="an-feed">Loading…</div>
   </div>`;

  // period switch
  document.querySelectorAll('[data-andays]').forEach(b=>b.onclick=()=>{ an.days=Number(b.dataset.andays); viewAnalytics(); });
  // sortable table
  document.querySelectorAll('#anTable [data-sort]').forEach(th=>th.onclick=()=>{
    const k=th.dataset.sort;
    if(an.sortBy===k){ an.sortDir=an.sortDir==='desc'?'asc':'desc'; } else { an.sortBy=k; an.sortDir=(k==='name')?'asc':'desc'; }
    renderAnTable(list);
    $('#logoutBtn').onclick=async()=>{ await fetch('/api/logout',{method:'POST'}); location.href=LOGIN_PATH; };
  });
  renderAnTable(list);
  // feed filters — reads every control, then reloads the feed (which resets to the first 10)
    if(r.status===401||r.status===403){ location.href=LOGIN_PATH; return; }
  let afTimer=null;
  const applyNow=()=>{ readFilters(); loadFeed(); };
  const applyDebounced=()=>{ readFilters(); clearTimeout(afTimer); afTimer=setTimeout(loadFeed,250); };
  $('#afQ').addEventListener('input',applyDebounced);          // typing -> debounced
  ['afUser','afAction','afFrom','afTo'].forEach(id=>$('#'+id).addEventListener('change',applyNow)); // selects/dates -> instant
  loadFeed();
}
// a sortable <th> with active-sort indicator
function anTH(key,label,align){
  const on=an.sortBy===key; const arrow=on?(an.sortDir==='desc'?' ↓':' ↑'):'';
  return `<th data-sort="${key}" class="an-th${align==='l'?' an-th-l':''}${on?' on':''}">${label}<span class="an-arr">${arrow}</span></th>`;
}
// render/re-render the comparison table body for the current sort
function renderAnTable(list){
  const body=$('#anBody'); if(!body) return;
  const k=an.sortBy, dir=an.sortDir==='desc'?-1:1;
  const sorted=[...list].sort((a,b)=>{
    let va=a[k], vb=b[k];
    if(k==='name'){ return a.name.localeCompare(b.name)*dir; }
    if(k==='last'){ va=va?new Date(va).getTime():0; vb=vb?new Date(vb).getTime():0; }
    return (va-vb)*dir;
  });
  const maxTotal=Math.max(1,...list.map(u=>u.total));
  body.innerHTML=sorted.map(u=>{
    const col=userColor(u.name);
    const cell=(label,v,hot)=>`<td data-label="${label}" class="an-num${v&&hot?' an-hot':''}">${v||'<span class="an-z">0</span>'}</td>`;
    return `<tr>
      <td data-label="User" class="an-u"><span class="an-u-dot" style="background:${col}"></span><b>${esc(u.name)}</b>
        <div class="an-u-bar"><span style="width:${u.total/maxTotal*100}%;background:${col}"></span></div></td>
      <td data-label="Total" class="an-num an-total">${u.total}</td>
      ${cell('Created',u.posts_created,'hot')}
      ${cell('Edited',u.posts_edited)}
      ${cell('Status',u.status_changed)}
      ${cell('Posted',u.posted,'hot')}
      ${cell('Media',u.media)}
      ${cell('Logins',u.logins)}
      ${cell('Views',u.page_views)}
      <td data-label="Active days" class="an-num">${u.activeDays}</td>
      <td data-label="Last 14d" class="an-spark-cell">${sparkHTML(u.spark,col)}</td>
      <td data-label="Last seen" class="an-last">${u.last?ago(u.last):'—'}<div class="an-dev">${esc(u.device||'')}</div></td>
    </tr>`;
  }).join('') || '<tr><td colspan="12" class="empty">No activity yet.</td></tr>';
}
// compact per-user card with the key numbers + sparkline
function userCardHTML(u){
  const col=userColor(u.name);
  const stat=(n,l)=>`<div class="an-uc-stat"><div class="an-uc-n">${n}</div><div class="an-uc-l">${l}</div></div>`;
  return `<div class="an-uc" style="border-top-color:${col}">
    <div class="an-uc-head"><span class="an-u-dot" style="background:${col}"></span><b>${esc(u.name)}</b>
      <span class="an-uc-seen">${u.last?ago(u.last):'never'}</span></div>
    <div class="an-uc-grid">
      ${stat(u.posts_created,'created')}
      ${stat(u.posts_edited,'edited')}
      ${stat(u.posted,'posted')}
      ${stat(u.status_changed,'status △')}
      ${stat(u.media,'media')}
      ${stat(u.activeDays,'active days')}
    </div>
    ${sparkHTML(u.spark,col)}
    <div class="an-uc-foot">${u.total} events${u.device?' · '+esc(u.device):''}${u.login_failed?` · <span style="color:var(--red)">${u.login_failed} failed login${u.login_failed>1?'s':''}</span>`:''}</div>
  </div>`;
}
// feed lazy-load state: fetch the full filtered set once, reveal 10 at a time on scroll
const FEED_PAGE = 10;
let feedAll = [];        // all events for the current filter
let feedShown = 0;       // how many are currently rendered
let feedObserver = null; // IntersectionObserver for the scroll sentinel
// one "field: from → to" line for the precise edit detail
function diffLine(d){
  const f=esc(d.field);
  if('preview' in d){   // content / action text — show char delta + preview
    return `<div class="fd-diff"><span class="fd-field">${f}</span> <span class="fd-len">${d.fromLen}→${d.toLen} chars</span>${d.preview?` <span class="fd-prev">"${esc(d.preview)}"</span>`:''}</div>`;
  }
  return `<div class="fd-diff"><span class="fd-field">${f}</span> <span class="fd-from">${esc(d.from)}</span> <span class="fd-arrow">→</span> <span class="fd-to">${esc(d.to)}</span></div>`;
}
function feedRowHTML(e){
  const t=new Date(e.ts).toLocaleString('en-GB',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'});
  const m=e.meta||{};
  // headline detail (the target / post reference)
  let head = e.target?esc(e.target):'';
  // make a post edit clickable straight to the editor
  const pid = m.postId;
  if(pid){
    const label = m.title ? `post #${pid} "${esc(m.title)}"` : `post #${pid}`;
    head = `<a class="fd-link" href="#edit/${pid}">${label}</a>`;
  } else {
    if(m.title) head+=` · "${esc(m.title)}"`;
    if(m.page) head=`page: ${esc(m.page)}`;
    if(m.role) head+=` · ${esc(m.role)}`;
    if(m.reason) head+=` · ${esc(m.reason)}`;
    if(m.count) head+=` · ${m.count} file(s)`;
  }
  // precise per-field diffs (new format) — the key upgrade
  let detailBlock='';
  if(m.diffs && m.diffs.length){
    detailBlock = `<div class="fd-diffs">${m.diffs.map(diffLine).join('')}</div>`;
  } else if(m.statusChange){
    detailBlock = `<div class="fd-diffs"><div class="fd-diff"><span class="fd-field">status</span> <span class="fd-from">${esc((m.statusChange.split('→')[0]||''))}</span> <span class="fd-arrow">→</span> <span class="fd-to">${esc((m.statusChange.split('→')[1]||''))}</span></div></div>`;
  } else if(m.changed && m.changed.length){   // legacy entries: only field names available
    detailBlock = `<div class="fd-diffs"><div class="fd-diff"><span class="fd-field">changed</span> ${m.changed.map(esc).join(', ')}</div></div>`;
  }
  return `<div class="feed-row">
    <span class="feed-dot" style="background:${actColor(e.action)}"></span>
    <div class="feed-body">
      <div class="feed-main"><b>${esc(e.user)}</b> ${esc(actLabel(e.action))} <span class="feed-detail">${head}</span></div>
      ${detailBlock}
      <div class="feed-meta">${t} · ${esc(e.device||'')}${e.ip?' · '+esc(e.ip):''}</div>
    </div></div>`;
}
async function loadFeed(){
  const p=new URLSearchParams();
  if(af.user!=='all') p.set('user',af.user);
  if(af.action!=='all') p.set('action',af.action);
  if(af.q) p.set('q',af.q); if(af.from) p.set('from',af.from); if(af.to) p.set('to',af.to);
  const r=await fetch('/api/analytics/feed?'+p);
  feedAll=(await r.json()).events||[];
  feedShown=0;
  if(feedObserver){ feedObserver.disconnect(); feedObserver=null; }
  const el=$('#afFeed'); if(!el) return;
  if(!feedAll.length){ el.innerHTML='<div class="empty">No events match.</div>'; return; }
  // shell: a list container + a sentinel/footer that triggers loading more
  el.innerHTML=`<div id="feedList"></div><div id="feedMore" class="feed-more"></div>`;
  renderFeedPage();
  // Auto-load the next page only on a real scroll gesture. We intentionally do NOT
  // use IntersectionObserver here: with few short rows the sentinel stays in view,
  // which would cascade through every page on load. Instead, advance when the user
  // scrolls near the bottom of the feed.
  feedObserver={ disconnect(){ window.removeEventListener('scroll',this._h,true); } };
  feedObserver._h=()=>{
    if(feedShown>=feedAll.length) return;
    const more=$('#feedMore'); if(!more) return;
    const rect=more.getBoundingClientRect();
    if(rect.top < (window.innerHeight||document.documentElement.clientHeight)+150) renderFeedPage();
  };
  window.addEventListener('scroll',feedObserver._h,true);
}
function renderFeedPage(){
  const list=$('#feedList'); const more=$('#feedMore'); if(!list||!more) return;
  const next=feedAll.slice(feedShown,feedShown+FEED_PAGE);
  list.insertAdjacentHTML('beforeend', next.map(feedRowHTML).join(''));
  feedShown+=next.length;
  if(feedShown>=feedAll.length){
    if(feedObserver){ feedObserver.disconnect(); feedObserver=null; }
    more.innerHTML=`<div class="feed-end">All ${feedAll.length} event${feedAll.length>1?'s':''} shown</div>`;
  } else {
    more.innerHTML=`<button class="feed-loadmore" id="feedLoadBtn">Load ${Math.min(FEED_PAGE,feedAll.length-feedShown)} more · ${feedShown} of ${feedAll.length}</button>`;
    const btn=$('#feedLoadBtn'); if(btn) btn.onclick=renderFeedPage;
  }
}

// ================= USERS (admin only) =================
let lastTempPass=null;   // {username,temp} to surface after create/reset
async function viewUsers(){
  setActiveNav('users');
  crumb([{label:'Dashboard',route:'dashboard'},{label:'Users'}]);
  if(!ME || ME.role!=='admin'){ $('#view').innerHTML='<div class="empty">Admins only.</div>'; return; }
  const r=await fetch('/api/users');
  if(!r.ok){ $('#view').innerHTML='<div class="empty">Could not load users.</div>'; return; }
  const users=(await r.json()).users;
  const tempBox = lastTempPass ? `<div class="temp-pass-box">Temporary password for <b>${esc(lastTempPass.username)}</b>: <code>${esc(lastTempPass.temp)}</code><br>Share it securely. They'll set their own password and enroll 2FA on first login.</div>` : '';
  lastTempPass=null;
  $('#view').innerHTML=`
   <div class="page-head"><div><h1>Users</h1><div class="sub">Manage who can access the calendar</div></div>
     <button class="btn-primary" data-route="user/new">+ Add user</button></div>
   ${tempBox}
   <table class="users-table"><thead><tr><th>User</th><th>Role</th><th>Default category</th><th>2FA</th><th>Status</th><th></th></tr></thead>
   <tbody>${users.map(u=>userRow(u)).join('')}</tbody></table>`;
}
function userRow(u){
  const role=u.role==='admin'?'<span class="role-pill role-admin">ADMIN</span>':'<span class="role-pill role-cm">EDITOR</span>';
  const twofa=u.twoFAEnabled?'✅ on':'⏳ pending';
  const st=u.mustChangePassword?'awaiting first login':'active';
  const self=ME&&u.id===ME.id;
  const cat=u.defaultCategory?`<span class="tag" style="background:${cc(u.defaultCategory)}">${u.defaultCategory}</span>`:'<span style="color:var(--sub2)">—</span>';
  return `<tr>
    <td><b>${esc(u.username)}</b>${self?' <span style="color:var(--sub);font-size:11px">(you)</span>':''}</td>
    <td>${role}</td><td>${cat}</td><td>${twofa}</td><td style="color:var(--sub)">${st}</td>
    <td><div class="u-actions"><button data-route="user/edit/${u.id}">Manage</button></div></td></tr>`;
}

// ---- ADD USER page ----
function viewUserNew(){
  setActiveNav('users');
  crumb([{label:'Dashboard',route:'dashboard'},{label:'Users',route:'users'},{label:'Add user'}]);
  if(!ME||ME.role!=='admin'){ $('#view').innerHTML='<div class="empty">Admins only.</div>'; return; }
  $('#view').innerHTML=`
   <div class="page-head"><div><h1>Add user</h1><div class="sub">Create an account. A temporary password is generated.</div></div></div>
   <div class="editor-card" style="max-width:520px">
     <div class="auth-err" id="nuErr"></div>
     <div class="field"><label>Username</label><input id="nuUser" placeholder="e.g. vanta" autocomplete="off"></div>
     <div class="field"><label>Role</label>
       <select id="nuRole">
         <option value="cm">Editor — can create and manage posts, not users</option>
         <option value="admin">Admin — full access incl. user management</option>
       </select></div>
     <div class="field"><label>Default category</label>
       <select id="nuCat">
         <option value="">— None —</option>
         ${CATS.map(c=>`<option value="${c}">${c}</option>`).join('')}
       </select>
       <div class="char-hint">Pre-selected when this user creates a new post. They can still change it per post.</div></div>
     <div class="edit-actions">
       <div class="spacer"></div>
       <button class="btn-ghost" data-route="users">Cancel</button>
       <button class="btn-primary" id="nuSave">Create user</button>
     </div>
   </div>`;
  $('#nuSave').onclick=async()=>{
    err($('#nuErr'),'');
    const username=$('#nuUser').value.trim(); const role=$('#nuRole').value; const defaultCategory=$('#nuCat').value;
    if(!username) return err($('#nuErr'),'Enter a username.');
    let r, j={};
    try{
      r=await fetch('/api/users',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({username,role,defaultCategory})});
      j=await r.json();
    }catch{
      return err($('#nuErr'),'Request failed. Please check server connection and try again.');
    }
    if(!r.ok){
      if(j.error==='username_exists') return err($('#nuErr'),'That username already exists.');
      if(j.error==='username_required') return err($('#nuErr'),'Username is required.');
      return err($('#nuErr'),'Could not create user.');
    }
    lastTempPass={username:j.user.username,temp:j.tempPassword};
    location.hash='#users';
  };
}

// ---- EDIT USER page ----
async function viewUserEdit(id){
  setActiveNav('users');
  if(!ME||ME.role!=='admin'){ $('#view').innerHTML='<div class="empty">Admins only.</div>'; return; }
  const r=await fetch('/api/users'); const users=(await r.json()).users;
  const u=users.find(x=>x.id===Number(id));
  if(!u){ location.hash='#users'; return; }
  crumb([{label:'Dashboard',route:'dashboard'},{label:'Users',route:'users'},{label:u.username}]);
  const self=ME.id===u.id;
  $('#view').innerHTML=`
   <div class="page-head"><div><h1>Manage user</h1><div class="sub">${esc(u.username)} · ${u.role==='admin'?'Admin':'Editor'} · 2FA ${u.twoFAEnabled?'on':'pending'}</div></div></div>
   <div class="editor-card" style="max-width:560px">
     <div class="auth-err" id="euErr"></div>
     <div class="field"><label>Username</label><input id="euUser" value="${esc(u.username)}"></div>
     <div class="field"><label>Role</label>
       <select id="euRole">
         <option value="cm" ${u.role==='cm'?'selected':''}>Editor</option>
         <option value="admin" ${u.role==='admin'?'selected':''}>Admin</option>
       </select>${self?'<div class="char-hint">This is you — changing your own role takes effect immediately.</div>':''}</div>
     <div class="field"><label>Default category</label>
       <select id="euCat">
         <option value="" ${!u.defaultCategory?'selected':''}>— None —</option>
         ${CATS.map(c=>`<option value="${c}" ${u.defaultCategory===c?'selected':''}>${c}</option>`).join('')}
       </select>
       <div class="char-hint">Pre-selected when ${self?'you create':'this user creates'} a new post. Still editable per post.</div></div>
     <div class="edit-actions" style="border-top:none;padding-top:4px">
       <div class="spacer"></div><button class="btn-primary" id="euSave">Save changes</button>
     </div>
     <div class="user-danger">
       <div class="ud-title">Account actions</div>
       <div class="ud-row"><div><b>Reset password</b><div class="ud-sub">Generates a temp password; user must set a new one and re-login.</div></div>
         <button class="btn-ghost" id="euPass">Reset password</button></div>
       <div class="ud-row"><div><b>Reset 2FA</b><div class="ud-sub">User must re-enroll an authenticator on next login.</div></div>
         <button class="btn-ghost" id="eu2fa">Reset 2FA</button></div>
       ${self?'':`<div class="ud-row"><div><b style="color:var(--red)">Remove user</b><div class="ud-sub">Revokes access immediately and deletes the account.</div></div>
         <button class="btn-danger" id="euDel">Remove</button></div>`}
     </div>
     <div style="margin-top:14px"><button class="btn-ghost" data-route="users">← Back to users</button></div>
   </div>`;
  $('#euSave').onclick=async()=>{
    err($('#euErr'),'');
    const body={username:$('#euUser').value.trim(), role:$('#euRole').value, defaultCategory:$('#euCat').value};
    const rr=await fetch('/api/users/'+id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    // if I just changed MY OWN default, refresh ME so a new post picks it up
    if(self){ try{ ME=(await (await fetch('/api/me')).json()).user||ME; }catch{} }
    if(!rr.ok){ const j=await rr.json(); return err($('#euErr'), j.error||'Could not save.'); }
    location.hash='#users';
  };
  $('#euPass').onclick=async()=>{
    const j=await (await fetch('/api/users/'+id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({resetPassword:true})})).json();
    lastTempPass={username:j.username,temp:j.tempPassword}; location.hash='#users';
  };
  $('#eu2fa').onclick=async()=>{
    await fetch('/api/users/'+id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({reset2FA:true})});
    viewUserEdit(id);
  };
  if($('#euDel')) $('#euDel').onclick=async()=>{
    const r=await fetch('/api/users/'+id,{method:'DELETE'});
    if(!r.ok){
      const j=await r.json().catch(()=>({}));
      if(j.error==='cannot_delete_self') return err($('#euErr'),'You cannot remove your own account while logged in.');
      return err($('#euErr'), j.error||'Could not remove user.');
    }
    location.hash='#users';
  };
}
window.addEventListener('hashchange',route);

// ================= DASHBOARD =================
async function viewDashboard(){
  setActiveNav('dashboard');
  crumb([{label:'Dashboard'}]);
  const s=await fetchStats();
  const next=s.next;
  const today=new Date(); today.setHours(0,0,0,0);
  let week='';
  for(let i=0;i<7;i++){ const d=new Date(today); d.setDate(d.getDate()+i); const iso=d.toLocaleDateString('en-CA');
    const dp=livePosts().filter(p=>viewTime(p).date===iso);
    week+=`<div class="wd ${i===0?'today':''}"><div class="wd-day">${d.toLocaleDateString('en',{weekday:'short'})}</div>
      <div class="wd-date">${d.getDate()}</div><div class="wd-dots">${dp.map(p=>`<span class="dot" style="background:${cc(p.category)}"></span>`).join('')}</div></div>`;
  }
  $('#view').innerHTML=`
   <div class="page-head"><div><h1>Dashboard</h1><div class="sub">${esc(APP_CFG.dashboardSubtitle)}</div></div>
     <button class="btn-primary" data-route="new">+ New post</button></div>
   <div class="dash-grid">
     <div class="next-card">
       <div class="next-label">UP NEXT${s.overdue.length?` · <span style="color:var(--red)">${s.overdue.length} overdue</span>`:''}</div>
      ${next?`<div class="next-when">${fmtLong(viewTime(next).date)} · ${viewTime(next).time}<span style="opacity:.6"> (${next.timeUTC} UTC)</span></div>
         <span class="tag" style="background:${cc(next.category)}">${next.category}</span>
         <div class="next-title">${esc(next.title)}</div>
         <div class="next-content">${esc(next.content)}</div>
         <div class="next-actions"><button class="mark-done" data-done="${next.id}">${ICON.check(15)} Mark posted</button>
           <button class="open-edit" data-route="edit/${next.id}">Open & edit</button></div>`
        :`<div class="next-when" style="margin-top:14px">All caught up 🎉</div>`}
     </div>
     <div class="stat-col">
       <div class="stat"><div class="stat-num" style="color:#868ca6">${s.drafts||0}</div><div class="stat-lbl">drafts</div></div>
       <div class="stat"><div class="stat-num" style="color:#5865F2">${s.scheduled||0}</div><div class="stat-lbl">scheduled</div></div>
       <div class="stat"><div class="stat-num" style="color:#27ae60">${s.posted}</div><div class="stat-lbl">posted</div></div>
       <div class="stat warn ${s.overdue.length?'on':''}"><div class="stat-num">${s.overdue.length}</div><div class="stat-lbl">overdue</div></div>
     </div>
   </div>
   <div class="dash-week"><h3>Next 7 days</h3><div class="week-row">${week}</div></div>`;
}

// ================= LIST =================
function toolbar(){
  return `<div class="toolbar">
    <input type="search" id="fq" placeholder="Search posts…" value="${esc(filters.q)}">
    <select id="fcat"><option value="all">All categories</option>${CATS.map(c=>`<option ${filters.category===c?'selected':''}>${c}</option>`).join('')}</select>
    <select id="fstatus">
      <option value="all" ${filters.status==='all'?'selected':''}>All statuses</option>
      <option value="draft" ${filters.status==='draft'?'selected':''}>Draft</option>
      <option value="scheduled" ${filters.status==='scheduled'?'selected':''}>Scheduled</option>
      <option value="posted" ${filters.status==='posted'?'selected':''}>Posted</option>
    </select>
  </div>`;
}
let listSel = new Set();   // selected post ids for bulk actions
function viewList(title,base,route){
  setActiveNav(route||'list');
  crumb([{label:'Dashboard',route:'dashboard'},{label:title}]);
  listSel = new Set();   // reset selection when (re)entering the list
  const baseSource = (typeof base === 'function') ? base : () => base;
  let baseNow = baseSource();
  let curList = applyFilters(baseNow);
  const render=()=>{
    baseNow = baseSource();
    curList = applyFilters(baseNow);
    // drop selections no longer visible
    const ids=new Set(curList.map(p=>p.id)); listSel.forEach(id=>{ if(!ids.has(id)) listSel.delete(id); });
    $('#lcount').textContent=`${curList.length} of ${baseNow.length}`;
    $('#tableBody').innerHTML=tableRows(curList);
    paintBulk(); paintSelectAll();
  };
  // per-category counts within this base set, for the quick-filter chips
  const counts={}; baseNow.forEach(p=>counts[p.category]=(counts[p.category]||0)+1);
  const chip=(key,label,color)=>`<span class="cat-chip ${filters.category===key?'on':''}" data-catchip="${key}" ${filters.category===key&&color?`style="background:${color}"`:''}>${color?`<span class="cc-dot" style="background:${filters.category===key?'#fff':color}"></span>`:''}${label}<span class="cc-n">${key==='all'?baseNow.length:(counts[key]||0)}</span></span>`;
  const chips=`<div class="cat-chips">${chip('all','All')}${CATS.filter(c=>counts[c]).map(c=>chip(c,c,cc(c))).join('')}</div>`;
  $('#view').innerHTML=`
   <div class="page-head"><div><h1>${title}</h1><div class="sub">${baseNow.length} total</div></div>
     <button class="btn-primary" data-route="new">+ New post</button></div>
   ${chips}
   ${toolbar()}
   <div class="count-pill" style="margin-bottom:10px" id="lcount">${curList.length} of ${baseNow.length}</div>
   <div class="bulkbar" id="bulkbar" hidden>
     <span class="bulk-n"><b id="bulkCount">0</b> selected</span>
     <div class="bulk-actions">
       <select id="bulkAssign"><option value="">Assign to…</option><option value="__none__">— Unassign —</option>${ROSTER.map(u=>`<option value="${esc(u.username)}">${esc(u.username)}</option>`).join('')}</select>
       <select id="bulkCat"><option value="">Set category…</option>${CATS.map(c=>`<option value="${c}">${c}</option>`).join('')}</select>
       <select id="bulkStatus"><option value="">Set status…</option><option value="draft">Draft</option><option value="scheduled">Scheduled</option><option value="posted">Posted</option></select>
       <button class="btn-danger sm" id="bulkDelete">${ICON.trash(14)} Delete</button>
       <button class="btn-ghost sm" id="bulkClear">Clear</button>
     </div>
   </div>
   <div class="ptable-wrap">
     <table class="ptable">
       <thead><tr>
         <th class="pt-chk"><input type="checkbox" id="selAll" title="Select all shown"></th>
         <th class="pt-when-h">When</th><th>Category</th><th>Title</th>
         <th class="pt-assign-h">Assigned</th><th class="pt-c">Media</th><th>Status</th><th class="pt-a"></th>
       </tr></thead>
       <tbody id="tableBody">${tableRows(curList)}</tbody>
     </table>
   </div>`;
  // one-click category chips -> set filter, repaint chips + table
  document.querySelectorAll('[data-catchip]').forEach(el=>el.onclick=()=>{
    filters.category=el.dataset.catchip; viewList(title,baseSource,route);
  });
  const fc=$('#fcat'); if(fc) fc.value=filters.category;
  // select-all toggle
  $('#selAll').onclick=()=>{ const on=$('#selAll').checked;
    curList.forEach(p=>{ if(on) listSel.add(p.id); else listSel.delete(p.id); });
    $('#tableBody').innerHTML=tableRows(curList); paintBulk();
  };
  // bulk action handlers
  $('#bulkClear').onclick=()=>{ listSel.clear(); render(); };
  $('#bulkDelete').onclick=()=>doBulk('delete','',render);
  $('#bulkAssign').onchange=e=>{ const v=e.target.value; if(v) doBulk('assign', v==='__none__'?'':v, render); e.target.value=''; };
  $('#bulkCat').onchange=e=>{ if(e.target.value) doBulk('category',e.target.value,render); e.target.value=''; };
  $('#bulkStatus').onchange=e=>{ if(e.target.value) doBulk('status',e.target.value,render); e.target.value=''; };
  wireToolbar(render);
  paintBulk(); paintSelectAll();
  // expose current visible list for the row checkbox handler
  viewList._cur=()=>curList; viewList._render=render;
}
function tableRows(list){
  if(!list.length) return '<tr><td colspan="8" class="pt-empty">No posts match these filters.</td></tr>';
  return list.map(p=>{ const v=viewTime(p); const s=statusOf(p); const S=STATUS[s];
    const mcount=(p.media&&p.media.length)||(p.image?1:0); const checked=listSel.has(p.id);
    return `<tr class="pt-row st-${s} ${checked?'sel':''}" data-pid="${p.id}" data-ctx="${p.id}">
      <td class="pt-chk"><input type="checkbox" class="rowchk" data-pid="${p.id}" ${checked?'checked':''}></td>
      <td class="pt-when" data-route="edit/${p.id}"><span class="pt-date"><span class="pt-dot" style="background:${S.dot||S.color}" title="${S.label}"></span>${fmtDate(v.date)}${v.shift?`<span class="shift">${v.shift>0?'+1d':'-1d'}</span>`:''}</span><span class="pt-time">${v.time}</span></td>
      <td data-route="edit/${p.id}"><span class="tag" style="background:${cc(p.category)}">${p.category}</span>${p.isThread?`<span class="badge-thread" title="Thread">${ICON.thread(13)}</span>`:''}${p.isCue?`<span class="pc-action">${ICON.bolt(11)}ACTION</span>`:''}</td>
      <td class="pt-title" data-route="edit/${p.id}"><div class="pt-t">${esc(p.title)}</div><div class="pt-sub">${esc((p.content||p.cue||'').replace(/\n+/g,' ').slice(0,90))}</div></td>
      <td class="pt-assign" data-route="edit/${p.id}">${p.assignedTo?`<span class="pt-av">${esc(p.assignedTo.slice(0,2).toUpperCase())}</span><span class="pt-aname">${esc(p.assignedTo)}</span>`:'<span class="pt-none">—</span>'}</td>
      <td class="pt-c" data-route="edit/${p.id}">${mcount?`<span class="pt-media">${ICON.image(14)}${mcount>1?`<b>${mcount}</b>`:''}</span>`:'<span class="pt-none">—</span>'}</td>
      <td data-route="edit/${p.id}"><span class="status-badge" style="background:${S.color}">${S.label}</span></td>
      <td class="pt-a"><div class="pt-actions">
        ${(s==='posted')?`<button class="rowbtn undo" data-undo="${p.id}" title="Back to scheduled">${ICON.undo()}</button>`:`<button class="rowbtn ok" data-done="${p.id}" title="Mark as posted">${ICON.check()}</button>`}
        <button class="rowbtn del" data-del="${p.id}" title="Delete post">${ICON.trash()}</button>
      </div></td>
    </tr>`; }).join('');
}
function paintBulk(){ const bar=$('#bulkbar'); if(!bar) return;
  const n=listSel.size; bar.hidden=(n===0); const c=$('#bulkCount'); if(c) c.textContent=n;
}
function paintSelectAll(){ const sa=$('#selAll'); if(!sa||!viewList._cur) return;
  const cur=viewList._cur(); const sel=cur.filter(p=>listSel.has(p.id)).length;
  sa.checked = cur.length>0 && sel===cur.length;
  sa.indeterminate = sel>0 && sel<cur.length;
}
async function doBulk(action,value,render){
  const ids=[...listSel]; if(!ids.length) return;
  if(action==='delete' && !await confirmDialog({title:`Delete ${ids.length} post${ids.length>1?'s':''}?`,message:'They will be hidden from the calendar and reminders. You can restore them from analytics history.',confirmLabel:`Delete ${ids.length}`,icon:'🗑'})) return;
  const r=await fetch('/api/posts/bulk',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ids,action,value})});
  if(!r.ok){ alert('Bulk action failed.'); return; }
  if(action==='delete') listSel.clear();
  await fetchAll(); await renderSidebar(); render();   // live in-place refresh, no page reload
}
function wireToolbar(rerender){
  if($('#fq')) $('#fq').oninput=e=>{filters.q=e.target.value;rerender();};
  if($('#fcat')) $('#fcat').onchange=e=>{filters.category=e.target.value;rerender();};
  if($('#fstatus')) $('#fstatus').onchange=e=>{filters.status=e.target.value;rerender();};
}

// ================= CALENDAR =================
// calendar view state (persisted)
let calMode = localStorage.getItem('calMode') || 'month';
let calAnchor = new Date(); calAnchor.setHours(12,0,0,0);
const isoLocal = d => d.toLocaleDateString('en-CA');
function postsByDisplayDate(){
  const by={}; livePosts().forEach(p=>{ const v=viewTime(p); (by[v.date]=by[v.date]||[]).push({p,v}); });
  for(const k in by) by[k].sort((a,b)=>a.v.time.localeCompare(b.v.time));
  return by;
}
function calChip(p,v,full){
  const s=statusOf(p); const t=v.time.replace(' Paris','').replace(' UTC','');
  return `<div class="cal-post st-${s}" draggable="true" data-pid="${p.id}" data-route="edit/${p.id}" data-ctx="${p.id}" style="background:${cc(p.category)}" title="${esc(p.title)} (${STATUS[s].label})"><span class="cal-stat" style="background:${STATUS[s].dot}"></span>${t} ${p.category}${full?' · '+esc(p.title):''}</div>`;
}
function viewCalendar(){
  setActiveNav('calendar');
  crumb([{label:'Dashboard',route:'dashboard'},{label:'Calendar'}]);
  const by=postsByDisplayDate(); const todayIso=isoLocal(new Date());
  const monthFmt={month:'long',year:'numeric'};
  // header label depends on mode
  let label='';
  if(calMode==='month') label=calAnchor.toLocaleDateString('en',monthFmt);
  else if(calMode==='week'){ const ws=weekStart(calAnchor); const we=new Date(ws); we.setDate(we.getDate()+6);
    label=`${ws.toLocaleDateString('en',{day:'numeric',month:'short'})} - ${we.toLocaleDateString('en',{day:'numeric',month:'short',year:'numeric'})}`; }
  else label=calAnchor.toLocaleDateString('en',{weekday:'long',day:'numeric',month:'long',year:'numeric'});

  let body='';
  if(calMode==='month') body=monthGrid(by,todayIso);
  else if(calMode==='week') body=weekGrid(by,todayIso);
  else body=dayGrid(by,todayIso);

  $('#view').innerHTML=`
    <div class="page-head"><div><h1>Calendar</h1><div class="sub">Showing <b>${displayTZLabel()}</b> time (switch in the sidebar)</div></div></div>
    <div class="cal-toolbar">
      <div class="cal-nav">
        <button id="calPrev" title="Previous">‹</button>
        <button id="calToday">Today</button>
        <button id="calNext" title="Next">›</button>
        <span class="cal-label">${label}</span>
      </div>
      <div class="cal-modes">
        ${['month','week','day'].map(m=>`<button data-calmode="${m}" class="${calMode===m?'on':''}">${m[0].toUpperCase()+m.slice(1)}</button>`).join('')}
      </div>
    </div>
    ${body}`;
  // wiring
  $('#calPrev').onclick=()=>{ calShift(-1); };
  $('#calNext').onclick=()=>{ calShift(1); };
  $('#calToday').onclick=()=>{ calAnchor=new Date(); calAnchor.setHours(12,0,0,0); viewCalendar(); };
  document.querySelectorAll('[data-calmode]').forEach(b=>b.onclick=()=>{ calMode=b.dataset.calmode; localStorage.setItem('calMode',calMode); viewCalendar(); });
  wireDragDrop(()=>viewCalendar());
}

// ---- drag & drop rescheduling (works in month/week calendar; day-rows reorder within day) ----
let _dragId=null;
function wireDragDrop(refresh){
  document.querySelectorAll('.cal-post[draggable],.day-row[draggable]').forEach(el=>{
    el.addEventListener('dragstart',e=>{ _dragId=el.dataset.pid; el.classList.add('dragging'); e.dataTransfer.effectAllowed='move'; e.dataTransfer.setData('text/plain',el.dataset.pid); });
    el.addEventListener('dragend',()=>{ el.classList.remove('dragging'); document.querySelectorAll('.drop-target').forEach(c=>c.classList.remove('drop-target')); });
  });
  document.querySelectorAll('.cal-cell[data-iso]').forEach(cell=>{
    cell.addEventListener('dragover',e=>{ e.preventDefault(); e.dataTransfer.dropEffect='move'; cell.classList.add('drop-target'); });
    cell.addEventListener('dragleave',()=>cell.classList.remove('drop-target'));
    cell.addEventListener('drop',async e=>{ e.preventDefault(); cell.classList.remove('drop-target');
      const id=_dragId||e.dataTransfer.getData('text/plain'); const newDate=cell.dataset.iso; _dragId=null;
      if(!id||!newDate) return;
      const post=(allPosts||[]).find(p=>String(p.id)===String(id));
      if(post && post.date===newDate) return;               // dropped on same day, no-op
      await fetch('/api/posts/'+id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({date:newDate})});
      toast('Post moved to '+fmtDate(newDate));
      await fetchAll(); refresh();
    });
  });
}

// ---- custom right-click context menu: Duplicate (as draft) / Reassign / Delete ----
function closeCtxMenu(){ const m=document.getElementById('ctxMenu'); if(m) m.remove(); }
function currentRefresh(){
  const onList=/^#(list|threads)\b/.test(location.hash||'');
  if(onList&&viewList._render) return ()=>viewList._render();
  if(/^#calendar/.test(location.hash||'')) return ()=>viewCalendar();
  return ()=>route();
}
document.addEventListener('contextmenu',e=>{
  const el=e.target.closest('[data-ctx]'); if(!el) return;
  e.preventDefault(); closeCtxMenu();
  const id=el.dataset.ctx;
  const post=(allPosts||[]).find(p=>String(p.id)===String(id)); if(!post) return;
  const m=document.createElement('div'); m.className='ctx-menu'; m.id='ctxMenu';
  const assignees=[{username:'',label:'— Unassigned —'}].concat(ROSTER.map(u=>({username:u.username,label:u.username})));
  m.innerHTML=`
    <div class="ctx-item" data-act="dup">${ICON.copy(15)} Duplicate as draft</div>
    <div class="ctx-item" data-act="edit">${ICON.edit(15)} Open / edit</div>
    <div class="ctx-sep"></div>
    <div class="ctx-label">Assign to</div>
    <div class="ctx-assign-list">${assignees.map(a=>`<div class="ctx-item" data-assign="${esc(a.username)}">${a.username?`<span class="ctx-av">${esc(a.username.slice(0,2).toUpperCase())}</span>`:`<span class="ctx-av" style="background:var(--sub2)">—</span>`}${esc(a.label)}${post.assignedTo===a.username?' ✓':''}</div>`).join('')}</div>
    <div class="ctx-sep"></div>
    <div class="ctx-item danger" data-act="del">${ICON.trash(15)} Delete</div>`;
  document.body.appendChild(m);
  // position within viewport
  const mw=210,mh=m.offsetHeight||320; let x=e.clientX,y=e.clientY;
  if(x+mw>innerWidth) x=innerWidth-mw-8; if(y+mh>innerHeight) y=innerHeight-mh-8;
  m.style.left=x+'px'; m.style.top=Math.max(8,y)+'px';
  requestAnimationFrame(()=>m.classList.add('show'));
  const refresh=currentRefresh();
  m.addEventListener('click',async ev=>{
    const it=ev.target.closest('[data-act],[data-assign]'); if(!it) return;
    // reassign
    if(it.hasAttribute('data-assign')){ const who=it.getAttribute('data-assign');
      await fetch('/api/posts/'+id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({assignedTo:who})});
      toast(who?('Assigned to '+who):'Unassigned'); closeCtxMenu(); await fetchAll(); refresh(); return; }
    const act=it.dataset.act;
    if(act==='edit'){ closeCtxMenu(); location.hash='#edit/'+id; return; }
    if(act==='dup'){ closeCtxMenu(); await duplicatePost(post); await fetchAll(); refresh(); return; }
    if(act==='del'){ closeCtxMenu();
      const tr=el.closest('tr'); if(tr) tr.classList.add('row-removing');
      const rr=await fetch('/api/posts/'+id,{method:'DELETE'});
      if(!rr.ok){ if(tr) tr.classList.remove('row-removing'); toast('Delete failed','err'); return; }
      toast('Post deleted'); await fetchAll(); refresh(); return; }
  });
});
document.addEventListener('click',()=>closeCtxMenu());
document.addEventListener('scroll',()=>closeCtxMenu(),true);
window.addEventListener('keydown',e=>{ if(e.key==='Escape') closeCtxMenu(); });
// duplicate a post as a fresh DRAFT
async function duplicatePost(p){
  const body={ date:p.date, category:p.category, title:(p.title||'')+' (copy)', content:p.content||'',
    timeParis:p.timeParis, timeUTC:p.timeUTC, media:p.media||[], threadMedia:p.threadMedia||[],
    mediaNote:p.mediaNote||'', isThread:!!p.isThread, assignedTo:p.assignedTo||'', status:'draft' };
  await fetch('/api/posts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  toast('Duplicated as draft');
}
function weekStart(d){ const x=new Date(d); x.setDate(x.getDate()-((x.getDay()+6)%7)); x.setHours(12,0,0,0); return x; }
function calShift(dir){
  if(calMode==='month') calAnchor.setMonth(calAnchor.getMonth()+dir);
  else if(calMode==='week') calAnchor.setDate(calAnchor.getDate()+7*dir);
  else calAnchor.setDate(calAnchor.getDate()+dir);
  viewCalendar();
}
const WD=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
function monthGrid(by,todayIso){
  const first=new Date(calAnchor.getFullYear(),calAnchor.getMonth(),1,12);
  const last=new Date(calAnchor.getFullYear(),calAnchor.getMonth()+1,0,12);
  const start=weekStart(first); const m=calAnchor.getMonth();
  const heads=WD.map(h=>`<div class="cal-head">${h}</div>`).join('');
  let cells='';
  for(let d=new Date(start); ; d.setDate(d.getDate()+1)){
    const iso=isoLocal(d); const dp=by[iso]||[]; const dim=d.getMonth()!==m;
    cells+=`<div class="cal-cell ${iso===todayIso?'today':''} ${dim?'dim':''}" data-iso="${iso}"><div class="cal-date">${d.getDate()}</div>
      <div class="cal-posts">${dp.map(({p,v})=>calChip(p,v)).join('')}</div></div>`;
    if(d>=last && (d.getDay()+6)%7===6) break;
  }
  return `<div class="cal-grid month">${heads}${cells}</div>`;
}
function weekGrid(by,todayIso){
  const start=weekStart(calAnchor);
  const heads=WD.map(h=>`<div class="cal-head">${h}</div>`).join('');
  let cells='';
  for(let i=0;i<7;i++){ const d=new Date(start); d.setDate(d.getDate()+i); const iso=isoLocal(d); const dp=by[iso]||[];
    cells+=`<div class="cal-cell tall ${iso===todayIso?'today':''}" data-iso="${iso}"><div class="cal-date">${d.getDate()}/${d.getMonth()+1}</div>
      <div class="cal-posts">${dp.map(({p,v})=>calChip(p,v,true)).join('')}</div></div>`;
  }
  return `<div class="cal-grid week">${heads}${cells}</div>`;
}
function dayGrid(by,todayIso){
  const iso=isoLocal(calAnchor); const dp=by[iso]||[];
  if(!dp.length) return `<div class="cal-day"><div class="empty">No posts on this day.</div></div>`;
  return `<div class="cal-day">${dp.map(({p,v})=>{const s=statusOf(p);return `
    <div class="day-row st-${s}" draggable="true" data-pid="${p.id}" data-ctx="${p.id}" style="border-left-color:${cc(p.category)}" data-route="edit/${p.id}">
      <div class="day-time">${v.time}</div>
      <div class="day-mid"><span class="tag" style="background:${cc(p.category)}">${p.category}</span>
        ${p.isThread?'<span class="badge-thread" style="margin-left:6px">THREAD</span>':''}
        <div class="day-title">${esc(p.title)}</div>
        <div class="day-content">${esc((p.content||'').slice(0,120))}</div></div>
      <span class="status-badge" style="background:${STATUS[s].color}">${STATUS[s].label}</span>
    </div>`;}).join('')}</div>`;
}

// ================= EDIT / NEW PAGE =================
let draft=null;
async function viewEdit(id){
  let p;
  if(id==null){ const me=ME?ME.username:''; const defCat=rosterDefaultCat(me)||(CATS.includes(ME&&ME.defaultCategory)?ME.defaultCategory:'BUILD');
    p={id:null,category:defCat,assignedTo:me,title:'New post',content:'',date:new Date().toISOString().slice(0,10),
    timeParis:'15:00',timeUTC:'13:00',isThread:false,posted:false,image:null}; setActiveNav('new'); crumb([{label:'Dashboard',route:'dashboard'},{label:'New post'}]); }
  else { p=allPosts.find(x=>x.id===id); if(!p) return route(); setActiveNav('');
    crumb([{label:'Dashboard',route:'dashboard'},{label:'All posts',route:'list'},{label:p.title||('Day '+(p.day||''))}]); }
  draft={...p};
  $('#view').innerHTML=`
   <div class="page-head"><div><h1>${id==null?'New post':'Edit post'}</h1>
     <div class="sub">${id==null?'Add a post to the calendar':`${p.date}${p.assignedTo?` · assigned to ${esc(p.assignedTo)}`:''}${p.createdBy?` · created by ${esc(p.createdBy)}`:''}`}</div></div></div>
   <div class="edit-grid">
     <div class="editor-card">
       <div class="field"><label>Title</label><input id="eTitle" value="${esc(draft.title)}"></div>
       <div class="field-row">
         <div class="field"><label>Assigned to</label>
           <select id="eAssign">
             <option value="">— Unassigned —</option>
             ${ROSTER.map(u=>`<option value="${esc(u.username)}" ${draft.assignedTo===u.username?'selected':''}>${esc(u.username)}${u.defaultCategory?' · '+u.defaultCategory:''}</option>`).join('')}
           </select>
           <div class="char-hint" id="eAssignHint"></div></div>
         <div class="field"><label>Category <button type="button" class="cat-info inline" data-info="${draft.category}" id="eCatInfo">ⓘ guide</button></label><select id="eCat">${CATS.map(c=>`<option ${c===draft.category?'selected':''}>${c}</option>`).join('')}</select></div>
       </div>
       <div class="field-row">
         <div class="field"><label>Date</label><input type="date" id="eDate" value="${draft.date}"></div>
         <div class="field"><label>Thread?</label><div class="inline-check"><input type="checkbox" id="eThread" ${draft.isThread?'checked':''}><span style="color:var(--ink)">Multi-tweet</span></div></div>
       </div>
       <div class="field-row">
         <div class="field"><label>Time (UTC) — single source</label><input type="time" id="eUTC" value="${draft.timeUTC}"></div>
         <div class="field"><label>Paris (auto)</label><input id="eParis" value="${draft.timeParis}" readonly class="readonly-field"></div>
         <div class="field"><label>&nbsp;</label><span></span></div>
       </div>
       <div class="field"><label>Content</label><textarea id="eContent">${esc(draft.content)}</textarea>
         <div class="char-hint"><span id="eChars">0</span> chars · separate thread tweets with <b>---</b> · paste a link to get a preview card</div></div>
       <div class="field"><label>Media guidance</label>
         <div class="media-note-row"><input id="eMediaNote" value="${esc(draft.mediaNote||'')}" placeholder="e.g. Add a screenshot, or text-only is fine"></div></div>
       <div class="field"><label id="mediaSecLabel">Media</label>
         <div id="mediaSection"></div>
       </div>
       <div class="field"><label>Action slot? <span class="char-hint" style="font-weight:400">(a team task, not a post to publish — the content above is shown as the action)</span></label>
         <div class="inline-check"><input type="checkbox" id="eIsCue" ${draft.isCue?'checked':''}><span style="color:var(--ink)">This slot is an ACTION</span></div></div>
       <div class="status-row">
         <span class="status-label">Status:</span>
         <div class="status-seg" id="eStatus">
           ${Object.entries(STATUS).map(([k,v])=>`<button type="button" data-st="${k}" class="${statusOf(draft)===k?'on':''}" style="--sc:${v.color}">${v.label}</button>`).join('')}
         </div>
       </div>
       <div class="edit-actions">
         ${id!=null?'<button class="btn-danger" id="eDelete">Delete</button>':''}
         <div class="spacer"></div>
         <button class="btn-ghost" data-route="${id==null?'dashboard':'list'}">Cancel</button>
         <button class="btn-primary" id="eSave">Save</button>
       </div>
     </div>
     <div class="preview-card">
       <div class="preview-head">${draft.isCue?'Action for this slot':'Live X preview'} <span class="preview-meta" id="pvMeta"></span></div>
       ${(!draft.isCue&&!draft.offPlatform&&draft.mediaNote)?`<div class="media-note-banner">📎 ${esc(draft.mediaNote)}</div>`:''}
       <div id="xPreview"></div>
     </div>
   </div>`;
  // migrate legacy single image -> media array
  if(!draft.media) draft.media = draft.image ? [{url:draft.image,type:'image'}] : [];
  if(!Array.isArray(draft.threadMedia)) draft.threadMedia = [];
  ['eTitle','eContent','eUTC','eCat'].forEach(i=>{ const el=$('#'+i); el.addEventListener('input',syncDraft); el.addEventListener('change',syncDraft); });
  $('#eThread').addEventListener('change',()=>{ syncDraft(); renderMediaSection(); });
  $('#eContent').addEventListener('input',()=>{ if(draft.isThread) renderMediaSection(); });
  $('#eDate').addEventListener('change',syncDraft);
  $('#eMediaNote').addEventListener('input',e=>{ draft.mediaNote=e.target.value; });
  $('#eCat').addEventListener('change',e=>{ const b=$('#eCatInfo'); if(b) b.dataset.info=e.target.value; });
  // Assigned-to: set author, and auto-fill the category to that user's default (still editable)
  function paintAssignHint(){ const h=$('#eAssignHint'); if(!h) return;
    const dc=rosterDefaultCat(draft.assignedTo);
    h.textContent = draft.assignedTo ? (dc?`Default category: ${dc}`:'No default category set for this user') : 'Pick who owns this post';
  }
  $('#eAssign').addEventListener('change',e=>{
    draft.assignedTo=e.target.value;
    const dc=rosterDefaultCat(draft.assignedTo);
    if(dc){ draft.category=dc; const cs=$('#eCat'); cs.value=dc; const b=$('#eCatInfo'); if(b) b.dataset.info=dc; }
    paintAssignHint(); syncDraft();
  });
  paintAssignHint();
  // action-slot toggle — when on, the post's content is shown as the action (no separate field)
  $('#eIsCue').addEventListener('change',e=>{ draft.isCue=e.target.checked; renderPreview(); });
  renderMediaSection();
  // download buttons inside the live preview (delegated, survives re-renders)
  $('#xPreview').addEventListener('click',async e=>{
    const one=e.target.closest('[data-dl]');
    if(one){ e.preventDefault(); e.stopPropagation(); downloadMedia(one.dataset.dl,one.dataset.dltype); return; }
    const all=e.target.closest('[data-dlall]');
    if(all){ e.preventDefault(); e.stopPropagation();
      const list = draft.isThread ? [].concat(...(draft.threadMedia||[])) : (draft.media||[]);
      for(const m of list){ await downloadMedia(m.url,m.type); await new Promise(r=>setTimeout(r,350)); }   // stagger so the browser allows each
    }
  });
  $('#eSave').onclick=()=>saveDraft(id);
  if($('#eDelete')) $('#eDelete').onclick=()=>delDraft(id);
  if(!draft.status) draft.status=statusOf(draft);
  $('#eStatus').querySelectorAll('[data-st]').forEach(b=>b.onclick=()=>{
    draft.status=b.dataset.st; draft.posted=(draft.status==='posted');
    $('#eStatus').querySelectorAll('[data-st]').forEach(x=>x.classList.toggle('on',x.dataset.st===draft.status));
  });
  syncDraft();
}
// thread tweets count (for per-tweet media zones)
function tweetCount(){ return draft.isThread ? Math.max(1, draft.content.split(/\n?---\n?/).map(t=>t.trim()).filter(Boolean).length) : 1; }
function getTweetMedia(i){ if(!draft.threadMedia[i]) draft.threadMedia[i]=[]; return draft.threadMedia[i]; }

// renders one upload zone per tweet (thread) or a single zone (single post)
function renderMediaSection(){
  const sec=$('#mediaSection'); if(!sec) return;
  $('#mediaSecLabel').textContent = draft.isThread ? 'Media per tweet' : 'Media (images or video)';
  if(draft.isThread){
    const n=tweetCount();
    let html='';
    for(let i=0;i<n;i++){
      const m=getTweetMedia(i);
      html+=`<div class="tweet-media-block">
        <div class="tmb-head">Tweet ${i+1}</div>
        <div class="media-zone" data-tzone="${i}">
          <button type="button" class="media-btn small" data-tadd="${i}">${ICON.image(15)} Add media to tweet ${i+1}</button>
          <div class="media-grid-edit" data-tlist="${i}"></div>
        </div></div>`;
    }
    sec.innerHTML=html;
    sec.querySelectorAll('[data-tadd]').forEach(b=>b.onclick=()=>pickFiles(files=>uploadToTweet(Number(b.dataset.tadd),files)));
    sec.querySelectorAll('[data-tzone]').forEach(z=>{
      const i=Number(z.dataset.tzone);
      ['dragover','dragenter'].forEach(ev=>z.addEventListener(ev,e=>{e.preventDefault();z.classList.add('drag');}));
      ['dragleave','drop'].forEach(ev=>z.addEventListener(ev,e=>{e.preventDefault();z.classList.remove('drag');}));
      z.addEventListener('drop',e=>{ if(e.dataTransfer.files.length) uploadToTweet(i,e.dataTransfer.files); });
    });
    renderAllTweetThumbs();
  } else {
    sec.innerHTML=`<div class="media-zone" id="mediaZone">
      <button type="button" class="media-btn" id="mediaBtn">${ICON.image(16)} Add image / video<span class="media-sub">or drag &amp; drop · up to 4</span></button>
      <div class="media-grid-edit" id="mediaList"></div></div>`;
    const zone=$('#mediaZone');
    $('#mediaBtn').onclick=()=>pickFiles(files=>uploadSingle(files));
    ['dragover','dragenter'].forEach(ev=>zone.addEventListener(ev,e=>{e.preventDefault();zone.classList.add('drag');}));
    ['dragleave','drop'].forEach(ev=>zone.addEventListener(ev,e=>{e.preventDefault();zone.classList.remove('drag');}));
    zone.addEventListener('drop',e=>{ if(e.dataTransfer.files.length) uploadSingle(e.dataTransfer.files); });
    renderMediaList();
  }
}
function pickFiles(cb){
  const inp=document.createElement('input'); inp.type='file'; inp.accept='image/*,video/*'; inp.multiple=true;
  inp.onchange=()=>{ if(inp.files.length) cb(inp.files); }; inp.click();
}
async function doUpload(files,room){
  const out=[];
  const chosen=[...files].slice(0,room);
  for(const f of chosen){
    const fd=new FormData();
    // Keep legacy key for backward compatibility with older single('file') servers.
    fd.append('file',f);
    const res=await fetch('/api/upload',{method:'POST',body:fd});
    const ct=(res.headers.get('content-type')||'').toLowerCase();
    const text=await res.text();
    let body={};
    if(text && ct.includes('application/json')){
      try{ body=JSON.parse(text); }catch{}
    }
    if(!res.ok){
      const reason = body.error || `upload_failed_${res.status}`;
      throw new Error(reason);
    }
    if(Array.isArray(body.media)) out.push(...body.media);
    else if(body.url) out.push({url:body.url,type:body.type||'image'});
  }
  return out;
}
async function uploadSingle(files){
  const room=4-draft.media.length; if(room<=0){ alert('Max 4 media per tweet.'); return; }
  try{
    const m=await doUpload(files,room); draft.media.push(...m); renderMediaList(); renderPreview();
  }catch(e){
    alert('Upload failed. Please try again.');
  }
}
async function uploadToTweet(i,files){
  const arr=getTweetMedia(i); const room=4-arr.length; if(room<=0){ alert('Max 4 media per tweet.'); return; }
  try{
    const m=await doUpload(files,room); arr.push(...m); renderAllTweetThumbs(); renderPreview();
  }catch(e){
    alert('Upload failed. Please try again.');
  }
}
function thumbHTML(m,attr){ return `<div class="media-thumb">${m.type==='video'?`<video src="${m.url}" muted></video><span class="media-vtag">▶</span>`:`<img src="${m.url}">`}<button class="media-dl" data-dl="${m.url}" data-dltype="${m.type}" title="Download ${m.type}">⤓</button><button class="media-x" ${attr}>×</button></div>`; }
// download a media file with a clean filename (fetch->blob so it saves, not navigates; sends the auth cookie)
async function downloadMedia(url,type){
  try{
    const r=await fetch(url,{credentials:'same-origin'});
    if(!r.ok) throw new Error('fetch failed');
    const blob=await r.blob();
    const ext=(url.split('.').pop()||'').split(/[?#]/)[0] || (type==='video'?'mp4':'png');
    const stamp=new Date().toISOString().slice(0,10).replace(/-/g,'');
    const prefix = String(APP_CFG.mediaFilenamePrefix || 'content').replace(/[^a-zA-Z0-9_-]/g,'') || 'content';
    const name=`${prefix}_${type}_${stamp}_${Math.floor(Math.random()*9000+1000)}.${ext}`;
    const a=document.createElement('a'); const obj=URL.createObjectURL(blob);
    a.href=obj; a.download=name; document.body.appendChild(a); a.click();
    a.remove(); setTimeout(()=>URL.revokeObjectURL(obj),4000);
  }catch{ window.open(url,'_blank'); }   // fallback: open in a new tab
}
function wireDownloads(el){ el.querySelectorAll('[data-dl]').forEach(b=>b.onclick=e=>{ e.preventDefault(); e.stopPropagation(); downloadMedia(b.dataset.dl,b.dataset.dltype); }); }
function renderMediaList(){
  const el=$('#mediaList'); if(!el) return;
  el.innerHTML=draft.media.map((m,i)=>thumbHTML(m,`data-rmmedia="${i}"`)).join('');
  el.querySelectorAll('[data-rmmedia]').forEach(b=>b.onclick=()=>{ draft.media.splice(Number(b.dataset.rmmedia),1); renderMediaList(); renderPreview(); });
  wireDownloads(el);
}
function renderAllTweetThumbs(){
  document.querySelectorAll('[data-tlist]').forEach(el=>{
    const i=Number(el.dataset.tlist); const arr=getTweetMedia(i);
    el.innerHTML=arr.map((m,j)=>thumbHTML(m,`data-rmt="${i}:${j}"`)).join('');
    el.querySelectorAll('[data-rmt]').forEach(b=>b.onclick=()=>{ const [ti,mi]=b.dataset.rmt.split(':').map(Number); draft.threadMedia[ti].splice(mi,1); renderAllTweetThumbs(); renderPreview(); });
    wireDownloads(el);
  });
}
function syncDraft(){
  draft.title=$('#eTitle').value; draft.content=$('#eContent').value; draft.category=$('#eCat').value;
  draft.date=$('#eDate').value; draft.isThread=$('#eThread').checked;
  // UTC is the single source of truth -> auto-derive Paris time (and flag a date roll-over)
  draft.timeUTC=$('#eUTC').value;
  const pl=parisLocal(draft.date,draft.timeUTC);
  draft.timeParis=pl.time;
  $('#eParis').value = pl.time + (pl.dayShift ? (pl.dayShift>0?' (+1d)':' (-1d)') : '');
  $('#eChars').textContent=draft.content.length;
  renderPreview();
}
// returns the Paris local {date,time,dayShift} for a UTC date+time
function parisLocal(dateIso, utcTime){
  if(!/^\d{1,2}:\d{2}$/.test(utcTime||'')||!dateIso) return {date:dateIso,time:utcTime||'',dayShift:0};
  const dt=new Date(`${dateIso}T${utcTime.length===5?utcTime:'0'+utcTime}:00Z`);
  const pStr=dt.toLocaleString('en-CA',{timeZone:'Europe/Paris',hour12:false,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});
  // en-CA -> "2026-06-26, 15:00"
  const [pd,pt]=pStr.split(', ');
  const dayShift = pd>dateIso?1:(pd<dateIso?-1:0);
  return {date:pd,time:pt,dayShift};
}
// ---- OG link card cache + debounce ----
const ogCache={}; let ogTimer=null;
const URL_RE=/(https?:\/\/[^\s]+)/;
function firstUrl(text){ const m=text.match(URL_RE); return m?m[0].replace(/[.,)]+$/,''):null; }
function highlight(t){
  return esc(t)
    .replace(/(https?:\/\/[^\s]+)/g,'<span class="hl">$1</span>')
    .replace(/(^|\s)(@\w+)/g,'$1<span class="hl">$2</span>')
    .replace(/(^|\s)(#\w+)/g,'$1<span class="hl">$2</span>');
}
// X media grid: 1=full, 2=side by side, 3=one big + two, 4=2x2
function mediaGridHTML(media){
  if(!media||!media.length) return '';
  const dl=m=>`<button class="xpm-dl" data-dl="${m.url}" data-dltype="${m.type}" title="Download ${m.type}">⤓</button>`;
  const item=m=> m.type==='video'
    ? `<div class="xpm-cell"><video src="${m.url}" controls muted playsinline></video><span class="xpm-play">▶</span>${dl(m)}</div>`
    : `<div class="xpm-cell"><img src="${m.url}">${dl(m)}</div>`;
  const n=media.length;
  let cls='g1';
  if(n===2) cls='g2'; else if(n===3) cls='g3'; else if(n>=4) cls='g4';
  const all = n>1 ? `<button class="xpm-dlall" data-dlall="1" title="Download all ${n} images">⤓ Download all (${n})</button>` : '';
  return `<div class="xpm-grid ${cls}">${media.slice(0,4).map(item).join('')}</div>${all}`;
}
function ogCardHTML(og){
  if(!og) return '';
  return `<a class="xp-og" href="${og.url}" target="_blank" rel="noopener">
    ${og.image?`<div class="xp-og-img" style="background-image:url('${og.image.replace(/'/g,'')}')"></div>`:''}
    <div class="xp-og-body"><div class="xp-og-dom">${esc(og.domain||'')}</div>
      <div class="xp-og-title">${esc(og.title||og.url)}</div>
      ${og.description?`<div class="xp-og-desc">${esc(og.description)}</div>`:''}</div></a>`;
}
function renderPreview(){
  $('#pvMeta').textContent = `${draft.timeParis} Paris / ${draft.timeUTC} UTC`;
  if(draft.isCue){
    $('#xPreview').innerHTML = `<div class="action-card">
      <div class="action-ic">⚡</div>
      <div class="action-title">This slot is an ACTION, not a post</div>
      <div class="action-body">${esc(draft.content||draft.cue||'')}</div>
      <div class="action-foot">Nothing to copy-paste here, just do the action at ${draft.timeParis} Paris / ${draft.timeUTC} UTC.</div>
    </div>`;
    return;
  }
  const tweets = draft.isThread ? draft.content.split(/\n?---\n?/).map(t=>t.trim()).filter(Boolean) : [draft.content];
  const acts = i => `<div class="xp-actions"><span>💬 ${24+i*3}</span><span>♻ ${12+i}</span><span>♡ ${90+i*7}</span><span>📊 ${(3+i)}K</span></div>`;

  $('#xPreview').innerHTML = `<div class="x-card">${tweets.map((t,i)=>{
    const last = i===tweets.length-1;
    // per-tweet media: threads use threadMedia[i], single posts use draft.media on tweet 0
    const tm = draft.isThread ? (draft.threadMedia[i]||[]) : (i===0?(draft.media||[]):[]);
    const hasMedia = tm.length>0;
    const url = firstUrl(t);
    const showOg = url && !hasMedia;   // X shows media OR a link card, not both
    const og = showOg ? ogCache[url] : null;
    return `<div class="xp-tweet">
      <div class="xp-left"><div class="xp-av">${esc(APP_CFG.appSymbol)}</div>${(draft.isThread&&!last)?'<div class="xp-thread-line"></div>':''}</div>
      <div class="xp-body">
        <div class="xp-row1"><span class="xp-name">${esc(APP_CFG.appName)}</span><span class="xp-verified">${verifiedSVG()}</span>
          <span class="xp-handle">${esc(APP_CFG.appHandle)}</span>${i===0?`<span class="xp-dot">·</span><span class="xp-handle">${draft.timeParis||'15:00'}</span>`:''}</div>
        <div class="xp-text">${highlight(t)||'<span style="color:#71767b">Start typing…</span>'}</div>
        ${hasMedia?mediaGridHTML(tm):''}
        ${showOg?(og?ogCardHTML(og):`<div class="xp-og loading"><div class="xp-og-body"><div class="xp-og-dom">${esc((url.match(/\/\/([^\/]+)/)||[])[1]||'')}</div><div class="xp-og-title">Loading link preview…</div></div></div>`):''}
        ${acts(i)}
      </div></div>`;
  }).join('')}
    ${tweets.length>1?`<div class="xp-thread-count">${ICON.thread(14)} ${tweets.length}-tweet thread · ${draft.timeParis} Paris / ${draft.timeUTC} UTC</div>`:`<div class="xp-foot">${draft.timeParis} Paris · ${draft.timeUTC} UTC</div>`}
  </div>`;

  // fetch any missing OG cards (debounced), then re-render
  const urls=[...new Set(tweets.map(firstUrl).filter(Boolean))].filter(u=>!(draft.media&&draft.media.length&&tweets[0].includes(u)));
  const missing=urls.filter(u=>!(u in ogCache));
  if(missing.length){
    clearTimeout(ogTimer);
    ogTimer=setTimeout(async()=>{
      for(const u of missing){
        try{ ogCache[u]=await (await fetch('/api/og?url='+encodeURIComponent(u))).json(); }
        catch{ ogCache[u]={url:u,title:u,domain:''}; }
      }
      renderPreview();
    },650);
  }
}
function verifiedSVG(){ return '<svg viewBox="0 0 22 22" width="16" height="16" style="vertical-align:-3px"><path fill="#1d9bf0" d="M20.396 11c-.018-.646-.215-1.275-.57-1.816-.354-.54-.852-.972-1.438-1.246.223-.607.27-1.264.14-1.897-.131-.634-.437-1.218-.882-1.687-.47-.445-1.053-.75-1.687-.882-.633-.13-1.29-.083-1.897.14-.273-.587-.704-1.086-1.245-1.44S11.647 1.62 11 1.604c-.646.017-1.273.213-1.813.568s-.969.854-1.24 1.44c-.608-.223-1.267-.272-1.902-.14-.635.13-1.22.436-1.69.882-.445.47-.749 1.055-.878 1.688-.13.633-.08 1.29.144 1.896-.587.274-1.087.705-1.443 1.245-.356.54-.555 1.17-.574 1.817.02.647.218 1.276.574 1.817.356.54.856.972 1.443 1.245-.224.606-.274 1.263-.144 1.896.13.634.433 1.218.877 1.688.47.443 1.054.747 1.687.878.633.132 1.29.084 1.897-.136.274.586.705 1.084 1.246 1.439.54.354 1.17.551 1.816.569.647-.016 1.276-.213 1.817-.567s.972-.854 1.245-1.44c.604.239 1.266.296 1.903.164.636-.132 1.22-.447 1.68-.907.46-.46.776-1.044.908-1.681s.075-1.299-.165-1.903c.586-.274 1.084-.705 1.439-1.246.354-.54.551-1.17.569-1.816zM9.662 14.85l-3.429-3.428 1.293-1.302 2.072 2.072 4.4-4.794 1.347 1.246z"></path></svg>'; }
// ---- clean inline SVG icon set (Feather-style, stroke=currentColor so they inherit button color) ----
function _svg(inner,w){ return `<svg class="ico" viewBox="0 0 24 24" width="${w||16}" height="${w||16}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`; }
const ICON={
  check:   p=>_svg('<polyline points="20 6 9 17 4 12"/>',p),
  undo:    p=>_svg('<polyline points="9 14 4 9 9 4"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/>',p),
  trash:   p=>_svg('<polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>',p),
  thread:  p=>_svg('<circle cx="6" cy="6" r="2.2"/><circle cx="6" cy="18" r="2.2"/><path d="M6 8.2v7.6"/><path d="M8.4 6H17a2 2 0 0 1 2 2v3.5"/><path d="M8.4 18H14"/>',p),
  image:   p=>_svg('<rect x="3" y="3" width="18" height="18" rx="2.4"/><circle cx="8.5" cy="8.5" r="1.6"/><path d="M21 15l-5-5L5 21"/>',p),
  bolt:    p=>_svg('<polygon points="13 2 4 14 11 14 11 22 20 10 13 10 13 2"/>',p),
  copy:    p=>_svg('<rect x="9" y="9" width="12" height="12" rx="2.2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',p),
  edit:    p=>_svg('<path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4z"/>',p),
};
// enforce allowed punctuation: . , - : ? ! " ( ) ' + emoji # @ / (arrows->colon, smart->plain)
function sanitizePunct(text){
  text=(text||'').replace(/[’‘]/g,"'").replace(/[“”]/g,'"').replace(/[—–]/g,'-').replace(/…/g,'...').replace(/[→➜»]/g,':');
  const ALLOWED=new Set(".,-:?!\"()'#@/");
  const isEmoji=ch=>{const o=ch.codePointAt(0);return (o>=0x1F000&&o<=0x1FAFF)||(o>=0x2600&&o<=0x27BF)||o===0x2B50||o===0x2B55||(o>=0x1F1E6&&o<=0x1F1FF)||o===0xFE0F||o===0x200D;};
  let out='';
  for(const ch of text){ if(/[\p{L}\p{N}]/u.test(ch)||/\s/.test(ch)||ALLOWED.has(ch)||isEmoji(ch)) out+=ch; }
  return out.replace(/ +([.,!?:])/g,'$1').replace(/::+/g,':');
}
async function saveDraft(id){
  draft.content=sanitizePunct(draft.content);
  // UTC is the source of truth; derive clean Paris time for storage/back-compat
  const parisClean=parisLocal(draft.date,draft.timeUTC).time;
  const status=draft.status||'scheduled';
  const body={title:draft.title,content:draft.content,category:draft.category,date:draft.date,
    timeParis:parisClean,timeUTC:draft.timeUTC,isThread:draft.isThread,status,posted:(status==='posted'),
    assignedTo:draft.assignedTo||'',
    isCue:!!draft.isCue, cue:draft.cue||'',
    media:draft.media||[], threadMedia:draft.threadMedia||[], mediaNote:draft.mediaNote||'',
    image:(draft.media&&draft.media[0]&&draft.media[0].type==='image')?draft.media[0].url:null};
  if(id==null) await fetch('/api/posts',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  else await fetch('/api/posts/'+id,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  await renderSidebar(); location.hash='#list';
}
async function delDraft(id){
  if(!await confirmDialog({title:'Delete this post?',message:'It will be hidden from the calendar and reminders. You can restore it from analytics history.',confirmLabel:'Delete',icon:'🗑'})) return;
  const r=await fetch('/api/posts/'+id,{method:'DELETE'});
  if(!r.ok){ toast('Delete failed','err'); return; }
  await renderSidebar();
  location.hash='#list';
}

// ---- elegant confirm dialog (Promise-based; replaces window.confirm) ----
// lightweight toast notification (bottom-center, auto-dismiss)
let _toastT=null;
function toast(msg,kind='ok'){
  let t=document.getElementById('toast');
  if(!t){ t=document.createElement('div'); t.id='toast'; document.body.appendChild(t); }
  t.className='toast show '+kind; t.textContent=msg;
  clearTimeout(_toastT); _toastT=setTimeout(()=>t.classList.remove('show'),2200);
}
function confirmDialog({title='Are you sure?',message='',confirmLabel='Confirm',icon='⚠️',danger=true}={}){
  return new Promise(resolve=>{
    const m=$('#confirmModal');
    $('#confirmIcon').textContent=icon;
    $('#confirmTitle').textContent=title;
    $('#confirmMsg').textContent=message;
    const ok=$('#confirmOk'), cancel=$('#confirmCancel');
    ok.textContent=confirmLabel; ok.className=danger?'btn-danger':'btn-primary';
    m.classList.add('open');
    const close=v=>{ m.classList.remove('open'); ok.onclick=cancel.onclick=m.onclick=null; document.removeEventListener('keydown',onKey); resolve(v); };
    const onKey=e=>{ if(e.key==='Escape') close(false); if(e.key==='Enter') close(true); };
    ok.onclick=()=>close(true);
    cancel.onclick=()=>close(false);
    m.onclick=e=>{ if(e.target===m) close(false); };
    document.addEventListener('keydown',onKey);
    setTimeout(()=>ok.focus(),30);
  });
}

// ---- category info modal ----
function showInfo(cat){
  const info=CAT_INFO[cat]; if(!info) return;
  $('#infoCard').innerHTML=`
    <div class="info-head"><span class="tag" style="background:${cc(cat)}">${cat}</span>
      <h3>${cat} post — the playbook</h3><button class="info-close" id="infoClose">×</button></div>
    <div class="info-sec"><div class="info-k">What it is</div><div class="info-v">${esc(info.what)}</div></div>
    <div class="info-sec"><div class="info-k">📎 Media</div><div class="info-v">${esc(info.media)}</div></div>
    <div class="info-sec"><div class="info-k">⏰ Best time to post</div><div class="info-v">${esc(info.time)}</div></div>
    <div class="info-sec"><div class="info-k">✍️ 3 examples</div>
      <ul class="info-ex">${info.ex.map(e=>`<li>${esc(e)}</li>`).join('')}</ul></div>`;
  $('#infoModal').classList.add('open');
  $('#infoClose').onclick=()=>$('#infoModal').classList.remove('open');
}
$('#infoModal').onclick=e=>{ if(e.target.id==='infoModal') $('#infoModal').classList.remove('open'); };

// ---- TZ toggle ----
function paintTZ(){ document.querySelectorAll('#tzSwitch button').forEach(b=>b.classList.toggle('on',b.dataset.tz===displayTZ)); }
document.addEventListener('click',e=>{
  const tz=e.target.closest('[data-tz]'); if(tz){
    if(!TZ_INDEX[tz.dataset.tz]) return;
    displayTZ=tz.dataset.tz;
    localStorage.setItem('displayTZ',displayTZ);
    paintTZ();
    route();
  }
});

// ---- global click delegation ----
document.addEventListener('click',async e=>{
  if(e.target.closest('[data-tz]')) return;
  // auto-cancel any open inline delete-confirm when clicking elsewhere
  const openConfirm=document.querySelector('.pt-actions.confirming');
  if(openConfirm && !openConfirm.contains(e.target)){
    const onListNow=/^#(list|threads)\b/.test(location.hash||'');
    if(onListNow&&viewList._render) viewList._render(); // repaint restores the trash button
    // fall through so the click still does its thing
  }
  const inf=e.target.closest('[data-info]');
  if(inf){ e.preventDefault(); e.stopPropagation(); showInfo(inf.dataset.info); return; }
  // row checkbox toggle (list multi-select)
  const chk=e.target.closest('.rowchk');
  if(chk){ e.stopPropagation(); const id=Number(chk.dataset.pid);
    if(chk.checked) listSel.add(id); else listSel.delete(id);
    const tr=chk.closest('tr'); if(tr) tr.classList.toggle('sel',chk.checked);
    paintBulk(); paintSelectAll(); return; }
  // are we on the list/threads page? (decides whether to re-render in place or full route)
  const onList=/^#(list|threads)\b/.test(location.hash||'');
  const refresh=async()=>{ await fetchAll(); await renderSidebar(); if(onList&&viewList._render) viewList._render(); else route(); };
  // per-row delete — elegant inline TWO-STEP (no modal, no native prompt)
  const del=e.target.closest('[data-del]');
  if(del){ e.preventDefault(); e.stopPropagation();
    const actions=del.closest('.pt-actions'); const id=del.dataset.del;
    if(!actions) return;
    // step 1: morph the action cell into a confirm/cancel pair
    actions.classList.add('confirming');
    actions.innerHTML=`<span class="del-confirm">
        <span class="del-q">Delete?</span>
        <button class="rowbtn del-yes" data-delyes="${id}" title="Confirm delete">${ICON.check()}</button>
        <button class="rowbtn del-no" title="Cancel">${_svg('<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>')}</button>
      </span>`;
    return; }
  // step 2a: cancel inline delete
  const delno=e.target.closest('.del-no');
  if(delno){ e.preventDefault(); e.stopPropagation();
    if(onList&&viewList._render) viewList._render(); return; }
  // step 2b: confirm inline delete
  const delyes=e.target.closest('[data-delyes]');
  if(delyes){ e.preventDefault(); e.stopPropagation();
    const id=delyes.dataset.delyes; const tr=delyes.closest('tr');
    if(tr) tr.classList.add('row-removing');
    const r=await fetch('/api/posts/'+id,{method:'DELETE'});
    if(!r.ok){
      if(tr) tr.classList.remove('row-removing');
      toast('Delete failed','err');
      return;
    }
    listSel.delete(Number(id)); setTimeout(refresh,180); return; }
  // mark-posted (must be checked BEFORE data-route, since the button lives inside a clickable card)
  const done=e.target.closest('[data-done]');
  if(done){ e.preventDefault(); e.stopPropagation();
    await fetch('/api/posts/'+done.dataset.done,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({status:'posted',posted:true})});
    await refresh(); return; }
  const undo=e.target.closest('[data-undo]');
  if(undo){ e.preventDefault(); e.stopPropagation();
    await fetch('/api/posts/'+undo.dataset.undo,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({status:'scheduled',posted:false})});
    await refresh(); return; }
  const r=e.target.closest('[data-route]');
  if(r){
    const dest=r.dataset.route;
    if(dest){
      const isAdminRoute = dest==='analytics' || dest==='users' || dest==='user/new' || dest.startsWith('user/edit/');
      if(isAdminRoute && !isAdmin()){
        closeDrawer();
        return;
      }
      location.hash='#'+dest;
      closeDrawer();
    }
    return;
  }
});

// ---- mobile drawer ----
function openDrawer(){ $('#sidebar').classList.add('open'); $('#sidebarOverlay').classList.add('show'); }
function closeDrawer(){ const s=$('#sidebar'); if(s) s.classList.remove('open'); const o=$('#sidebarOverlay'); if(o) o.classList.remove('show'); }
$('#hamburger') && ($('#hamburger').onclick=openDrawer);
$('#sidebarOverlay') && ($('#sidebarOverlay').onclick=closeDrawer);

// init
// honor a ?goto=edit/5 deep link (from Pushover reminders) -> convert to a hash route, clean the URL
(function(){ const m=new URLSearchParams(location.search).get('goto');
  if(m && /^[a-z0-9/_-]+$/i.test(m)){ history.replaceState(null,'','/'); location.hash='#'+m; }
})();
(async()=>{ await loadMe(); if(!ME) return; await loadRoster(); await fetchAll(); await renderSidebar(); renderTZSwitch(); paintTZ(); tickClock(); route(); })();
