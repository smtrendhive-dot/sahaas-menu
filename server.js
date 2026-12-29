'use strict';
/*
 * Cafe QR Menu App — standalone, zero npm dependencies.
 * Run: node server.js   (PORT env var, default 3000)
 * Storage: node:sqlite (Node 22+) if available, otherwise a JSON file
 * with atomic writes. Data lives in ./data/ next to this file
 * (override with DATA_DIR env var).
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const PORT = parseInt(process.env.PORT || '3000', 10);
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const PUBLIC_DIR = path.join(__dirname, 'public');
fs.mkdirSync(DATA_DIR, { recursive: true });

/* ---------------- storage ---------------- */
let sqliteDb = null;
try {
  const { DatabaseSync } = require('node:sqlite');
  sqliteDb = new DatabaseSync(path.join(DATA_DIR, 'app.db'));
  sqliteDb.exec('CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT)');
} catch (e) { sqliteDb = null; }
const JSON_FILE = path.join(DATA_DIR, 'app.json');

function loadState() {
  try {
    if (sqliteDb) {
      const row = sqliteDb.prepare('SELECT v FROM kv WHERE k = ?').get('state');
      if (row) return JSON.parse(row.v);
    } else if (fs.existsSync(JSON_FILE)) {
      return JSON.parse(fs.readFileSync(JSON_FILE, 'utf8'));
    }
  } catch (e) { console.error('loadState failed, starting fresh:', e.message); }
  return null;
}
let saveTimer = null;
function saveState() {
  // Debounced, atomic persistence of the whole state blob.
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      const json = JSON.stringify(state);
      if (sqliteDb) {
        sqliteDb.prepare('INSERT INTO kv(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v')
          .run('state', json);
      } else {
        const tmp = JSON_FILE + '.tmp';
        fs.writeFileSync(tmp, json);
        fs.renameSync(tmp, JSON_FILE);
      }
    } catch (e) { console.error('saveState failed:', e.message); }
  }, 50);
}

