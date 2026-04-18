/**
 * SHIELDX — APPLICATION LOGIC
 * Modules: Auth · Navigation · Phishing · Password · Vault · Scanner
 */

"use strict";

/* ================================================================
   HEX GRID CANVAS BACKGROUND
   ================================================================ */
(function initHexGrid() {
  const canvas = document.getElementById("hexCanvas");
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  let W, H, hexes = [];

  const HEX_R = 28, COLS_PAD = 3;

  function resize() {
    W = canvas.width  = window.innerWidth;
    H = canvas.height = window.innerHeight;
    buildHexes();
  }

  function buildHexes() {
    hexes = [];
    const rw = HEX_R * Math.sqrt(3);
    const rh = HEX_R * 2;
    const cols = Math.ceil(W / rw) + COLS_PAD;
    const rows = Math.ceil(H / (rh * 0.75)) + 2;
    for (let r = -1; r < rows; r++) {
      for (let c = -1; c < cols; c++) {
        const x = c * rw + (r % 2 === 0 ? 0 : rw / 2);
        const y = r * rh * 0.75;
        hexes.push({ x, y, alpha: Math.random() * 0.5 + 0.05, dir: Math.random() > 0.5 ? 1 : -1, speed: Math.random() * 0.003 + 0.001 });
      }
    }
  }

  function drawHex(x, y, r, alpha) {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const ang = Math.PI / 180 * (60 * i - 30);
      const px = x + r * Math.cos(ang);
      const py = y + r * Math.sin(ang);
      i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.strokeStyle = `rgba(200,195,186,${alpha})`;
    ctx.lineWidth = 0.5;
    ctx.stroke();
  }

  function animate() {
    ctx.clearRect(0, 0, W, H);
    hexes.forEach(h => {
      h.alpha += h.dir * h.speed;
      if (h.alpha > 0.55 || h.alpha < 0.02) h.dir *= -1;
      drawHex(h.x, h.y, HEX_R, h.alpha);
    });
    requestAnimationFrame(animate);
  }

  window.addEventListener("resize", resize);
  resize();
  animate();
})();

/* ================================================================
   CLOCK
   ================================================================ */
function startClock() {
  const el = document.getElementById("clock");
  function tick() {
    if (!el) return;
    const n = new Date();
    const pad = v => String(v).padStart(2, "0");
    el.textContent = `${pad(n.getHours())}:${pad(n.getMinutes())}:${pad(n.getSeconds())}`;
  }
  tick();
  setInterval(tick, 1000);
}

/* ================================================================
   STATE
   ================================================================ */
const S = {
  user: "",
  scans: 0,
  pwChecks: 0,
  vault: [],
  vaultUnlocked: false,
  masterPw: "",
  scanRunning: false,
  phishHistory: [],
};

// ========== BLOCKCHAIN + CRYPTO UTILS ==========

