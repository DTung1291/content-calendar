const express = require('express');
const cookieParser = require('cookie-parser');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const Database = require('better-sqlite3');
const speakeasy = require('speakeasy');
const QRCode = require('qrcode');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const app = express();
const APP_NAME = process.env.APP_NAME || 'Global Content Calendar';
const APP_SUBTITLE = process.env.APP_SUBTITLE || 'Content Calendar';
const APP_SYMBOL = process.env.APP_SYMBOL || 'X';
const APP_ISSUER = process.env.APP_ISSUER || APP_NAME;
const APP_HANDLE = process.env.APP_HANDLE || '@globalcalendar';
const DASHBOARD_SUBTITLE = process.env.DASHBOARD_SUBTITLE || `Your next moves on ${APP_HANDLE}`;
const AUTH_FOOTER_LINE1 = process.env.AUTH_FOOTER_LINE1 || 'Secure area · sessions last 90 days';
const AUTH_FOOTER_LINE2 = process.env.AUTH_FOOTER_LINE2 || '2FA required via Authenticator app';
const MEDIA_FILENAME_PREFIX = process.env.MEDIA_FILENAME_PREFIX || 'content';
const SYNC_COOKIE_PATH = process.env.SYNC_COOKIE_PATH || '/tmp/content-calendar.cookies';
const PORT = Number(process.env.PORT || 4173);
const PORT_FALLBACK_TRIES = Math.max(0, Number(process.env.PORT_FALLBACK_TRIES || 30));
const SESSION_COOKIE_NAME = process.env.SESSION_COOKIE_NAME || 'cc_session';
const SESSION_SECURE = String(process.env.SESSION_SECURE || 'false').toLowerCase() === 'true';
const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const DB_PATH = path.join(DATA_DIR, 'calendar.db');
const UPLOADS_DIR = path.join(ROOT, 'uploads');
const AUTH_TTL_SEC = 60 * 60 * 24 * 90;

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');

function hashPassword(password) {
  return crypto.createHash('sha256').update(String(password)).digest('hex');
}

function nowIso() {
  return new Date().toISOString();
}

function randomToken() {
  return crypto.randomBytes(24).toString('hex');
}

function isValidOtpFormat(token) {
  return /^\d{6}$/.test(String(token || '').trim());
}

function verifyTotp(token, base32Secret) {
  return speakeasy.totp.verify({
    secret: String(base32Secret || ''),
    encoding: 'base32',
    token: String(token || '').trim(),
    window: 1,
    step: 30
  });
}

function createRateLimiter({ windowMs, maxAttempts, keyOf }) {
  const bucket = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const key = String(keyOf(req) || req.ip || 'anon');
    const row = bucket.get(key);
    if (!row || now > row.resetAt) {
      bucket.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (row.count >= maxAttempts) {
      const retryAfterSec = Math.max(1, Math.ceil((row.resetAt - now) / 1000));
      res.set('Retry-After', String(retryAfterSec));
      return res.status(429).json({ error: 'rate_limited', retryAfter: retryAfterSec });
    }
    row.count += 1;
    return next();
  };
}

const loginLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  maxAttempts: 12,
  keyOf: (req) => {
    const username = String((req.body && req.body.username) || '').trim().toLowerCase();
    return `login:${req.ip}:${username || 'unknown'}`;
  }
});

const confirm2faLimiter = createRateLimiter({
  windowMs: 5 * 60 * 1000,
  maxAttempts: 15,
  keyOf: (req) => `2fa-confirm:${req.ip}:${req.auth?.user?.id || 'anon'}`
});