/* ---------------- helpers ---------------- */
const uid = () => crypto.randomBytes(9).toString('base64url');
const now = () => Date.now();
function slugify(s) {
  return String(s || 'cafe').toLowerCase().trim()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'cafe';
}
function hashPassword(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}
function verifyPassword(password, salt, expected) {
  const got = Buffer.from(hashPassword(password, salt), 'hex');
  const exp = Buffer.from(expected, 'hex');
  return got.length === exp.length && crypto.timingSafeEqual(got, exp);
}
function cleanStr(v, max) {
  return typeof v === 'string' ? v.trim().slice(0, max || 200) : '';
}
function cleanNum(v, min, max, dflt) {
  const n = Number(v);
  if (!Number.isFinite(n)) return dflt;
  return Math.min(max, Math.max(min, n));
}
function cleanImage(v) {
  // Accept data URLs (uploaded, client-resized) or http(s) URLs, capped.
  if (typeof v !== 'string') return '';
  if (v.startsWith('data:image/') && v.length <= 900000) return v;
  if (/^https?:\/\//.test(v) && v.length <= 500) return v;
  return '';
}
function normPhone(p) {
  let d = String(p || '').replace(/\D/g, '');
  if (d.startsWith('92') && d.length === 12) d = '0' + d.slice(2);
  return d;
}

/* ---------------- seed ---------------- */
function sampleMenu() {
  const items = [
    ['Zinger Burger', 'Burgers', 550, '🍔'], ['Chicken Burger', 'Burgers', 400, '🍔'],
    ['Loaded Fries', 'Sides', 350, '🍟'], ['Masala Fries', 'Sides', 250, '🍟'],
    ['Chicken Tikka Pizza (Small)', 'Pizza', 800, '🍕'],
    ['Chicken Karahi (Half)', 'Desi', 1200, '🍲'], ['Chicken Biryani', 'Desi', 350, '🍛'],
    ['Masala Chai', 'Coffee & Chai', 150, '☕'], ['Cappuccino', 'Coffee & Chai', 350, '☕'],
    ['Cold Coffee', 'Coffee & Chai', 400, '🧋'], ['Mint Margarita', 'Drinks', 250, '🍹'],
    ['Chocolate Brownie', 'Desserts', 300, '🍫'],
  ];
  return items.map(([name, cat, price, emoji]) => ({
    id: uid(), name, cat, price, emoji, photo: '', desc: '', available: true,
  }));
}
function samplePrizes() {
  return [
    ['10% Off', 40], ['Free Masala Chai', 25], ['Free Loaded Fries', 15],
    ['15% Off', 10], ['Free Brownie', 7], ['20% Off', 3],
  ].map(([label, weight]) => ({ id: uid(), label, weight, active: true }));
}
function newCafe(name) {
  let slug = slugify(name);
  if (state.cafes.some(c => c.slug === slug)) slug += '-' + uid().slice(0, 4).toLowerCase();
  return {
    id: uid(), slug, name: name || 'My Cafe', tagline: 'Fresh & Tasty — har roz!',
    whatsapp: '', hours: '10:00 AM – 11:00 PM', theme: '#b3541e', tables: 10,
    logo: '', loyalty: { stampsNeeded: 10, reward: 'Free Chai/Coffee' },
    menu: sampleMenu(),
    deals: [{ id: uid(), title: 'Deal of the Day', desc: 'Zinger Burger + Masala Fries + Mint Margarita', price: 999, active: true }],
    prizes: samplePrizes(),
    orders: [], service: [], reviews: [], loyaltyAccounts: {},
    disabled: false, createdAt: now(),
  };
}
function newUser(email, password, cafeId) {
  const salt = crypto.randomBytes(16).toString('hex');
  return { id: uid(), email, salt, passHash: hashPassword(password, salt), cafeId, createdAt: now() };
}

let state = loadState();
if (!state) {
  state = { secret: process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex'), users: [], cafes: [] };
  const cafe = newCafe('Demo Cafe');
  cafe.slug = 'demo-cafe';
  cafe.whatsapp = '0300-0000000';
  state.cafes.push(cafe);
  state.users.push(newUser('demo@cafe.pk', 'demo1234', cafe.id));
  saveState();
  console.log('Seeded demo cafe: /c/demo-cafe  owner demo@cafe.pk / demo1234 (CHANGE OR DELETE!)');
}
const SECRET = process.env.SESSION_SECRET || state.secret;

/* ---------------- master admin (app owner) ----------------
 * Password sirf MASTER_ADMIN_PASSWORD env var se aata hai.
 * Env var set na ho to master admin band (disabled) rehta hai —
 * code mein koi default/hardcoded password nahi hai. */
const MASTER_PASSWORD = process.env.MASTER_ADMIN_PASSWORD || '';
const MASTER_SESSION_MS = 12 * 60 * 60 * 1000; // 12 ghante
const masterLoginAttempts = new Map(); // ip -> {count, resetAt}
const MASTER_MAX_ATTEMPTS = 5;
const MASTER_WINDOW_MS = 15 * 60 * 1000;

function masterEnabled() { return MASTER_PASSWORD.length > 0; }
function masterPasswordMatches(input) {
  // Constant-time compare: dono ko pehle hash karo taake length bhi leak na ho.
  const a = crypto.createHash('sha256').update(String(input || '')).digest();
  const b = crypto.createHash('sha256').update(MASTER_PASSWORD).digest();
  return crypto.timingSafeEqual(a, b);
}
function masterPasswordFingerprint() {
  // Password badal jaye to purani master sessions khud invalid ho jayein.
  return crypto.createHash('sha256').update(MASTER_PASSWORD).digest('base64url').slice(0, 16);
}
function signMasterSession() {
  const payload = Buffer.from(JSON.stringify({
    role: 'master', pwf: masterPasswordFingerprint(), exp: now() + MASTER_SESSION_MS,
  })).toString('base64url');
  const sig = crypto.createHmac('sha256', SECRET + ':master').update(payload).digest('base64url');
  return payload + '.' + sig;
}
function readMasterSession(req) {
  if (!masterEnabled()) return false;
  const cookie = req.headers.cookie || '';
  const m = cookie.match(/(?:^|;\s*)master_session=([^;]+)/);
  if (!m) return false;
  const [payload, sig] = m[1].split('.');
  if (!payload || !sig) return false;
  const expect = crypto.createHmac('sha256', SECRET + ':master').update(payload).digest('base64url');
  if (sig.length !== expect.length ||
      !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expect))) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return data.role === 'master' && data.pwf === masterPasswordFingerprint() && data.exp > now();
  } catch { return false; }
}
function secureCookieAttr(req) {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  return (proto === 'https' || req.socket.encrypted) ? '; Secure' : '';
}
function clientIp(req) {
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return fwd || req.socket.remoteAddress || 'unknown';
}
function masterRateLimited(ip) {
  const rec = masterLoginAttempts.get(ip);
  if (!rec) return false;
  if (now() > rec.resetAt) { masterLoginAttempts.delete(ip); return false; }
  return rec.count >= MASTER_MAX_ATTEMPTS;
}
function recordMasterFailure(ip) {
  const rec = masterLoginAttempts.get(ip);
  if (!rec || now() > rec.resetAt) {
    masterLoginAttempts.set(ip, { count: 1, resetAt: now() + MASTER_WINDOW_MS });
  } else rec.count += 1;
}
function cafeSales(cafe) {
  return cafe.orders.filter(o => o.status !== 'cancelled')
    .reduce((sum, o) => sum + (o.total || 0), 0);
}
function masterOverview() {
  const cafes = state.cafes.map(cafe => {
    const owner = state.users.find(u => u.cafeId === cafe.id);
    return {
      id: cafe.id, name: cafe.name, slug: cafe.slug,
      ownerEmail: owner ? owner.email : '',
      createdAt: cafe.createdAt || null,
      disabled: !!cafe.disabled,
      menuCount: cafe.menu.length,
      orderCount: cafe.orders.length,
      sales: cafeSales(cafe),
    };
  }).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const recentOrders = state.cafes.flatMap(cafe => cafe.orders.map(o => ({
    id: o.id, cafeName: cafe.name, cafeSlug: cafe.slug, table: o.table,
    name: o.name, items: o.items, total: o.total, status: o.status,
    createdAt: o.createdAt,
  }))).sort((a, b) => b.createdAt - a.createdAt).slice(0, 30);
  return {
    stats: {
      totalCafes: state.cafes.length,
      totalOrders: state.cafes.reduce((n, c) => n + c.orders.length, 0),
      totalSales: state.cafes.reduce((n, c) => n + cafeSales(c), 0),
    },
    cafes, recentOrders,
  };
}
function generateTempPassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  let out = '';
  for (let i = 0; i < 10; i++) out += chars[crypto.randomInt(0, chars.length)];
  return 'Sahaas-' + out;
}