// SHA-256 hash (native browser crypto)
async function sha256(message) {
  const msgBuffer = new TextEncoder().encode(message);
  const hashBuffer = await crypto.subtle.digest('SHA-256', msgBuffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

// IndexedDB NoSQL wrapper
class ShieldXDB {
  constructor(dbName = 'shieldx', version = 1) {
    this.dbName = dbName;
    this.version = version;
    this.db = null;
  }

  async init() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(this.dbName, this.version);
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        this.db = req.result;
        resolve(this.db);
      };
      
      
req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('users')) {
          db.createObjectStore('users', { keyPath: 'username' });
        }
        if (!db.objectStoreNames.contains('logins')) {
          db.createObjectStore('logins', { keyPath: 'id', autoIncrement: true });
        }
        if (!db.objectStoreNames.contains('vault')) {
          db.createObjectStore('vault', { keyPath: 'title' });
        }
        if (!db.objectStoreNames.contains('blockchain')) {
          const store = db.createObjectStore('blockchain', { keyPath: 'index' });
          store.createIndex('hash', 'hash', { unique: true });
        }
      };

    });
  }

  async insert(storeName, data) {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction([storeName], 'readwrite');
      const store = tx.objectStore(storeName);
      const req = store.add(data);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async upsert(storeName, data) {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction([storeName], 'readwrite');
      const store = tx.objectStore(storeName);
      const req = store.put(data);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async getAll(storeName) {
    return new Promise((resolve, reject) => {
      const tx = this.db.transaction([storeName]);
      const store = tx.objectStore(storeName);
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
}

// Simple Blockchain
class Blockchain {
  constructor() {
    this.chain = [];
    this.difficulty = 2; // '00' prefix
  }

  async init() {
    const blocks = await shieldxDB.getAll('blockchain');
    this.chain = blocks.sort((a, b) => a.index - b.index);
    if (this.chain.length === 0) {
      await this.createGenesis();
    }
  }

  async createGenesis() {
    const genesisData = 'ShieldX Genesis Block';
    const dataHash = await sha256(genesisData);
    const block = {
      index: 0,
      timestamp: Date.now(),
      dataHash,
      prevHash: '0'.repeat(64),
      nonce: 0,
      hash: ''
    };
    block.hash = await this.calculateHash(block);
    await shieldxDB.upsert('blockchain', block);
    this.chain = [block];
  }

  calculateHash(block) {
    const str = `${block.index}${block.timestamp}${block.dataHash}${block.prevHash}${block.nonce}`;
    return sha256(str);
  }

  async addBlock(data) {
    const dataHash = await sha256(JSON.stringify(data));
    const newBlock = {
      index: this.chain.length,
      timestamp: Date.now(),
      dataHash,
      prevHash: this.chain.length > 0 ? this.chain[this.chain.length - 1].hash : '0'.repeat(64),
      nonce: 0,
      hash: ''
    };
    // Mine (simple nonce loop)
    while (true) {
      newBlock.hash = await this.calculateHash(newBlock);
      if (newBlock.hash.startsWith('0'.repeat(this.difficulty))) break;
      newBlock.nonce++;
    }
    await shieldxDB.upsert('blockchain', newBlock);
    this.chain.push(newBlock);
  }

  async isValid() {
    for (let i = 1; i < this.chain.length; i++) {
      const block = this.chain[i];
      if (block.hash !== await this.calculateHash(block)) return false;
      if (block.prevHash !== this.chain[i-1].hash) return false;
      if (!block.hash.startsWith('0'.repeat(this.difficulty))) return false;
    }
    return true;
  }
}

// Globals
let shieldxDB, blockchain;


/* ================================================================
   AUTH
   ================================================================ */
const USERS = {
  admin:   "shieldx",
  hacker:  "1337h4x0r",
  student: "college2024",
  user:    "password123",
};

const BOOT = [
  { t: "[ OK ]  Cryptographic modules loaded",          c: "boot-ok"   },
  { t: "[ OK ]  Phishing signature DB: v2025.04",       c: "boot-ok"   },
  { t: "[ OK ]  Threat intelligence feed connected",    c: "boot-ok"   },
  { t: "[ WARN ] Vault running in browser-local mode",  c: "boot-warn" },
  { t: "[ OK ]  Password entropy engine initialized",   c: "boot-ok"   },
  { t: "[ OK ]  Session authenticated — welcome",       c: "boot-ok"   },
];

function doLogin() {
  const user  = document.getElementById("lUser").value.trim();
  const pass  = document.getElementById("lPass").value;
  const errEl = document.getElementById("lError");
  const progEl= document.getElementById("lProgress");
  const barEl = document.getElementById("lBar");
  const logEl = document.getElementById("lLog");
  const btn   = document.getElementById("lBtn");

  errEl.classList.remove("show");

  if (!user || !pass) {
    errEl.textContent = "Credentials cannot be empty.";
    errEl.classList.add("show");
    return;
  }

  btn.disabled = true;
  btn.textContent = "VERIFYING…";
  progEl.classList.add("show");
  barEl.style.width = "0%";

  let pct = 0;
  const fill = setInterval(() => {
    pct += Math.random() * 20;
    barEl.style.width = Math.min(pct, 88) + "%";
  }, 140);

  setTimeout(() => {
    clearInterval(fill);

    if (USERS[user] !== pass) {
      barEl.style.width = "100%";
      barEl.style.background = "#C0392B";
      progEl.classList.remove("show");
      errEl.textContent = "Access denied — invalid credentials.";
      errEl.classList.add("show");
      btn.disabled  = false;
      btn.textContent = "AUTHENTICATE";
      setTimeout(() => { barEl.style.background = ""; barEl.style.width = "0%"; }, 1800);
      return;
    }

    barEl.style.width = "100%";
    progEl.classList.remove("show");
    logEl.classList.add("show");
    logEl.innerHTML = "";
    S.user = user;

    BOOT.forEach((line, i) => {
      setTimeout(() => {
        const d = document.createElement("div");
        d.className = `boot-line ${line.c}`;
        d.style.animationDelay = "0ms";
        d.textContent = line.t;
        logEl.appendChild(d);
        if (i === BOOT.length - 1) setTimeout(launchApp, 520);
      }, i * 190);
    });
  }, 1100);
}

async function launchApp() {
  document.getElementById("loginPage").style.display = "none";
  const app = document.getElementById("appPage");
  app.style.display = "block";

  document.getElementById("sbAvatar").textContent   = S.user[0].toUpperCase();
  document.getElementById("sbUsername").textContent = S.user.charAt(0).toUpperCase() + S.user.slice(1);
  document.getElementById("tbUser").textContent     = S.user.toUpperCase();

  startClock();

  // Init blockchain & DB
  try {
    shieldxDB = new ShieldXDB();
    await shieldxDB.init();
    blockchain = new Blockchain();
    await blockchain.init();
    console.log('Blockchain ready. Chain length:', blockchain.chain.length);
  } catch (e) {
    console.error('DB init failed:', e);
  }
}

function doLogout() {
  Object.assign(S, { user:"", scans:0, pwChecks:0, vault:[], vaultUnlocked:false, masterPw:"", scanRunning:false, phishHistory:[] });
  document.getElementById("appPage").style.display  = "none";
  document.getElementById("loginPage").style.display= "flex";
  document.getElementById("lUser").value = "";
  document.getElementById("lPass").value = "";
  document.getElementById("lError").classList.remove("show");
  document.getElementById("lLog").classList.remove("show");
  document.getElementById("lProgress").classList.remove("show");
  document.getElementById("lBar").style.width = "0%";
  document.getElementById("lBtn").textContent = "AUTHENTICATE";
  document.getElementById("lBtn").disabled    = false;
}

/* ================================================================
   NAVIGATION
   ================================================================ */
const PANEL_META = {
  dashboard: { title: "Dashboard",         bc: "shieldx / overview" },
  phishing:  { title: "Phishing Detector", bc: "shieldx / phishing" },
  password:  { title: "Password Checker",  bc: "shieldx / password" },
  storage:   { title: "Secure Storage",    bc: "shieldx / vault"    },
  scanner:   { title: "Virus Scanner",     bc: "shieldx / scanner"  },
};

function nav(id) {
  document.querySelectorAll(".panel").forEach(p => p.classList.remove("active"));
  document.querySelectorAll(".nav-btn").forEach(b => b.classList.remove("active"));
  document.getElementById("panel-" + id).classList.add("active");
  const btn = document.querySelector(`[data-nav="${id}"]`);
  if (btn) btn.classList.add("active");

  const m = PANEL_META[id];
  if (m) {
    document.getElementById("tbTitle").textContent = m.title;
    const bc = document.getElementById("tbBc");
    bc.innerHTML = m.bc.replace("shieldx", "<span>shieldx</span>");
  }
}

/* ================================================================
   PHISHING DETECTOR
   ================================================================ */
const SUSP_TLDS = [".tk",".xyz",".ru",".click",".ml",".ga",".cf",".gq",".pw",".cc",".top",".icu",".biz"];
const SUSP_KW   = ["verify","secure","login","account","update","billing","confirm","suspend","alert","restore","validate","signin"];
const TRUSTED   = ["google.com","github.com","microsoft.com","apple.com","amazon.com","cloudflare.com","facebook.com","twitter.com","linkedin.com","netflix.com","youtube.com","openai.com"];
const BRANDS    = ["paypal","apple","netflix","google","amazon","microsoft","facebook","instagram","bank","chase","hdfc","sbi","icici","binance"];

function setURL(url) { document.getElementById("phishInput").value = url; }

function runPhish() {
  const raw = document.getElementById("phishInput").value.trim();
  if (!raw) return;

  const loader = document.getElementById("phishLoader");
  const result = document.getElementById("phishResult");
  loader.classList.add("show");
  result.classList.remove("visible");

  setTimeout(() => {
    loader.classList.remove("show");
    const res = analyzeURL(raw);
    renderPhish(raw, res);
    S.phishHistory.unshift({ url: raw, res });
    S.scans++;
    const el = document.getElementById("dStatScans");
    if (el) el.textContent = S.scans;
    renderHistory();
  }, 950);
}

function analyzeURL(url) {
  let score = 0;
  const signals = [];
  const lurl = url.toLowerCase();

  let domain = "";
  try { domain = new URL(url.startsWith("http") ? url : "https://" + url).hostname; }
  catch (e) { domain = url; }

  // HTTPS
  if (!url.startsWith("https://")) {
    score += 20;
    signals.push({ label: "Protocol", val: "Unencrypted HTTP", bad: true });
  } else {
    signals.push({ label: "Protocol", val: "HTTPS Encrypted", bad: false });
  }

  // Trusted domain
  const trusted = TRUSTED.some(t => domain === t || domain.endsWith("." + t));
  if (trusted) {
    score -= 30;
    signals.push({ label: "Domain Reputation", val: "Globally Trusted", bad: false });
  }

  // TLD risk
  const badTLD = SUSP_TLDS.find(t => domain.endsWith(t));
  if (badTLD) {
    score += 35;
    signals.push({ label: "TLD Risk", val: `${badTLD} (high-risk)`, bad: true });
  } else {
    signals.push({ label: "TLD Check", val: "Standard TLD", bad: false });
  }

  // Brand spoof
  const brand = BRANDS.find(b => lurl.includes(b) && !trusted);
  if (brand) {
    score += 30;
    signals.push({ label: "Brand Spoof", val: `${brand.toUpperCase()} impersonated`, bad: true });
  }

  // Keywords
  const kwHits = SUSP_KW.filter(k => lurl.includes(k)).length;
  if (kwHits >= 2) { score += 20; signals.push({ label: "Keywords", val: `${kwHits} suspicious found`, bad: true }); }
  else if (kwHits === 1) { score += 8; signals.push({ label: "Keyword", val: "1 sensitive term", bad: true }); }

  // Subdomain depth
  const subs = (domain.match(/\./g) || []).length - 1;
  if (subs >= 2) { score += 15; signals.push({ label: "Subdomains", val: `${subs} levels deep`, bad: true }); }

  // Numbers in domain name
  if (/\d/.test(domain.replace(/\.[^.]+$/, "")) && !trusted) {
    score += 10;
    signals.push({ label: "Domain Format", val: "Digits detected", bad: true });
  }

  // IP address URL
  if (/^https?:\/\/\d{1,3}(\.\d{1,3}){3}/.test(url)) {
    score += 40;
    signals.push({ label: "IP URL", val: "Raw IP address", bad: true });
  }

  score = Math.max(0, Math.min(100, score));
  while (signals.length < 4) signals.push({ label: "Additional Check", val: "Passed", bad: false });

  let level, verdict;
  if      (trusted && score < 20) { level = "safe";   verdict = "Safe — Trusted Domain"; }
  else if (score < 25)             { level = "safe";   verdict = "Likely Safe"; }
  else if (score < 55)             { level = "warn";   verdict = "Suspicious — Proceed with Caution"; }
  else                             { level = "danger"; verdict = "High Risk — Likely Phishing"; }

  return { score, level, verdict, signals: signals.slice(0, 4), domain };
}

function renderPhish(url, res) {
  const el = document.getElementById("phishResult");
  const hd = document.getElementById("phishHead");
  const sg = document.getElementById("phishSignals");

  const pal = {
    safe:   { bg: "rgba(46,125,82,0.08)",  text: "#4CAF82", fill: "#2E7D52", border: "rgba(46,125,82,0.2)"  },
    warn:   { bg: "rgba(183,134,11,0.08)", text: "#E5AA20", fill: "#B7860B", border: "rgba(183,134,11,0.2)" },
    danger: { bg: "rgba(192,57,43,0.08)",  text: "#E05252", fill: "#C0392B", border: "rgba(192,57,43,0.2)"  },
  }[res.level];

  hd.style.cssText = `background:${pal.bg};border-bottom:1px solid ${pal.border}`;
  hd.innerHTML = `
    <div>
      <div class="result-verdict" style="color:${pal.text}">${res.verdict}</div>
      <div class="result-domain">${res.domain}</div>
    </div>
    <span class="badge badge-${res.level === "safe" ? "safe" : res.level === "warn" ? "warn" : "danger"}">${res.score}% risk</span>
  `;

  sg.innerHTML = res.signals.map(s => `
    <div class="signal">
      <div class="sig-dot" style="background:${s.bad ? "#C0392B" : "#2E7D52"}"></div>
      <div>
        <div class="sig-label">${s.label}</div>
        <div class="sig-val">${s.val}</div>
      </div>
    </div>
  `).join("");

  document.getElementById("phishRiskPct").textContent = res.score + "%";
  const fill = document.getElementById("phishRiskFill");
  fill.style.cssText = `width:0%;background:${pal.fill}`;
  setTimeout(() => { fill.style.width = res.score + "%"; }, 60);

  el.classList.add("visible");
}

function renderHistory() {
  const el = document.getElementById("phishHistory");
  if (!S.phishHistory.length) {
    el.innerHTML = '<div class="empty">No scans yet — enter a URL above to begin</div>';
    return;
  }
  el.innerHTML = S.phishHistory.slice(0, 6).map(h => {
    const dot   = { safe: "#2E7D52", warn: "#B7860B", danger: "#C0392B" }[h.res.level];
    const badge = { safe: "badge-safe", warn: "badge-warn", danger: "badge-danger" }[h.res.level];
    const lbl   = { safe: "Safe", warn: "Suspicious", danger: "Danger" }[h.res.level];
    return `<div class="hist-item">
      <div class="sig-dot" style="background:${dot};margin-top:0;flex-shrink:0"></div>
      <span class="hist-url">${h.url}</span>
      <span class="badge ${badge}">${lbl}</span>
    </div>`;
  }).join("");
}

/* ================================================================
   PASSWORD CHECKER
   ================================================================ */
let pwShown = false;

function togglePwVis() {
  pwShown = !pwShown;
  document.getElementById("pwInput").type = pwShown ? "text" : "password";
}

function onPwInput() {
  const pw = document.getElementById("pwInput").value;
  S.pwChecks++;
  const el = document.getElementById("dStatPw");
  if (el) el.textContent = S.pwChecks;

  if (!pw) { resetPwUI(); return; }

  const has = {
    len:  pw.length >= 8,
    up:   /[A-Z]/.test(pw),
    lo:   /[a-z]/.test(pw),
    num:  /[0-9]/.test(pw),
    sym:  /[^A-Za-z0-9]/.test(pw),
    long: pw.length >= 12,
  };

  // Criteria checks
  const map = { len:"cr-len", up:"cr-up", lo:"cr-lo", num:"cr-num", sym:"cr-sym", long:"cr-long" };
  for (const [k, v] of Object.entries(has)) {
    const el = document.getElementById(map[k]);
    if (!el) continue;
    el.classList.toggle("met", v);
    el.querySelector(".criterion-check").textContent = v ? "✓" : "";
  }

  // Entropy
  let pool = 0;
  if (has.lo)  pool += 26;
  if (has.up)  pool += 26;
  if (has.num) pool += 10;
  if (has.sym) pool += 32;
  if (!pool)   pool  = 26;

  const entropy = Math.round(pw.length * Math.log2(pool));
  document.getElementById("pwEntropy").textContent = entropy;
  document.getElementById("pwLen").textContent     = pw.length;
  document.getElementById("pwPool").textContent    = pool;

  // Crack time
  const secs = Math.pow(pool, pw.length) / 1e10;
  document.getElementById("pwCrack").textContent = fmtTime(secs);
  document.getElementById("pwCrack").style.fontSize = secs > 1e9 ? "18px" : "28px";

  // Score
  const met = Object.values(has).filter(Boolean).length;
  let pct, color, label;
  if      (met <= 1) { pct =  12; color = "#C0392B"; label = "Very Weak"; }
  else if (met === 2) { pct =  28; color = "#C0392B"; label = "Weak"; }
  else if (met === 3) { pct =  50; color = "#B7860B"; label = "Fair"; }
  else if (met === 4) { pct =  70; color = "#B7860B"; label = "Good"; }
  else if (met === 5) { pct =  88; color = "#2E7D52"; label = "Strong"; }
  else                { pct = 100; color = "#2E7D52"; label = "Very Strong"; }

  const fill  = document.getElementById("pwStrengthFill");
  fill.style.width      = pct + "%";
  fill.style.background = color;

  const lbl = document.getElementById("pwStrengthLabel");
  lbl.textContent  = label;
  lbl.style.color  = color;

  const badge = document.getElementById("pwStrengthBadge");
  badge.style.display = "inline-flex";
  const bc = met >= 5 ? "badge-safe" : met >= 3 ? "badge-warn" : "badge-danger";
  badge.className   = "badge " + bc;
  badge.textContent = label;

  // Tips
  const tips = [];
  if (!has.len)  tips.push("Use at least 8 characters");
  if (!has.up)   tips.push("Add uppercase letters (A–Z)");
  if (!has.lo)   tips.push("Add lowercase letters (a–z)");
  if (!has.num)  tips.push("Include numbers (0–9)");
  if (!has.sym)  tips.push("Add special characters: !@#$%^&*");
  if (!has.long) tips.push("Use 12+ characters for strong security");
  if (/password|123|qwerty|abc/i.test(pw)) tips.push("Avoid common predictable patterns");

  document.getElementById("pwTips").innerHTML = tips.length
    ? tips.map(t => `<div style="display:flex;align-items:center;gap:10px;padding:6px 0;border-bottom:1px solid var(--bdr-subtle);font-family:var(--ff-mono);font-size:11px;color:var(--gr-100)"><span style="color:var(--ow-400);font-size:12px">→</span>${t}</div>`).join("")
    : `<div style="font-family:var(--ff-mono);font-size:11px;color:#4CAF82;padding:6px 0">No weaknesses detected — excellent password choice.</div>`;
}

function fmtTime(s) {
  if (s < 1)        return "<1 sec";
  if (s < 60)       return Math.round(s) + " sec";
  if (s < 3600)     return Math.round(s / 60) + " min";
  if (s < 86400)    return Math.round(s / 3600) + " hrs";
  if (s < 2.6e6)    return Math.round(s / 86400) + " days";
  if (s < 3.15e7)   return Math.round(s / 2.6e6) + " months";
  if (s < 3.15e9)   return Math.round(s / 3.15e7) + " years";
  if (s < 3.15e12)  return Math.round(s / 3.15e9) + "K yrs";
  return "∞";
}

function resetPwUI() {
  document.getElementById("pwStrengthFill").style.width = "0%";
  document.getElementById("pwStrengthLabel").textContent = "Enter a password";
  document.getElementById("pwStrengthLabel").style.color = "var(--gr-300)";
  document.getElementById("pwStrengthBadge").style.display = "none";
  document.getElementById("pwEntropy").textContent = "0";
  document.getElementById("pwLen").textContent     = "0";
  document.getElementById("pwPool").textContent    = "0";
  document.getElementById("pwCrack").textContent   = "—";
  ["cr-len","cr-up","cr-lo","cr-num","cr-sym","cr-long"].forEach(id => {
    const el = document.getElementById(id);
    if (el) { el.classList.remove("met"); el.querySelector(".criterion-check").textContent = ""; }
  });
  document.getElementById("pwTips").innerHTML = `<div style="font-family:var(--ff-mono);font-size:11px;color:var(--gr-300)">Analysis will appear here as you type.</div>`;
}

/* ================================================================
   SECURE STORAGE (XOR encryption — demo grade)
   ================================================================ */
function xEnc(text, key) {
  return btoa(text.split("").map((c, i) => String.fromCharCode(c.charCodeAt(0) ^ key.charCodeAt(i % key.length))).join(""));
}
function xDec(enc, key) {
  try {
    return atob(enc).split("").map((c, i) => String.fromCharCode(c.charCodeAt(0) ^ key.charCodeAt(i % key.length))).join("");
  } catch { return null; }
}

function saveVault() {
  localStorage.setItem("sx3_vault", xEnc(JSON.stringify(S.vault), S.masterPw));
}

function unlockVault() {
  const pw  = document.getElementById("vaultPwInput").value;
  const msg = document.getElementById("vaultMsg");
  if (!pw) { msg.style.color = "#C0392B"; msg.textContent = "Please enter your master password."; return; }

  const stored = localStorage.getItem("sx3_vault");
  if (!stored) {
    S.masterPw = pw; S.vault = []; S.vaultUnlocked = true;
    saveVault();
    showVaultOpen();
    return;
  }

  const dec = xDec(stored, pw);
  try {
    S.vault = JSON.parse(dec);
    S.masterPw = pw;
    S.vaultUnlocked = true;
    showVaultOpen();
  } catch {
    msg.style.color = "#C0392B";
    msg.textContent = "Incorrect master password — access denied.";
  }
}

function setMaster() {
  const pw  = document.getElementById("vaultPwInput").value;
  const msg = document.getElementById("vaultMsg");
  if (!pw || pw.length < 4) { msg.style.color = "#B7860B"; msg.textContent = "Minimum 4 characters required."; return; }
  S.masterPw = pw; S.vault = []; S.vaultUnlocked = true;
  saveVault();
  showVaultOpen();
}

function showVaultOpen() {
  document.getElementById("vaultLock").style.display  = "none";
  document.getElementById("vaultOpen").style.display  = "block";
  renderVault();
}

function lockVault() {
  S.vaultUnlocked = false; S.masterPw = "";
  document.getElementById("vaultOpen").style.display  = "none";
  document.getElementById("vaultLock").style.display  = "block";
  document.getElementById("vaultPwInput").value = "";
  document.getElementById("vaultMsg").textContent = "";
}

function renderVault() {
  const cnt = S.vault.length;
  document.getElementById("vaultItemCount").textContent = cnt + " item" + (cnt !== 1 ? "s" : "");
  const el = document.getElementById("dStatVault");
  if (el) el.textContent = cnt;

  const grid = document.getElementById("vaultGrid");
  if (!cnt) { grid.innerHTML = '<div class="empty">No items stored yet — click Add Item to begin</div>'; return; }

  grid.innerHTML = '<div class="vault-item-grid">' +
    S.vault.map((item, i) => {
      const typeLabel = item.type === "note" ? "Secure Note" : item.type === "card" ? "Card Info" : "Password";
      const masked    = item.type === "note" ? (item.note || "").slice(0, 32) + "…" : "••••••••";
      return `<div class="vault-item">
        <div class="vault-item-type">${typeLabel}</div>
        <div class="vault-item-title">${item.title || "Untitled"}</div>
        ${item.username ? `<div class="vault-item-user">${item.username}</div>` : ""}
        <div class="vault-item-val" id="vi-${i}">${masked}</div>
        <div class="vault-item-actions">
          <button class="icon-btn" onclick="revealVI(${i})">Show</button>
          <button class="icon-btn" onclick="copyVI(${i})" id="vib-${i}">Copy</button>
          <button class="icon-btn del" onclick="deleteVI(${i})">Delete</button>
        </div>
      </div>`;
    }).join("") + "</div>";
}

// ========== BLOCKCHAIN VIEWER ==========

let chainViewerVisible = false;

function toggleChainViewer() {
  chainViewerVisible = !chainViewerVisible;
  const viewer = document.getElementById("chainViewer");
  const stats = document.getElementById("dbStats");
  const btn = event.target.closest('button') || event.target;
  
  if (chainViewerVisible) {
    btn.textContent = "Hide Blockchain";
    viewer.style.display = "block";
    stats.style.display = "block";
    renderChainViewer();
  } else {
    btn.textContent = "View Blockchain";
    viewer.style.display = "none";
    stats.style.display = "none";
  }
}

async function renderChainViewer() {
  if (!blockchain || !shieldxDB) return;
  
  try {
    const chain = blockchain.chain;
    const isValidChain = await blockchain.isValid();
    const logins = await shieldxDB.getAll('logins');
    const vaultItems = await shieldxDB.getAll('vault');
    
    // Stats
    document.getElementById("chainSummary").innerHTML = `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;font-size:13px;font-family:var(--ff-mono)">
        <div>Chain Length: <span style="color:var(--ow-100);font-weight:600">${chain.length}</span></div>
        <div>Integrity: <span class="badge ${isValidChain ? 'badge-safe' : 'badge-danger'}">${isValidChain ? 'VALID' : 'TAMPERED'}</span></div>
        <div>Logins: <span style="color:var(--ow-100);font-weight:600">${logins.length}</span></div>
        <div>Vault Items: <span style="color:var(--ow-100);font-weight:600">${vaultItems.length}</span></div>
        <div style="grid-column:1/-1;margin-top:8px"><button class="btn btn-secondary" onclick="exportChain()">Export Chain JSON</button></div>
      </div>
    `;
    
    // Chain list (last 10)
    const recent = chain.slice(-10).reverse();
    document.getElementById("chainList").innerHTML = recent.map(block => {
      const type = block.dataHash ? (block.dataHash.includes('login') ? '🔐 Login' : '🛡️ Vault') : '🌱 Genesis';
      const hashShort = block.hash.slice(0, 16) + '...';
      const prevShort = block.prevHash.slice(0, 16) + '...';
      return `
        <div class="chain-block" style="display:flex;align-items:center;gap:12px;padding:12px 16px;border:1px solid var(--bdr-subtle);border-radius:var(--r-md);margin-bottom:4px;font-family:var(--ff-mono);font-size:11px">
          <div style="width:36px;font-weight:600;color:var(--gr-300)">#${block.index}</div>
          <div style="flex:1"><span style="color:var(--gr-100)">Type:</span> ${type}</div>
          <div style="flex:1"><span style="color:var(--gr-100)">Hash:</span> ${hashShort}</div>
          <div style="flex:1"><span style="color:var(--gr-100)">Prev:</span> ${prevShort}</div>
          <div style="flex:1"><span style="color:var(--gr-100)">Nonce:</span> ${block.nonce}</div>
        </div>
      `;
    }).join('') || '<div style="text-align:center;color:var(--gr-300);padding:20px">No blocks yet</div>';
  } catch (e) {
    document.getElementById("chainList").innerHTML = '<div style="color:#C0392B;padding:20px">Error loading chain</div>';
  }
}

async function exportChain() {
  if (!blockchain) return;
  const chainData = blockchain.chain;
  const blob = new Blob([JSON.stringify(chainData, null, 2)], {type: 'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `shieldx-chain-${Date.now()}.json`;
  a.click();
  URL.revokeObjectURL(url);
}


function revealVI(i) {
  const el   = document.getElementById("vi-" + i);
  const item = S.vault[i];
  const val  = item.type === "note" ? item.note : item.value;
  const masked = item.type === "note" ? (item.note||"").slice(0,32)+"…" : "••••••••";
  if (el.textContent.includes("•") || el.textContent.endsWith("…")) {
    el.textContent = val; el.style.color = "var(--ow-200)";
  } else {
    el.textContent = masked; el.style.color = "var(--gr-200)";
  }
}

function copyVI(i) {
  const item = S.vault[i];
  const val  = item.type === "note" ? item.note : item.value;
  navigator.clipboard.writeText(val).then(() => {
    const btn = document.getElementById("vib-" + i);
    if (btn) { btn.textContent = "Copied!"; setTimeout(() => { btn.textContent = "Copy"; }, 1600); }
  });
}

function deleteVI(i) {
  if (!confirm("Delete this vault item?")) return;
  S.vault.splice(i, 1); saveVault(); renderVault();
}

// Modal
let mType = "password";

function openModal() { document.getElementById("vaultModal").classList.add("open"); }
function closeModal() { document.getElementById("vaultModal").classList.remove("open"); }

function setMType(type, btn) {
  mType = type;
  document.querySelectorAll(".type-btn").forEach(b => b.classList.remove("active"));
  btn.classList.add("active");
  document.getElementById("mFieldUser").style.display = type === "note" ? "none" : "block";
  document.getElementById("mFieldVal").style.display  = type === "note" ? "none" : "block";
  document.getElementById("mFieldNote").style.display = type === "note" ? "block" : "none";
}

async function saveVI() {
  const title = document.getElementById("mTitle").value.trim();
  if (!title) { alert("Please enter a title."); return; }
  const item = { type: mType, title };
  if (mType === "note") { item.note = document.getElementById("mNote").value; }
  else { item.username = document.getElementById("mUser").value; item.value = document.getElementById("mVal").value; }
  
  try {
    const itemData = JSON.stringify(item);
    const itemHash = await sha256(itemData);
    await shieldxDB.upsert('vault', { title, hash: itemHash, data: itemData });
    await blockchain.addBlock({ type: 'vault', title, itemHash });
    console.log('Vault item hashed & block mined');
  } catch (e) {
    console.error('Vault block failed:', e);
    alert('Blockchain save failed, item added locally only.');
  }
  
  S.vault.push(item); saveVault(); renderVault();
  document.getElementById("mTitle").value = "";
  document.getElementById("mUser").value  = "";
  document.getElementById("mVal").value   = "";
  document.getElementById("mNote").value  = "";
  closeModal();
}

/* ================================================================
   VIRUS SCANNER
   ================================================================ */
const SCAN_STEPS = [
  "Initializing kernel scanner module…",
  "Enumerating running processes…",
  "Checking startup registry entries…",
  "Scanning /tmp and cache directories…",
  "Analyzing browser extension manifests…",
  "Running signature database comparison…",
  "Performing heuristic behavioral analysis…",
  "Checking network socket connections…",
  "Cross-referencing threat intelligence feed…",
  "Compiling threat report…",
];

const THREAT_POOL = [
  { name: "Adware.GenericPUP.A",       path: "/tmp/.update_cache",             risk: "low"    },
  { name: "Trojan.FakeAV.Win32",        path: "C:\\System32\\svchost32.exe",    risk: "high"   },
  { name: "Spyware.KeyLogger.v2",       path: "C:\\Program Files\\log32.dll",   risk: "high"   },
  { name: "Backdoor.Remcos.RAT",        path: "/downloads/crack_setup.exe",     risk: "high"   },
  { name: "PUP.BrowserHijack.Ext",     path: "Chrome Ext: ID a3f9xk28",       risk: "medium" },
  { name: "Worm.AutoRun.USB.B",        path: "D:\\autorun.inf",                risk: "medium" },
  { name: "Ransomware.Locky.Dropper",  path: "/tmp/.run_update.sh",            risk: "high"   },
  { name: "Miner.CryptoHive.Hidden",   path: "Browser script injection",      risk: "medium" },
];

function startScan() {
  if (S.scanRunning) return;
  S.scanRunning = true;

  const resultsEl = document.getElementById("scanResults");
  resultsEl.classList.remove("show");

  const heroEl = document.getElementById("scannerHero");
  heroEl.style.pointerEvents = "none";
  document.getElementById("scanReticle").classList.add("spinning");
  document.getElementById("scanHeroTitle").textContent = "Scanning your device…";
  document.getElementById("scanHeroSub").textContent   = "Please wait — analyzing system components";

  const progEl = document.getElementById("scanProgress");
  progEl.classList.add("show");

  let step = 0;
  const iv = setInterval(() => {
    const pct = Math.round((step / SCAN_STEPS.length) * 100);
    document.getElementById("scanFill").style.width   = pct + "%";
    document.getElementById("scanLogText").textContent = `[${String(step).padStart(2,"0")}/${SCAN_STEPS.length}] ${SCAN_STEPS[step] || "Complete"}`;
    step++;
    if (step >= SCAN_STEPS.length) {
      clearInterval(iv);
      document.getElementById("scanFill").style.width = "100%";
      setTimeout(finishScan, 500);
    }
  }, 360);
}

function finishScan() {
  const nThreats = Math.random() > 0.42 ? Math.floor(Math.random() * 3) + 1 : 0;
  const threats  = nThreats ? [...THREAT_POOL].sort(() => Math.random() - 0.5).slice(0, nThreats) : [];
  const scanned  = Math.floor(Math.random() * 50000) + 70000;

  document.getElementById("scanProgress").classList.remove("show");
  document.getElementById("scanReticle").classList.remove("spinning");
  document.getElementById("scannerHero").style.pointerEvents = "auto";

  const allClear = threats.length === 0;
  document.getElementById("scanHeroTitle").textContent = allClear ? "Scan Complete — Device Clean" : `Scan Complete — ${threats.length} Threat${threats.length > 1 ? "s" : ""} Found`;
  document.getElementById("scanHeroSub").textContent   = allClear ? "No threats detected. Run another scan anytime." : "Review the threats below and take action immediately.";

  const high = threats.filter(t => t.risk === "high").length;
  const med  = threats.filter(t => t.risk === "medium").length;
  const low  = threats.filter(t => t.risk === "low").length;

  document.getElementById("scanSummary").innerHTML = `
    <div class="scan-stat"><span class="scan-stat-num">${scanned.toLocaleString()}</span><div class="scan-stat-lbl">Files Scanned</div></div>
    <div class="scan-stat"><span class="scan-stat-num" style="color:${high ? "#E05252" : "#4CAF82"}">${high}</span><div class="scan-stat-lbl">High Risk</div></div>
    <div class="scan-stat"><span class="scan-stat-num" style="color:${med  ? "#E5AA20" : "#4CAF82"}">${med}</span><div class="scan-stat-lbl">Medium Risk</div></div>
    <div class="scan-stat"><span class="scan-stat-num" style="color:#4CAF82">${low}</span><div class="scan-stat-lbl">Low Risk</div></div>
  `;

  const threatEl = document.getElementById("threatList");
  if (threats.length) {
    threatEl.innerHTML = threats.map(t => {
      const col   = { high: "#C0392B", medium: "#B7860B", low: "#2E7D52" }[t.risk];
      const badge = { high: "badge-danger", medium: "badge-warn", low: "badge-safe" }[t.risk];
      return `<div class="threat-row">
        <div class="threat-dot" style="background:${col}"></div>
        <div><div class="threat-name">${t.name}</div><div class="threat-path">${t.path}</div></div>
        <span class="badge ${badge}">${t.risk}</span>
      </div>`;
    }).join("") + `
      <div class="btn-row" style="margin-top:20px">
        <button class="btn btn-danger" onclick="quarantineAll()">Quarantine All</button>
        <button class="btn btn-secondary" onclick="resetScan()">Scan Again</button>
      </div>`;
  } else {
    threatEl.innerHTML = `
      <div style="text-align:center;padding:28px 20px;background:var(--clr-safe-b);border:1px solid rgba(46,125,82,0.25);border-radius:var(--r-md)">
        <div style="font-family:var(--ff-serif);font-size:24px;color:#4CAF82;margin-bottom:6px">All Clear</div>
        <div style="font-family:var(--ff-mono);font-size:11px;color:var(--gr-100)">No threats detected on your device.</div>
      </div>
      <div class="btn-row" style="margin-top:16px;justify-content:center">
        <button class="btn btn-secondary" onclick="resetScan()">Scan Again</button>
      </div>`;
  }

  document.getElementById("scanResults").classList.add("show");
  S.scanRunning = false;
}

function quarantineAll() {
  document.getElementById("threatList").innerHTML = `
    <div style="text-align:center;padding:28px 20px;background:var(--clr-safe-b);border:1px solid rgba(46,125,82,0.25);border-radius:var(--r-md)">
      <div style="font-family:var(--ff-serif);font-size:24px;color:#4CAF82;margin-bottom:6px">Quarantine Complete</div>
      <div style="font-family:var(--ff-mono);font-size:11px;color:var(--gr-100)">All detected threats have been isolated and neutralized.</div>
    </div>
    <div class="btn-row" style="margin-top:16px;justify-content:center">
      <button class="btn btn-secondary" onclick="resetScan()">Scan Again</button>
    </div>`;
}

function resetScan() {
  document.getElementById("scanResults").classList.remove("show");
  document.getElementById("scanHeroTitle").textContent = "Click to Start Full System Scan";
  document.getElementById("scanHeroSub").textContent   = "Simulates scanning your device for malware, spyware and vulnerabilities";
}

/* ================================================================
   COUNTER ANIMATION
   ================================================================ */
function animCount(id, target, dur) {
  const el = document.getElementById(id);
  if (!el) return;
  let v = 0;
  const step = target / (dur / 40);
  const iv = setInterval(() => {
    v += step;
    if (v >= target) { el.textContent = Math.round(target).toLocaleString(); clearInterval(iv); return; }
    el.textContent = Math.round(v).toLocaleString();
  }, 40);
}

/* ================================================================
   INIT
   ================================================================ */
document.addEventListener("DOMContentLoaded", () => {
  // Key listeners
  document.getElementById("lPass").addEventListener("keydown", e => { if (e.key === "Enter") doLogin(); });
  document.getElementById("phishInput").addEventListener("keydown", e => { if (e.key === "Enter") runPhish(); });
  document.getElementById("vaultPwInput").addEventListener("keydown", e => { if (e.key === "Enter") unlockVault(); });

  // Animate login stats
  setTimeout(() => {
    animCount("lStat1", 18432, 1600);
    animCount("lStat2", 142897, 2000);
    animCount("lStat3", 5241, 1400);
  }, 300);

  // Init password UI
  resetPwUI();
  renderHistory();
});
async function sendData() {
    const url = document.getElementById("phishInput").value;

    const res = await fetch("http://localhost:5000/save-url", {
        method: "POST",
        headers: {
            "Content-Type": "application/json"
        },
        body: JSON.stringify({ url: url })
    });

    const data = await res.json();
    console.log(data);
}