function readSeedPosts() {
  try {
    const seedPath = path.join(ROOT, 'seed.production.js');
    if (!fs.existsSync(seedPath)) return [];
    const raw = fs.readFileSync(seedPath, 'utf8');
    const cleaned = raw
      .replace(/^\s*window\.__OY_PROD_SEED\s*=\s*/m, '')
      .replace(/;\s*$/, '');
    const parsed = JSON.parse(cleaned);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function initDb() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'cm',
      defaultCategory TEXT,
      twoFASecret TEXT,
      twoFAEnabled INTEGER NOT NULL DEFAULT 1,
      mustChangePassword INTEGER NOT NULL DEFAULT 0,
      createdAt TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      userId INTEGER NOT NULL,
      pending2fa INTEGER NOT NULL DEFAULT 0,
      createdAt TEXT NOT NULL,
      expiresAt TEXT NOT NULL,
      FOREIGN KEY(userId) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      day INTEGER,
      week INTEGER,
      dow TEXT,
      date TEXT,
      category TEXT,
      title TEXT,
      content TEXT,
      image TEXT,
      media TEXT,
      threadMedia TEXT,
      timeParis TEXT,
      timeUTC TEXT,
      slotLabel TEXT,
      posted INTEGER NOT NULL DEFAULT 0,
      isThread INTEGER NOT NULL DEFAULT 0,
      isCue INTEGER NOT NULL DEFAULT 0,
      offPlatform INTEGER NOT NULL DEFAULT 0,
      cue TEXT,
      mediaNote TEXT,
      status TEXT,
      assignedTo TEXT,
      createdBy TEXT,
      createdAt TEXT NOT NULL,
      is_deleted INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      ts TEXT NOT NULL,
      user TEXT NOT NULL,
      action TEXT NOT NULL,
      target TEXT,
      meta TEXT,
      device TEXT,
      ip TEXT
    );
  `);

  const userCols = db.prepare(`PRAGMA table_info(users)`).all().map((c) => c.name);
  if (!userCols.includes('twoFASecret')) {
    db.exec('ALTER TABLE users ADD COLUMN twoFASecret TEXT');
  }

  const userCount = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
  if (userCount === 0) {
    const ins = db.prepare(
      'INSERT INTO users (username,password_hash,role,defaultCategory,twoFASecret,twoFAEnabled,mustChangePassword,createdAt) VALUES (?,?,?,?,?,?,?,?)'
    );
    ins.run('dTung', hashPassword('Zxcv12345@@'), 'admin', 'BUILD', null, 0, 0, nowIso());
    ins.run('editor1', hashPassword('editor123'), 'cm', 'COMMUNITY', null, 0, 0, nowIso());
  }

  db.prepare("UPDATE users SET twoFAEnabled = 0 WHERE twoFAEnabled = 1 AND (twoFASecret IS NULL OR twoFASecret = '')").run();

  const postCount = db.prepare('SELECT COUNT(*) AS n FROM posts').get().n;
  if (postCount === 0) {
    const seed = readSeedPosts();
    if (seed.length) {
      const ins = db.prepare(`
        INSERT INTO posts
        (id,day,week,dow,date,category,title,content,image,media,threadMedia,timeParis,timeUTC,slotLabel,posted,isThread,isCue,offPlatform,cue,mediaNote,status,assignedTo,createdBy,createdAt,is_deleted)
        VALUES
        (@id,@day,@week,@dow,@date,@category,@title,@content,@image,@media,@threadMedia,@timeParis,@timeUTC,@slotLabel,@posted,@isThread,@isCue,@offPlatform,@cue,@mediaNote,@status,@assignedTo,@createdBy,@createdAt,@is_deleted)
      `);
      const tx = db.transaction((rows) => {
        for (const p of rows) {
          ins.run({
            id: Number(p.id) || undefined,
            day: p.day || null,
            week: p.week || null,
            dow: p.dow || '',
            date: p.date || '',
            category: p.category || 'LIGHT',
            title: p.title || 'Untitled',
            content: p.content || '',
            image: p.image || null,
            media: JSON.stringify(Array.isArray(p.media) ? p.media : []),
            threadMedia: JSON.stringify(Array.isArray(p.threadMedia) ? p.threadMedia : []),
            timeParis: p.timeParis || '',
            timeUTC: p.timeUTC || p.timeParis || '',
            slotLabel: p.slotLabel || '',
            posted: p.posted || p.status === 'posted' ? 1 : 0,
            isThread: p.isThread ? 1 : 0,
            isCue: p.isCue ? 1 : 0,
            offPlatform: p.offPlatform ? 1 : 0,
            cue: p.cue || '',
            mediaNote: p.mediaNote || '',
            status: p.status || (p.posted ? 'posted' : 'scheduled'),
            assignedTo: p.assignedTo || '',
            createdBy: p.createdBy || 'seed',
            createdAt: p.createdAt || nowIso(),
            is_deleted: 0
          });
        }
      });
      tx(seed);
    }
  }
}

initDb();

function userPublic(u) {
  return {
    id: u.id,
    username: u.username,
    role: u.role,
    defaultCategory: u.defaultCategory,
    twoFAEnabled: !!u.twoFAEnabled,
    mustChangePassword: !!u.mustChangePassword,
    createdAt: u.createdAt
  };
}

function parseJson(value, fallback) {
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

function postFromRow(r) {
  return {
    id: r.id,
    day: r.day,
    week: r.week,
    dow: r.dow,
    date: r.date,
    category: r.category,
    title: r.title,
    content: r.content,
    image: r.image,
    media: parseJson(r.media || '[]', []),
    threadMedia: parseJson(r.threadMedia || '[]', []),
    timeParis: r.timeParis,
    timeUTC: r.timeUTC,
    slotLabel: r.slotLabel,
    posted: !!r.posted,
    isThread: !!r.isThread,
    isCue: !!r.isCue,
    offPlatform: !!r.offPlatform,
    cue: r.cue,
    mediaNote: r.mediaNote,
    status: r.status || (r.posted ? 'posted' : 'scheduled'),
    assignedTo: r.assignedTo || '',
    createdBy: r.createdBy || '',
    createdAt: r.createdAt
  };
}

function setSessionCookie(res, token) {
  res.cookie(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: SESSION_SECURE,
    maxAge: AUTH_TTL_SEC * 1000,
    path: '/'
  });
}

function clearSessionCookie(res) {
  res.clearCookie(SESSION_COOKIE_NAME, { path: '/' });
}

function createSession(userId, pending2fa) {
  const token = randomToken();
  const createdAt = nowIso();
  const expiresAt = new Date(Date.now() + AUTH_TTL_SEC * 1000).toISOString();
  db.prepare('INSERT INTO sessions (token,userId,pending2fa,createdAt,expiresAt) VALUES (?,?,?,?,?)')
    .run(token, userId, pending2fa ? 1 : 0, createdAt, expiresAt);
  return token;
}

function getSession(req) {
  const token = req.cookies && req.cookies[SESSION_COOKIE_NAME];
  if (!token) return null;
  const row = db.prepare(`
    SELECT s.token,s.userId,s.pending2fa,s.expiresAt,u.id as uid,u.username,u.role,u.defaultCategory,u.twoFAEnabled,u.mustChangePassword,u.createdAt
    FROM sessions s
    JOIN users u ON u.id = s.userId
    WHERE s.token = ?
  `).get(token);
  if (!row) return null;
  if (new Date(row.expiresAt).getTime() < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }
  return {
    token: row.token,
    pending2fa: !!row.pending2fa,
    user: userPublic({
      id: row.uid,
      username: row.username,
      role: row.role,
      defaultCategory: row.defaultCategory,
      twoFAEnabled: row.twoFAEnabled,
      mustChangePassword: row.mustChangePassword,
      createdAt: row.createdAt
    })
  };
}


function recordEvent(user, action, target, meta, req) {
  db.prepare('INSERT INTO events (ts,user,action,target,meta,device,ip) VALUES (?,?,?,?,?,?,?)')
    .run(
      nowIso(),
      user || 'system',
      action,
      target || '',
      JSON.stringify(meta || {}),
      req.headers['user-agent'] || 'unknown',
      req.ip || ''
    );
}

function authRequired(req, res, next) {
  const sess = getSession(req);
  if (!sess || sess.pending2fa) return res.status(401).json({ error: 'unauthorized' });
  req.auth = sess;
  next();
}

function adminRequired(req, res, next) {
  if (!req.auth || req.auth.user.role !== 'admin') return res.status(403).json({ error: 'forbidden' });
  next();
}

app.use(express.json({ limit: '4mb' }));
app.use(cookieParser());
app.use('/uploads', express.static(UPLOADS_DIR));

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `m_${Date.now()}_${Math.floor(Math.random() * 1000000)}_${safe}`);
  }
});
const upload = multer({ storage });

app.post('/api/login', loginLimiter, (req, res) => {
  const { username, password, token } = req.body || {};
  const user = db.prepare('SELECT * FROM users WHERE username = ?').get(String(username || '').trim());
  if (!user || user.password_hash !== hashPassword(password || '')) {
    recordEvent(String(username || ''), 'login_failed', 'session', { reason: 'bad_credentials' }, req);
    return res.status(401).json({ error: 'bad_credentials' });
  }

  if (user.twoFAEnabled && !user.twoFASecret) {
    db.prepare('UPDATE users SET twoFAEnabled = 0 WHERE id = ?').run(user.id);
    user.twoFAEnabled = 0;
  }

  if (user.twoFAEnabled && !token) {
    const st = createSession(user.id, true);
    setSessionCookie(res, st);
    return res.json({ step: '2fa' });
  }

  if (user.twoFAEnabled && token) {
    if (!isValidOtpFormat(token)) {
      recordEvent(user.username, 'login_failed', 'session', { reason: 'bad_2fa' }, req);
      return res.status(401).json({ error: 'bad_2fa' });
    }
    const ok = verifyTotp(token, user.twoFASecret);
    if (!ok) {
      recordEvent(user.username, 'login_failed', 'session', { reason: 'bad_2fa' }, req);
      return res.status(401).json({ error: 'bad_2fa' });
    }
  }

  const st = createSession(user.id, false);
  setSessionCookie(res, st);
  recordEvent(user.username, 'login', 'session', {}, req);
  return res.json({ ok: true, needsPassword: !!user.mustChangePassword, needs2FA: !user.twoFAEnabled, user: userPublic(user) });
});

app.get('/api/me', (req, res) => {
  const sess = getSession(req);
  if (!sess || sess.pending2fa) return res.json({ authed: false });
  return res.json({ authed: true, user: sess.user, needsPassword: !!sess.user.mustChangePassword, needs2FA: !sess.user.twoFAEnabled });
});

app.post('/api/logout', (req, res) => {
  const sess = getSession(req);
  if (sess) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(sess.token);
    recordEvent(sess.user.username, 'logout', 'session', {}, req);
  }
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.post('/api/set-password', authRequired, (req, res) => {
  const { newPassword } = req.body || {};
  if (!newPassword || String(newPassword).length < 8) {
    return res.status(400).json({ error: 'weak_password' });
  }
  db.prepare('UPDATE users SET password_hash = ?, mustChangePassword = 0 WHERE id = ?')
    .run(hashPassword(newPassword), req.auth.user.id);
  recordEvent(req.auth.user.username, 'password_set', `user:${req.auth.user.username}`, {}, req);
  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.auth.user.id);
  res.json({ ok: true, needs2FA: !updated.twoFAEnabled });
});

app.post('/api/2fa/start', authRequired, async (req, res) => {
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.auth.user.id);
  if (!user) return res.status(404).json({ error: 'not_found' });

  let secret = user.twoFASecret;
  if (!secret) {
    secret = speakeasy.generateSecret({ length: 20 }).base32;
    db.prepare('UPDATE users SET twoFASecret = ? WHERE id = ?').run(secret, user.id);
  }

  const issuer = APP_ISSUER;
  const otpauth = speakeasy.otpauthURL({
    secret,
    encoding: 'base32',
    label: user.username,
    issuer,
    algorithm: 'sha1',
    digits: 6,
    period: 30
  });
  const qr = await QRCode.toDataURL(otpauth, { margin: 1, width: 220 });
  const isProd = process.env.NODE_ENV === 'production';
  if (isProd) {
    return res.json({ ok: true, qr });
  }
  return res.json({ ok: true, qr, secret, otpauth });
});

app.post('/api/2fa/confirm', authRequired, confirm2faLimiter, (req, res) => {
  const { token } = req.body || {};
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.auth.user.id);
  if (!user || !user.twoFASecret) return res.status(400).json({ error: '2fa_not_started' });
  if (!isValidOtpFormat(token)) return res.status(401).json({ error: 'bad_2fa' });
  const ok = verifyTotp(token, user.twoFASecret);
  if (!ok) return res.status(401).json({ error: 'bad_2fa' });
  db.prepare('UPDATE users SET twoFAEnabled = 1 WHERE id = ?').run(req.auth.user.id);
  recordEvent(req.auth.user.username, '2fa_enrolled', `user:${req.auth.user.username}`, {}, req);
  res.json({ ok: true });
});

app.get('/api/roster', authRequired, (_req, res) => {
  const users = db.prepare('SELECT username, defaultCategory FROM users ORDER BY username').all();
  res.json({ users });
});

app.get('/api/posts', authRequired, (_req, res) => {
  const rows = db.prepare('SELECT * FROM posts WHERE is_deleted = 0 ORDER BY date, timeUTC, id').all();
  res.json({ posts: rows.map(postFromRow), meta: { startDate: rows[0]?.date || nowIso().slice(0, 10), rebuilt: 'sqlite local' } });
});

app.post('/api/posts', authRequired, (req, res) => {
  const p = req.body || {};
  const st = p.status || (p.posted ? 'posted' : 'scheduled');
  const info = db.prepare(`
    INSERT INTO posts (day,week,dow,date,category,title,content,image,media,threadMedia,timeParis,timeUTC,slotLabel,posted,isThread,isCue,offPlatform,cue,mediaNote,status,assignedTo,createdBy,createdAt,is_deleted)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,0)
  `).run(
    p.day || null,
    p.week || null,
    p.dow || null,
    p.date || nowIso().slice(0, 10),
    p.category || 'LIGHT',
    p.title || 'Untitled',
    p.content || '',
    p.image || null,
    JSON.stringify(Array.isArray(p.media) ? p.media : []),
    JSON.stringify(Array.isArray(p.threadMedia) ? p.threadMedia : []),
    p.timeParis || '',
    p.timeUTC || p.timeParis || '',
    p.slotLabel || '',
    st === 'posted' ? 1 : 0,
    p.isThread ? 1 : 0,
    p.isCue ? 1 : 0,
    p.offPlatform ? 1 : 0,
    p.cue || '',
    p.mediaNote || '',
    st,
    p.assignedTo || '',
    req.auth.user.username,
    nowIso()
  );
  const row = db.prepare('SELECT * FROM posts WHERE id = ?').get(info.lastInsertRowid);
  recordEvent(req.auth.user.username, 'post_created', `post #${row.id}`, { postId: row.id, title: row.title }, req);
  res.status(201).json({ ok: true, post: postFromRow(row) });
});