/* ---------------- sessions ---------------- */
function signSession(userId) {
  const payload = Buffer.from(JSON.stringify({ uid: userId, exp: now() + 30 * 864e5 })).toString('base64url');
  const sig = crypto.createHmac('sha256', SECRET).update(payload).digest('base64url');
  return payload + '.' + sig;
}
function readSession(req) {
  const cookie = req.headers.cookie || '';
  const m = cookie.match(/(?:^|;\s*)session=([^;]+)/);
  if (!m) return null;
  const [payload, sig] = m[1].split('.');
  if (!payload || !sig) return null;
  const expect = crypto.createHmac('sha256', SECRET).update(payload).digest('base64url');
  if (sig.length !== expect.length ||
      !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expect))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (data.exp < now()) return null;
    return state.users.find(u => u.id === data.uid) || null;
  } catch { return null; }
}

/* ---------------- http plumbing ---------------- */
function sendJson(res, code, obj, extraHeaders) {
  const body = JSON.stringify(obj);
  res.writeHead(code, Object.assign(
    { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
    extraHeaders || {}));
  res.end(body);
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => {
      size += c.length;
      if (size > 2 * 1024 * 1024) { reject(new Error('Body too large')); req.destroy(); }
      else chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString())); }
      catch { reject(new Error('Invalid JSON')); }
    });
    req.on('error', reject);
  });
}
const cafeBySlug = slug => state.cafes.find(c => c.slug === slug);
const cafeById = id => state.cafes.find(c => c.id === id);