app.put('/api/posts/:id', authRequired, (req, res) => {
  const id = Number(req.params.id);
  const before = db.prepare('SELECT * FROM posts WHERE id = ?').get(id);
  if (!before) return res.status(404).json({ error: 'not_found' });

  const body = req.body || {};
  const keys = [
    'day','week','dow','date','category','title','content','image','timeParis','timeUTC','slotLabel',
    'cue','mediaNote','status','assignedTo','createdBy'
  ];
  const setParts = [];
  const vals = [];
  const diffs = [];

  for (const k of keys) {
    if (!(k in body)) continue;
    setParts.push(`${k} = ?`);
    vals.push(body[k]);
    if (String(before[k] ?? '') !== String(body[k] ?? '')) {
      diffs.push({ field: k, from: String(before[k] ?? ''), to: String(body[k] ?? '') });
    }
  }

  if ('media' in body) {
    setParts.push('media = ?');
    vals.push(JSON.stringify(Array.isArray(body.media) ? body.media : []));
    diffs.push({ field: 'media', from: String(parseJson(before.media, []).length), to: String((body.media || []).length) });
  }
  if ('threadMedia' in body) {
    setParts.push('threadMedia = ?');
    vals.push(JSON.stringify(Array.isArray(body.threadMedia) ? body.threadMedia : []));
  }
  if ('posted' in body) {
    setParts.push('posted = ?');
    vals.push(body.posted ? 1 : 0);
  }
  if ('isThread' in body) {
    setParts.push('isThread = ?');
    vals.push(body.isThread ? 1 : 0);
  }
  if ('isCue' in body) {
    setParts.push('isCue = ?');
    vals.push(body.isCue ? 1 : 0);
  }
  if ('offPlatform' in body) {
    setParts.push('offPlatform = ?');
    vals.push(body.offPlatform ? 1 : 0);
  }

  if (!setParts.length) return res.json({ ok: true });

  vals.push(id);
  db.prepare(`UPDATE posts SET ${setParts.join(', ')} WHERE id = ?`).run(...vals);
  const after = db.prepare('SELECT * FROM posts WHERE id = ?').get(id);

  const prevStatus = before.status || (before.posted ? 'posted' : 'scheduled');
  const nextStatus = after.status || (after.posted ? 'posted' : 'scheduled');
  if (prevStatus !== nextStatus) {
    recordEvent(req.auth.user.username, 'post_status_changed', `post #${id}`, { postId: id, title: after.title, statusChange: `${prevStatus}→${nextStatus}`, from: prevStatus, to: nextStatus }, req);
  } else {
    recordEvent(req.auth.user.username, 'post_edited', `post #${id}`, { postId: id, title: after.title, diffs }, req);
  }

  res.json({ ok: true, post: postFromRow(after) });
});

app.delete('/api/posts/:id', authRequired, (req, res) => {
  const id = Number(req.params.id);
  const row = db.prepare('SELECT * FROM posts WHERE id = ?').get(id);
  if (!row) return res.status(404).json({ error: 'not_found' });
  db.prepare('UPDATE posts SET is_deleted = 1 WHERE id = ?').run(id);
  recordEvent(req.auth.user.username, 'post_deleted', `post #${id}`, { postId: id, title: row.title }, req);
  res.json({ ok: true });
});

app.post('/api/posts/bulk', authRequired, (req, res) => {
  const { ids, action, value } = req.body || {};
  const idList = Array.isArray(ids) ? ids.map(Number).filter(Boolean) : [];
  if (!idList.length) return res.json({ ok: true });

  const placeholders = idList.map(() => '?').join(',');
  if (action === 'delete') {
    db.prepare(`UPDATE posts SET is_deleted = 1 WHERE id IN (${placeholders})`).run(...idList);
  } else if (action === 'status') {
    db.prepare(`UPDATE posts SET status = ?, posted = ? WHERE id IN (${placeholders})`).run(value, value === 'posted' ? 1 : 0, ...idList);
  } else if (action === 'category') {
    db.prepare(`UPDATE posts SET category = ? WHERE id IN (${placeholders})`).run(value, ...idList);
  } else if (action === 'assignedTo') {
    db.prepare(`UPDATE posts SET assignedTo = ? WHERE id IN (${placeholders})`).run(value || '', ...idList);
  }

  recordEvent(req.auth.user.username, 'post_edited', `bulk ${action}`, { count: idList.length }, req);
  res.json({ ok: true });
});