function publicCafe(cafe) {
  return {
    slug: cafe.slug, name: cafe.name, tagline: cafe.tagline, whatsapp: cafe.whatsapp,
    disabled: !!cafe.disabled,
    hours: cafe.hours, theme: cafe.theme, tables: cafe.tables, logo: cafe.logo,
    loyalty: cafe.loyalty,
    menu: cafe.menu.filter(i => i.available),
    deals: cafe.deals.filter(d => d.active),
    prizeLabels: cafe.prizes.filter(p => p.active).map(p => p.label),
    reviews: cafe.reviews.slice(-20).reverse(),
  };
}
function adminCafe(cafe) {
  return Object.assign({}, cafe, {
    orders: cafe.orders.slice(-200).reverse(),
    service: cafe.service.slice(-100).reverse(),
    reviews: cafe.reviews.slice(-100).reverse(),
  });
}

/* ---------------- API ---------------- */
async function api(req, res, url) {
  const parts = url.pathname.split('/').filter(Boolean); // ['api', ...]
  const method = req.method;
  const body = (method === 'POST' || method === 'PUT') ? await readBody(req) : {};

  /* ---- auth ---- */
  if (parts[1] === 'signup' && method === 'POST') {
    const email = cleanStr(body.email, 120).toLowerCase();
    const password = String(body.password || '');
    const cafeName = cleanStr(body.cafeName, 80);
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return sendJson(res, 400, { error: 'Sahi email likhein.' });
    if (password.length < 6) return sendJson(res, 400, { error: 'Password kam se kam 6 characters ka ho.' });
    if (!cafeName) return sendJson(res, 400, { error: 'Cafe ka naam likhein.' });
    if (state.users.some(u => u.email === email)) return sendJson(res, 409, { error: 'Yeh email pehle se registered hai. Login karein.' });
    const cafe = newCafe(cafeName);
    const user = newUser(email, password, cafe.id);
    state.cafes.push(cafe); state.users.push(user); saveState();
    return sendJson(res, 201, { ok: true, slug: cafe.slug }, {
      'Set-Cookie': `session=${signSession(user.id)}; HttpOnly; Path=/; Max-Age=${30 * 86400}; SameSite=Lax`,
    });
  }
  if (parts[1] === 'login' && method === 'POST') {
    const email = cleanStr(body.email, 120).toLowerCase();
    const user = state.users.find(u => u.email === email);
    if (!user || !verifyPassword(String(body.password || ''), user.salt, user.passHash)) {
      return sendJson(res, 401, { error: 'Email ya password ghalat hai.' });
    }
    return sendJson(res, 200, { ok: true }, {
      'Set-Cookie': `session=${signSession(user.id)}; HttpOnly; Path=/; Max-Age=${30 * 86400}; SameSite=Lax`,
    });
  }
  if (parts[1] === 'logout' && method === 'POST') {
    return sendJson(res, 200, { ok: true }, {
      'Set-Cookie': 'session=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax',
    });
  }
  if (parts[1] === 'me' && method === 'GET') {
    const user = readSession(req);
    if (!user) return sendJson(res, 401, { error: 'Login karein.' });
    const cafe = cafeById(user.cafeId);
    return sendJson(res, 200, { email: user.email, slug: cafe ? cafe.slug : null });
  }

  /* ---- master admin (app owner, password protected) ---- */
  if (parts[1] === 'master') {
    if (parts[2] === 'status' && method === 'GET') {
      return sendJson(res, 200, { enabled: masterEnabled(), authenticated: readMasterSession(req) });
    }
    if (parts[2] === 'login' && method === 'POST') {
      if (!masterEnabled()) {
        return sendJson(res, 503, { error: 'Master admin band hai. Server par MASTER_ADMIN_PASSWORD set karein, phir dobara try karein.' });
      }
      const ip = clientIp(req);
      if (masterRateLimited(ip)) {
        return sendJson(res, 429, { error: 'Bohat zyada ghalat koshishein. 15 minute baad dobara try karein.' });
      }
      const password = String(body.password || '');
      if (password.length > 200 || !masterPasswordMatches(password)) {
        recordMasterFailure(ip);
        return sendJson(res, 401, { error: 'Master password ghalat hai.' });
      }
      masterLoginAttempts.delete(ip);
      return sendJson(res, 200, { ok: true }, {
        'Set-Cookie': `master_session=${signMasterSession()}; HttpOnly; Path=/; Max-Age=${MASTER_SESSION_MS / 1000}; SameSite=Lax${secureCookieAttr(req)}`,
      });
    }
    if (parts[2] === 'logout' && method === 'POST') {
      return sendJson(res, 200, { ok: true }, {
        'Set-Cookie': `master_session=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax${secureCookieAttr(req)}`,
      });
    }
    // Is ke baad har master API ke liye master session lazmi hai.
    // Cafe owner ya customer ki cookie yahan kaam nahi karti.
    if (!readMasterSession(req)) {
      return sendJson(res, 401, { error: 'Master admin login karein.' });
    }
    if (parts[2] === 'overview' && method === 'GET') {
      return sendJson(res, 200, masterOverview());
    }
    if (parts[2] === 'cafes' && parts[3]) {
      const cafe = cafeById(parts[3]);
      if (!cafe) return sendJson(res, 404, { error: 'Cafe nahi mila.' });
      if (parts[4] === 'status' && method === 'PUT') {
        cafe.disabled = body.disabled === true;
        saveState();
        return sendJson(res, 200, { ok: true, disabled: cafe.disabled });
      }
      if (parts[4] === 'reset-password' && method === 'POST') {
        const owners = state.users.filter(u => u.cafeId === cafe.id);
        if (!owners.length) return sendJson(res, 404, { error: 'Is cafe ka owner account nahi mila.' });
        const temporaryPassword = generateTempPassword();
        for (const owner of owners) {
          owner.salt = crypto.randomBytes(16).toString('hex');
          owner.passHash = hashPassword(temporaryPassword, owner.salt);
        }
        saveState();
        // Temporary password sirf is response mein ek dafa dikhta hai, save nahi hota.
        return sendJson(res, 200, { ok: true, ownerEmail: owners[0].email, temporaryPassword });
      }
      if (!parts[4] && method === 'DELETE') {
        state.cafes = state.cafes.filter(c => c.id !== cafe.id);
        state.users = state.users.filter(u => u.cafeId !== cafe.id);
        saveState();
        return sendJson(res, 200, { ok: true });
      }
    }
    return sendJson(res, 404, { error: 'Not found' });
  }

  /* ---- owner admin (login required, own cafe only) ---- */
  if (parts[1] === 'admin') {
    const user = readSession(req);
    if (!user) return sendJson(res, 401, { error: 'Login karein.' });
    const cafe = cafeById(user.cafeId);
    if (!cafe) return sendJson(res, 404, { error: 'Cafe nahi mila.' });

    if (parts[2] === 'cafe' && method === 'GET') return sendJson(res, 200, adminCafe(cafe));

    if (parts[2] === 'settings' && method === 'PUT') {
      cafe.name = cleanStr(body.name, 80) || cafe.name;
      cafe.tagline = cleanStr(body.tagline, 160);
      cafe.whatsapp = cleanStr(body.whatsapp, 30);
      cafe.hours = cleanStr(body.hours, 80);
      if (/^#[0-9a-fA-F]{6}$/.test(body.theme || '')) cafe.theme = body.theme;
      cafe.tables = Math.round(cleanNum(body.tables, 1, 200, cafe.tables));
      if (body.logo !== undefined) cafe.logo = cleanImage(body.logo);
      if (body.loyalty) {
        cafe.loyalty.stampsNeeded = Math.round(cleanNum(body.loyalty.stampsNeeded, 1, 100, 10));
        cafe.loyalty.reward = cleanStr(body.loyalty.reward, 80) || cafe.loyalty.reward;
      }
      if (body.slug) {
        const s = slugify(body.slug);
        if (s !== cafe.slug) {
          if (state.cafes.some(c => c.slug === s && c.id !== cafe.id)) {
            return sendJson(res, 409, { error: 'Yeh link (slug) pehle se kisi aur cafe ka hai.' });
          }
          cafe.slug = s;
        }
      }
      saveState();
      return sendJson(res, 200, { ok: true, slug: cafe.slug });
    }

    // Generic CRUD for menu / deals / prizes
    const collections = { menu: 'menu', deals: 'deals', prizes: 'prizes' };
    if (collections[parts[2]]) {
      const coll = cafe[collections[parts[2]]];
      const sanitize = (b) => {
        if (parts[2] === 'menu') return {
          name: cleanStr(b.name, 80), cat: cleanStr(b.cat, 40) || 'General',
          price: Math.round(cleanNum(b.price, 0, 1000000, 0)),
          emoji: cleanStr(b.emoji, 8) || '🍽️', photo: cleanImage(b.photo),
          desc: cleanStr(b.desc, 200), available: b.available !== false,
        };
        if (parts[2] === 'deals') return {
          title: cleanStr(b.title, 80), desc: cleanStr(b.desc, 200),
          price: Math.round(cleanNum(b.price, 0, 1000000, 0)), active: b.active !== false,
        };
        return {
          label: cleanStr(b.label, 60),
          weight: cleanNum(b.weight, 0, 10000, 1), active: b.active !== false,
        };
      };
      if (method === 'POST') {
        const item = Object.assign({ id: uid() }, sanitize(body));
        if (!(item.name || item.title || item.label)) return sendJson(res, 400, { error: 'Naam zaroor likhein.' });
        coll.push(item); saveState();
        return sendJson(res, 201, item);
      }
      const item = coll.find(i => i.id === parts[3]);
      if (!item) return sendJson(res, 404, { error: 'Item nahi mila.' });
      if (method === 'PUT') { Object.assign(item, sanitize(Object.assign({}, item, body))); saveState(); return sendJson(res, 200, item); }
      if (method === 'DELETE') {
        cafe[collections[parts[2]]] = coll.filter(i => i.id !== item.id);
        saveState(); return sendJson(res, 200, { ok: true });
      }
    }

    if (parts[2] === 'orders' && parts[3] && method === 'PUT') {
      const order = cafe.orders.find(o => o.id === parts[3]);
      if (!order) return sendJson(res, 404, { error: 'Order nahi mila.' });
      const allowed = ['received', 'preparing', 'ready', 'served', 'cancelled'];
      if (!allowed.includes(body.status)) return sendJson(res, 400, { error: 'Status ghalat hai.' });
      order.status = body.status; saveState();
      return sendJson(res, 200, { ok: true });
    }
    if (parts[2] === 'service' && parts[3] && method === 'PUT') {
      const s = cafe.service.find(x => x.id === parts[3]);
      if (!s) return sendJson(res, 404, { error: 'Request nahi mili.' });
      s.status = body.status === 'done' ? 'done' : 'pending'; saveState();
      return sendJson(res, 200, { ok: true });
    }
    if (parts[2] === 'redeem' && method === 'POST') {
      const code = cleanStr(body.code, 20).toUpperCase();
      const order = cafe.orders.find(o => o.spin && o.spin.code === code);
      if (!order) return sendJson(res, 404, { error: 'Yeh code nahi mila.' });
      if (order.spin.redeemed) return sendJson(res, 409, { error: 'Yeh code pehle use ho chuka hai.' });
      order.spin.redeemed = true; saveState();
      return sendJson(res, 200, { ok: true, prize: order.spin.prize, table: order.table });
    }
    if (parts[2] === 'loyalty-redeem' && method === 'POST') {
      const phone = normPhone(body.phone);
      const acc = cafe.loyaltyAccounts[phone];
      if (!acc || acc.stamps < cafe.loyalty.stampsNeeded) {
        return sendJson(res, 400, { error: 'Is number par inaam ke stamps pure nahi.' });
      }
      acc.stamps -= cafe.loyalty.stampsNeeded; acc.redeemed = (acc.redeemed || 0) + 1;
      saveState();
      return sendJson(res, 200, { ok: true, stamps: acc.stamps, reward: cafe.loyalty.reward });
    }
    return sendJson(res, 404, { error: 'Not found' });
  }

  /* ---- public customer API ---- */
  if (parts[1] === 'public' && parts[2]) {
    const cafe = cafeBySlug(parts[2]);
    if (!cafe) return sendJson(res, 404, { error: 'Cafe nahi mila.' });
    if (cafe.disabled) {
      const isMenuInfo = parts.length === 3 && method === 'GET';
      const isOrderTracking = parts[3] === 'orders' && parts[4] && method === 'GET' && !parts[5];
      if (!isMenuInfo && !isOrderTracking) {
        return sendJson(res, 403, { error: 'Yeh cafe abhi band hai (temporarily closed). Kuch dair baad try karein.' });
      }
    }

    if (parts.length === 3 && method === 'GET') return sendJson(res, 200, publicCafe(cafe));

    if (parts[3] === 'orders' && method === 'POST' && !parts[4]) {
      const table = Math.round(cleanNum(body.table, 1, cafe.tables, 1));
      const name = cleanStr(body.name, 60);
      const phone = normPhone(body.phone);
      if (!name) return sendJson(res, 400, { error: 'Apna naam likhein.' });
      if (phone.length < 10) return sendJson(res, 400, { error: 'Sahi mobile number likhein.' });
      if (!Array.isArray(body.items) || !body.items.length) {
        return sendJson(res, 400, { error: 'Pehle menu se kuch chunein.' });
      }
      // Prices always taken from the server-side menu/deals, never the client.
      const items = [];
      for (const line of body.items.slice(0, 50)) {
        const qty = Math.round(cleanNum(line.qty, 1, 50, 1));
        const menuItem = cafe.menu.find(i => i.id === line.id && i.available);
        const deal = cafe.deals.find(d => d.id === line.id && d.active);
        const found = menuItem || deal;
        if (!found) continue;
        items.push({ name: menuItem ? menuItem.name : deal.title, price: found.price, qty });
      }
      if (!items.length) return sendJson(res, 400, { error: 'Chuni hui items available nahi.' });
      const total = items.reduce((s, i) => s + i.price * i.qty, 0);
      const order = {
        id: uid(), token: crypto.randomBytes(24).toString('base64url'),
        table, name, phone, items, total, status: 'received',
        spin: null, createdAt: now(),
      };
      cafe.orders.push(order);
      const acc = cafe.loyaltyAccounts[phone] || (cafe.loyaltyAccounts[phone] = { stamps: 0, redeemed: 0 });
      acc.stamps += 1;
      saveState();
      return sendJson(res, 201, {
        token: order.token, total, table,
        loyalty: { stamps: acc.stamps, needed: cafe.loyalty.stampsNeeded, reward: cafe.loyalty.reward },
      });
    }

    if (parts[3] === 'orders' && parts[4]) {
      const order = cafe.orders.find(o => o.token === parts[4]);
      if (!order) return sendJson(res, 404, { error: 'Order nahi mila.' });
      if (method === 'GET' && !parts[5]) {
        return sendJson(res, 200, {
          table: order.table, items: order.items, total: order.total,
          status: order.status, createdAt: order.createdAt,
          spin: order.spin ? { prize: order.spin.prize, code: order.spin.code } : null,
        });
      }
      if (method === 'POST' && parts[5] === 'spin') {
        if (order.spin) return sendJson(res, 200, { prize: order.spin.prize, code: order.spin.code, already: true });
        const prizes = cafe.prizes.filter(p => p.active && p.weight > 0);
        if (!prizes.length) return sendJson(res, 400, { error: 'Spin abhi available nahi.' });
        const totalW = prizes.reduce((s, p) => s + p.weight, 0);
        let r = crypto.randomInt(0, Math.max(1, Math.round(totalW * 100))) / 100;
        let won = prizes[prizes.length - 1];
        for (const p of prizes) { r -= p.weight; if (r < 0) { won = p; break; } }
        order.spin = {
          prize: won.label,
          code: 'WIN-' + crypto.randomBytes(3).toString('hex').toUpperCase(),
          redeemed: false,
        };
        saveState();
        return sendJson(res, 200, { prize: order.spin.prize, code: order.spin.code });
      }
    }

    if (parts[3] === 'service' && method === 'POST') {
      const type = ['waiter', 'water', 'bill'].includes(body.type) ? body.type : null;
      if (!type) return sendJson(res, 400, { error: 'Request ghalat hai.' });
      const table = Math.round(cleanNum(body.table, 1, cafe.tables, 1));
      const recent = cafe.service.find(s =>
        s.table === table && s.type === type && s.status === 'pending' && now() - s.createdAt < 5 * 60e3);
      if (recent) return sendJson(res, 200, { ok: true, already: true });
      cafe.service.push({ id: uid(), table, type, status: 'pending', createdAt: now() });
      saveState();
      return sendJson(res, 201, { ok: true });
    }

    if (parts[3] === 'reviews' && method === 'POST') {
      const stars = Math.round(cleanNum(body.stars, 1, 5, 0));
      if (!stars) return sendJson(res, 400, { error: 'Stars chunein.' });
      cafe.reviews.push({
        id: uid(), name: cleanStr(body.name, 60) || 'Customer',
        stars, text: cleanStr(body.text, 500), createdAt: now(),
      });
      saveState();
      return sendJson(res, 201, { ok: true });
    }

    if (parts[3] === 'loyalty' && method === 'GET') {
      const phone = normPhone(url.searchParams.get('phone'));
      const acc = cafe.loyaltyAccounts[phone];
      return sendJson(res, 200, {
        stamps: acc ? acc.stamps : 0,
        needed: cafe.loyalty.stampsNeeded, reward: cafe.loyalty.reward,
      });
    }
    return sendJson(res, 404, { error: 'Not found' });
  }

  return sendJson(res, 404, { error: 'Not found' });
}

/* ---------------- static + SPA routes ---------------- */
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
};
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname.startsWith('/api/')) return await api(req, res, url);
    // Static files from /public only (no path traversal).
    const rel = path.normalize(url.pathname).replace(/^(\.\.[/\\])+/, '');
    const file = path.join(PUBLIC_DIR, rel);
    if (file.startsWith(PUBLIC_DIR) && fs.existsSync(file) && fs.statSync(file).isFile()) {
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
      return fs.createReadStream(file).pipe(res);
    }
    // SPA fallback: /, /login, /signup, /admin, /master, /c/<slug>
    res.writeHead(200, { 'Content-Type': MIME['.html'] });
    return fs.createReadStream(path.join(PUBLIC_DIR, 'index.html')).pipe(res);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) sendJson(res, 500, { error: 'Server error. Dobara try karein.' });
  }
});
server.listen(PORT, () => {
  console.log(`Sahaas Menu running on http://localhost:${PORT}  (storage: ${sqliteDb ? 'node:sqlite' : 'JSON file'})`);
});