app.get('/api/stats', authRequired, (_req, res) => {
  const posts = db.prepare('SELECT * FROM posts WHERE is_deleted = 0').all().map(postFromRow).filter((p) => !p.offPlatform);
  const drafts = posts.filter((p) => (p.status || 'scheduled') === 'draft').length;
  const posted = posts.filter((p) => (p.status === 'posted') || p.posted).length;
  const scheduled = posts.length - drafts - posted;
  const today = nowIso().slice(0, 10);
  const overdue = posts.filter((p) => p.status !== 'posted' && !p.posted && p.date < today);
  const next = posts
    .filter((p) => p.status !== 'posted' && !p.posted && p.timeUTC)
    .sort((a, b) => `${a.date} ${a.timeUTC}`.localeCompare(`${b.date} ${b.timeUTC}`))[0] || null;

  res.json({ drafts, posted, scheduled, overdue, next });
});

app.post('/api/track', authRequired, (req, res) => {
  const { page } = req.body || {};
  recordEvent(req.auth.user.username, 'page_view', `page:${page || ''}`, { page: page || '' }, req);
  res.json({ ok: true });
});

app.get('/api/users', authRequired, adminRequired, (_req, res) => {
  const users = db.prepare('SELECT * FROM users ORDER BY id').all().map(userPublic);
  res.json({ users });
});

app.post('/api/users', authRequired, adminRequired, (req, res) => {
  const { username, role, defaultCategory } = req.body || {};
  const cleanUsername = String(username || '').trim();
  if (!cleanUsername) return res.status(400).json({ error: 'username_required' });

  const exists = db.prepare('SELECT id FROM users WHERE username = ?').get(cleanUsername);
  if (exists) return res.status(409).json({ error: 'username_exists' });

  const tempPassword = randomToken().slice(0, 10);
  try {
    const info = db.prepare(
      'INSERT INTO users (username,password_hash,role,defaultCategory,twoFAEnabled,mustChangePassword,createdAt) VALUES (?,?,?,?,?,?,?)'
    ).run(
      cleanUsername,
      hashPassword(tempPassword),
      role === 'admin' ? 'admin' : 'cm',
      defaultCategory || null,
      0,
      1,
      nowIso()
    );
    recordEvent(req.auth.user.username, 'user_created', cleanUsername, { role: role === 'admin' ? 'admin' : 'cm' }, req);
    const u = db.prepare('SELECT * FROM users WHERE id = ?').get(info.lastInsertRowid);
    return res.status(201).json({ ok: true, user: userPublic(u), username: cleanUsername, tempPassword });
  } catch (e) {
    if (String(e && e.message || '').toLowerCase().includes('unique')) {
      return res.status(409).json({ error: 'username_exists' });
    }
    return res.status(500).json({ error: 'create_user_failed' });
  }
});

app.put('/api/users/:id', authRequired, adminRequired, (req, res) => {
  const id = Number(req.params.id);
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!user) return res.status(404).json({ error: 'not_found' });

  if (req.body && req.body.resetPassword) {
    const tempPassword = randomToken().slice(0, 10);
    db.prepare('UPDATE users SET password_hash = ?, mustChangePassword = 1 WHERE id = ?').run(hashPassword(tempPassword), id);
    recordEvent(req.auth.user.username, 'user_updated', user.username, { reason: 'password reset' }, req);
    return res.json({ ok: true, username: user.username, tempPassword });
  }

  if (req.body && req.body.reset2FA) {
    db.prepare('UPDATE users SET twoFAEnabled = 0, twoFASecret = NULL WHERE id = ?').run(id);
    recordEvent(req.auth.user.username, 'user_updated', user.username, { reason: '2fa reset' }, req);
    return res.json({ ok: true });
  }

  const { username, role, defaultCategory } = req.body || {};
  db.prepare('UPDATE users SET username = ?, role = ?, defaultCategory = ? WHERE id = ?')
    .run(username || user.username, role === 'admin' ? 'admin' : 'cm', defaultCategory || null, id);
  recordEvent(req.auth.user.username, 'user_updated', username || user.username, { role: role === 'admin' ? 'admin' : 'cm' }, req);
  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  res.json({ ok: true, user: userPublic(updated) });
});

app.delete('/api/users/:id', authRequired, adminRequired, (req, res) => {
  const id = Number(req.params.id);
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!user) return res.status(404).json({ error: 'not_found' });

  if (req.auth.user.id === id) return res.status(400).json({ error: 'cannot_delete_self' });

  try {
    const tx = db.transaction((uid) => {
      db.prepare('DELETE FROM sessions WHERE userId = ?').run(uid);
      db.prepare('DELETE FROM users WHERE id = ?').run(uid);
    });
    tx(id);
    recordEvent(req.auth.user.username, 'user_removed', user.username, {}, req);
    return res.json({ ok: true });
  } catch {
    return res.status(500).json({ error: 'delete_user_failed' });
  }
});

app.post('/api/upload', authRequired, (req, res, next) => {
  const acceptUploads = upload.fields([
    { name: 'media', maxCount: 4 },
    { name: 'file', maxCount: 4 }
  ]);

  acceptUploads(req, res, (err) => {
    if (!err) return next();
    if (err && (err.code === 'LIMIT_UNEXPECTED_FILE' || err.code === 'LIMIT_FILE_COUNT')) {
      return res.status(400).json({ error: 'invalid_upload_field' });
    }
    return res.status(500).json({ error: 'upload_failed' });
  });
}, (req, res) => {
  const mediaFiles = [
    ...((req.files && req.files.media) || []),
    ...((req.files && req.files.file) || [])
  ];

  if (!mediaFiles.length) return res.status(400).json({ error: 'missing_file' });

  const media = mediaFiles.map((f) => ({
    url: `/uploads/${f.filename}`,
    type: (f.mimetype || '').startsWith('video') ? 'video' : 'image'
  }));

  const first = media[0];
  const names = mediaFiles.map((f) => f.originalname).join(', ');
  recordEvent(req.auth.user.username, 'media_uploaded', names, { count: media.length }, req);

  return res.json({ ok: true, media, url: first.url, type: first.type });
});

app.get('/api/og', authRequired, async (req, res) => {
  const url = String(req.query.url || '').trim();
  if (!url) return res.json({ url: '', title: '', domain: '', description: '', image: '' });
  let domain = '';
  try { domain = new URL(url).hostname; } catch {}

  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 2500);
    const r = await fetch(url, { signal: ctrl.signal, redirect: 'follow' });
    clearTimeout(timer);
    const html = await r.text();

    const pick = (re) => {
      const m = html.match(re);
      return m ? m[1].trim() : '';
    };

    const title =
      pick(/<meta[^>]*property=["']og:title["'][^>]*content=["']([^"']+)["'][^>]*>/i) ||
      pick(/<title[^>]*>([^<]+)<\/title>/i) ||
      domain;
    const description =
      pick(/<meta[^>]*property=["']og:description["'][^>]*content=["']([^"']+)["'][^>]*>/i) ||
      pick(/<meta[^>]*name=["']description["'][^>]*content=["']([^"']+)["'][^>]*>/i) || '';
    const image = pick(/<meta[^>]*property=["']og:image["'][^>]*content=["']([^"']+)["'][^>]*>/i) || '';

    return res.json({ url, title, domain, description, image });
  } catch {
    return res.json({ url, title: domain || url, domain, description: '', image: '' });
  }
});

app.get('/api/analytics/summary', authRequired, adminRequired, (req, res) => {
  const days = Math.max(1, Number(req.query.days || 30));
  const since = Date.now() - days * 86400000;
  const events = db
    .prepare('SELECT * FROM events WHERE ts >= ? ORDER BY ts DESC')
    .all(new Date(since).toISOString());

  const byAction = {};
  const byUser = {};
  const sparkDays = [];
  for (let i = 13; i >= 0; i -= 1) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - i);
    sparkDays.push(d.toISOString().slice(0, 10));
  }
  const byDay = {};
  sparkDays.forEach((d) => { byDay[d] = {}; });

  for (const e of events) {
    byAction[e.action] = (byAction[e.action] || 0) + 1;
    if (!byUser[e.user]) {
      byUser[e.user] = {
        name: e.user,
        total: 0,
        posts_created: 0,
        posts_edited: 0,
        status_changed: 0,
        posted: 0,
        media: 0,
        logins: 0,
        login_failed: 0,
        page_views: 0,
        activeDaysSet: new Set(),
        last: null,
        device: e.device || ''
      };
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
    const meta = parseJson(e.meta || '{}', {});
    if (e.action === 'post_status_changed' && meta.to === 'posted') u.posted += 1;

    const d = e.ts.slice(0, 10);
    u.activeDaysSet.add(d);
    if (!u.last || new Date(e.ts) > new Date(u.last)) u.last = e.ts;
    if (byDay[d]) byDay[d][e.user] = (byDay[d][e.user] || 0) + 1;
  }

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

  res.json({ total: events.length, byAction, sparkDays, byDay, users });
});

app.get('/api/analytics/feed', authRequired, adminRequired, (req, res) => {
  const { user = 'all', action = 'all', q = '', from = '', to = '' } = req.query;
  let rows = db.prepare('SELECT * FROM events ORDER BY ts DESC LIMIT 2000').all();

  rows = rows.filter((e) => {
    if (user !== 'all' && e.user !== user) return false;
    if (action !== 'all' && e.action !== action) return false;
    if (from && e.ts.slice(0, 10) < from) return false;
    if (to && e.ts.slice(0, 10) > to) return false;
    if (q) {
      const blob = `${e.user} ${e.action} ${e.target} ${e.meta}`.toLowerCase();
      if (!blob.includes(String(q).toLowerCase())) return false;
    }
    return true;
  });

  res.json({
    events: rows.map((e) => ({
      ts: e.ts,
      user: e.user,
      action: e.action,
      target: e.target,
      meta: parseJson(e.meta || '{}', {}),
      device: e.device,
      ip: e.ip
    }))
  });
});

app.get('/config.js', (_req, res) => {
  const payload = {
    appName: APP_NAME,
    appSubtitle: APP_SUBTITLE,
    appSymbol: APP_SYMBOL,
    loginTitle: process.env.LOGIN_TITLE || 'Sign in',
    appHandle: APP_HANDLE,
    dashboardSubtitle: DASHBOARD_SUBTITLE,
    authFooterLine1: AUTH_FOOTER_LINE1,
    authFooterLine2: AUTH_FOOTER_LINE2,
    mediaFilenamePrefix: MEDIA_FILENAME_PREFIX,
    syncCookiePath: SYNC_COOKIE_PATH
  };
  res.type('application/javascript').send(`window.APP_CONFIG = ${JSON.stringify(payload)};`);
});

app.use(express.static(ROOT, { index: false }));
app.get('/login', (_req, res) => res.sendFile(path.join(ROOT, 'index.html')));
app.get('/', (_req, res) => res.sendFile(path.join(ROOT, 'app.html')));

function startServerWithPortFallback(preferredPort) {
  const basePort = Number.isInteger(preferredPort) && preferredPort > 0 ? preferredPort : 4173;

  const tryListen = (port, remainingTries) => {
    const server = app.listen(port);

    server.once('listening', () => {
      const addr = server.address();
      const actualPort = addr && typeof addr === 'object' ? addr.port : port;
      console.log(`${APP_NAME} server running at http://127.0.0.1:${actualPort}`);
      console.log(`Database: ${DB_PATH}`);
      if (actualPort !== basePort) {
        console.log(`Preferred port ${basePort} was busy, switched to ${actualPort}.`);
      }
    });

    server.once('error', (err) => {
      if (err && err.code === 'EADDRINUSE' && remainingTries > 0) {
        const nextPort = port + 1;
        console.warn(`Port ${port} is in use, trying ${nextPort}...`);
        return tryListen(nextPort, remainingTries - 1);
      }
      const reason = err && err.message ? err.message : String(err);
      console.error(`Failed to start server on port ${port}: ${reason}`);
      process.exit(1);
    });
  };

  tryListen(basePort, PORT_FALLBACK_TRIES);
}

startServerWithPortFallback(PORT);
