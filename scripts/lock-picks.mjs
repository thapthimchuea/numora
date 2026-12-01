// ล็อกชุดลุ้นของงวดถัดไป (หวยรัฐบาลไทย) ลง data/picks.json ก่อนเวลาออกรางวัล
// - set  = เลข 2 ตัว 20 ตัว (ใช้กับ 2 ตัวล่าง / 2 ตัวบน / บนหรือล่าง) 10 ตัวแรกคือชุด 10
// - set3 = เลข 3 ตัว 20 ตัว (ใช้กับ 3 ตัวบน = 3 ตัวท้ายของรางวัลที่ 1)
// - ใช้สูตรผสมผสานตัวเดียวกับในแอป (ดึงโค้ดคำนวณจาก app.js โดยตรง จึงได้เลขเหมือนในแอปเสมอ)
// - ใช้เฉพาะผลที่ออกแล้ว ณ ตอนล็อก · ล็อกแล้วไม่เขียนทับ · เลยเวลาออกแล้วจะไม่ล็อกย้อนหลัง
// ใช้:  node scripts/lock-picks.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const ROOT = new URL('../', import.meta.url);
const APP = new URL('app.js', ROOT), DRAWS = new URL('data/draws.json', ROOT), PICKS = new URL('data/picks.json', ROOT);
const LOCK_MARGIN_MIN = 5; // ต้องล็อกก่อนเวลาเริ่มออกรางวัลอย่างน้อย 5 นาที

function loadCore() {
  const src = readFileSync(APP, 'utf8');
  const cut = src.indexOf('const APP_CREDIT');
  if (cut < 0) throw new Error('ไม่พบจุดตัดใน app.js');
  const React = { useState() {}, useMemo() {}, useEffect() {}, useRef() {}, createElement() {}, createContext: v => ({ v }), useContext() {} };
  // formulaName ใช้แค่ทำข้อความอธิบาย (อยู่หลังจุดตัด) → ใส่ตัวแทนไว้
  const code = 'const formulaName = x => x;\n' + src.slice(0, cut) + '\nreturn { BASE_DRAWS, FORMULAS, F3, predict, predict3, perfLucky, comboLucky, all3Lucky, spread3, mergeDraws, makeDraw, keyOf, getNextDrawDate, DRAW_HOUR, DRAW_MIN };';
  return new Function('React', 'localStorage', 'window', 'navigator', 'document', code)(React, { getItem: () => null, setItem() {} }, {}, {}, {});
}

const pad = (n, w = 2) => String(n).padStart(w, '0');
const kd = k => new Date(+k.slice(0, 4), +k.slice(4, 6) - 1, +k.slice(6, 8));

const C = loadCore();
const db = JSON.parse(readFileSync(DRAWS, 'utf8'));
const have = new Set(C.BASE_DRAWS.map(d => d.id));
const online = (db.draws || []).filter(r => /^\d{8}$/.test(r.d) && /^\d{6}$/.test(r.f) && /^\d{2}$/.test(r.l) && !have.has(r.d))
  .map(r => C.makeDraw(kd(r.d), r.f, r.l, 'online'));
// ใช้ข้อมูลชุดเดียวกับแอป: ผลในแอป + data/archive.json (ย้อนหลังเพิ่ม) + data/draws.json (ผลใหม่ออนไลน์)
const AR = new URL('data/archive.json', ROOT);
const archive = existsSync(AR) ? (JSON.parse(readFileSync(AR, 'utf8')).draws || []).filter(r => r && /^\d{8}$/.test(r.d) && /^\d{6}$/.test(r.f) && /^\d{2}$/.test(r.l)).map(r => C.makeDraw(kd(r.d), r.f, r.l, 'archive')) : [];
const draws = C.mergeDraws(C.mergeDraws(C.BASE_DRAWS, archive), online);
// เลขท้าย 3 ตัวย้อนหลัง (เหมือนในแอป: data/last3.json แล้วเสริมด้วย data/prizes.json)
const L3 = {};
{
  const f = new URL('data/last3.json', ROOT), g = new URL('data/prizes.json', ROOT);
  if (existsSync(f)) Object.entries(JSON.parse(readFileSync(f, 'utf8')).draws || {}).forEach(([k, v]) => { if (Array.isArray(v) && v.length) L3[k] = v.map(Number); });
  if (existsSync(g)) Object.entries(JSON.parse(readFileSync(g, 'utf8')).draws || {}).forEach(([k, v]) => { if (v && Array.isArray(v.last3b) && v.last3b.length && !L3[k]) L3[k] = v.last3b.map(Number); });
}
const pick3b = (date) => { const s = C.spread3(C.predict3('ensemble', draws, date, 120, 'back3', L3).pairs.map(p => p.n)).map(n => pad(n, 3)); return s.length === 20 && new Set(s).size === 20 ? s : null; };
const latest = draws[0].id;
const target = C.keyOf(C.getNextDrawDate(draws[0].date));
// เวลาเริ่มออกรางวัล (เวลาไทย) ของงวดเป้าหมาย แปลงเป็นเวลา UTC
const drawMs = Date.UTC(+target.slice(0, 4), +target.slice(4, 6) - 1, +target.slice(6, 8), C.DRAW_HOUR - 7, C.DRAW_MIN);
const nowMs = Date.now();

const pk = existsSync(PICKS) ? JSON.parse(readFileSync(PICKS, 'utf8')) : {};
pk.note = 'ชุดลุ้นที่ล็อกไว้ก่อนผลออก (d = งวดวันที่ ค.ศ., set = เลข 2 ตัว 20 ตัว, set3 = เลข 3 ตัว 20 ตัว · เรียงตามคะแนน 10 ตัวแรกคือชุด 10, at = เวลาที่ล็อก, base = งวดล่าสุดที่ใช้คำนวณ) · ล็อกแล้วไม่แก้ไข';
pk.since = pk.since || target;
const markSpread = () => { pk.spreadSince = pk.spreadSince || target; };
pk.picks = Array.isArray(pk.picks) ? pk.picks : [];

const oldMix = pk.picks.find(p => p.d === target);
if (oldMix && !oldMix.set3b && nowMs <= drawMs - LOCK_MARGIN_MIN * 60e3) {
  // งวดที่ล็อกไว้ก่อนมี 3 ตัวท้าย → เติมชุด 3 ตัวท้าย (ชุดเดิมไม่เปลี่ยน)
  const s3b = pick3b(kd(target));
  if (s3b) { oldMix.set3b = s3b; oldMix.at3b = new Date(nowMs).toISOString(); oldMix.base3b = latest; writeFileSync(PICKS, JSON.stringify(pk, null, 1) + '\n'); console.log(`เติมชุด 3 ตัวท้ายงวด ${target}: ชุด 10 = ${s3b.slice(0, 10).join(' ')}`); }
} else if (oldMix) {
  console.log(`งวด ${target} ล็อกไว้แล้ว — ไม่เปลี่ยน`);
} else if (nowMs > drawMs - LOCK_MARGIN_MIN * 60e3) {
  console.log(`งวด ${target} เลยเวลาล็อกแล้ว (ต้องก่อน ${pad(C.DRAW_HOUR)}:${pad(C.DRAW_MIN)} น.) — ไม่ล็อกย้อนหลัง`);
} else {
  const date = kd(target);
  const set = C.predict('ensemble', draws, date, 20).pairs.map(p => pad(p.n));
  const set3 = C.spread3(C.predict3('ensemble', draws, date, 120, 'top3', null).pairs.map(p => p.n)).map(n => pad(n, 3));
  if (set.length !== 20 || new Set(set).size !== 20) throw new Error('ชุดเลข 2 ตัวไม่ครบ 20 ตัว');
  if (set3.length !== 20 || new Set(set3).size !== 20) throw new Error('ชุดเลข 3 ตัวไม่ครบ 20 ตัว');
  const set3b = pick3b(date);
  pk.picks.push({ d: target, set, set3, ...(set3b ? { set3b } : {}), at: new Date(nowMs).toISOString(), base: latest });
  markSpread();
  pk.picks.sort((a, b) => a.d.localeCompare(b.d));
  writeFileSync(PICKS, JSON.stringify(pk, null, 1) + '\n');
  console.log(`ล็อกงวด ${target}: 2 ตัว ชุด 10 = ${set.slice(0, 10).join(' ')} · +10 = ${set.slice(10).join(' ')} | 3 ตัว ชุด 10 = ${set3.slice(0, 10).join(' ')} · +10 = ${set3.slice(10).join(' ')} (ใช้ผลถึง ${latest})`);
}

// ===== ล็อก 3 แบบ (ตามผลงาน / คัด 2 วิธี / รวม 3 แบบ) พร้อมเลขเด็ดสำนักดัง =====
// รอให้เลขเด็ดของงวดนั้นเข้ามาก่อน แล้วล็อกในช่วง 1 ชม. ก่อนเส้นตาย (00:00 น. คืนก่อนวันออก)
// ถ้าพลาดช่วงนี้แต่ยังไม่ถึงเวลาออก จะล็อกให้แบบช้า (ติดป้าย late) เพื่อให้มีชุดเสมอ · สูตรผสมยังล็อกเร็วเหมือนเดิม
const LOCK_DEADLINE = Date.UTC(+target.slice(0, 4), +target.slice(4, 6) - 1, +target.slice(6, 8), 0 - 7, 0);
const WIN_START = LOCK_DEADLINE - 60 * 60e3;
const TIPS_FILE = new URL('data/tips.json', ROOT);
const TIPS_DAY = (() => { try { const j = JSON.parse(readFileSync(TIPS_FILE, 'utf8')); return (j.draws && j.draws[target]) || null; } catch { return null; } })();
{
  // งวดถัดไปที่ล็อก 3 แบบไว้ก่อนมีระบบเลขเด็ด (ยังไม่ถึงช่วงล็อก) → ปล่อยให้ล็อกใหม่ในช่วงล็อกพร้อมเลขเด็ด
  const pk0 = existsSync(PICKS) ? JSON.parse(readFileSync(PICKS, 'utf8')) : null;
  const p0 = pk0 && (pk0.picks || []).find(x => x.d === target);
  if (p0 && nowMs < WIN_START) {
    let ch = false;
    for (const k of ['perf', 'combo', 'all3']) if (p0[k] && p0[k].tips === undefined) { delete p0[k]; ch = true; }
    if (ch) { writeFileSync(PICKS, JSON.stringify(pk0, null, 1) + '\n'); console.log(`งวด ${target}: ปลดล็อก 3 แบบที่ล็อกก่อนมีระบบเลขเด็ด เพื่อล็อกใหม่พร้อมเลขเด็ด`); }
  }
}
const lockInfo = () => ({ tips: TIPS_DAY ? (TIPS_DAY.entries || []).length + ((TIPS_DAY.top || []).length ? 1 : 0) : 0, ...(nowMs > LOCK_DEADLINE ? { late: true } : {}) });

// ===== ชุดลุ้นแบบ "ตามผลงานสูตร" (เลขเด่นถ่วงน้ำหนักตามผลงานย้อนหลัง 100 งวด) → picks[].perf =====
// ล็อกครั้งเดียวต่องวด ก่อนเวลาออก · งวดที่ล็อกชุดสูตรผสมไว้แล้วจะเติมให้ถ้ายังไม่เลยเวลา · ไม่ล็อกย้อนหลัง
{
  const late = nowMs > drawMs - LOCK_MARGIN_MIN * 60e3;
  const pk2 = existsSync(PICKS) ? JSON.parse(readFileSync(PICKS, 'utf8')) : null;
  const p = pk2 && (pk2.picks || []).find(x => x.d === target);
  if (!p) console.log(`ตามผลงานสูตร: ยังไม่มีรายการงวด ${target}`);
  else if (p.perf) console.log(`ตามผลงานสูตร: งวด ${target} ล็อกไว้แล้ว`);
  else if (late) console.log(`ตามผลงานสูตร: งวด ${target} เลยเวลาล็อกแล้ว`);
  else if (nowMs < WIN_START) console.log(`ตามผลงานสูตร: งวด ${target} รอล็อกพร้อมเลขเด็ด (เริ่ม ${new Date(WIN_START + 7 * 3600e3).toISOString().slice(0, 16).replace('T', ' ')} น.)`);
  else {
    const v = C.perfLucky(draws, kd(target), L3, TIPS_DAY);
    const set = v.set.map(n => pad(n)), set3 = v.set3.map(n => pad(n, 3));
    if (set.length !== 20 || new Set(set).size !== 20) throw new Error('ตามผลงานสูตร: ชุดเลข 2 ตัวไม่ครบ 20 ตัว');
    if (set3.length !== 20 || new Set(set3).size !== 20) throw new Error('ตามผลงานสูตร: ชุดเลข 3 ตัวไม่ครบ 20 ตัว');
    const s3b = (v.set3b || []).map(n => pad(n, 3));
    p.perf = { ...lockInfo(), set, set3, ...(s3b.length === 20 && new Set(s3b).size === 20 ? { set3b: s3b } : {}), at: new Date(nowMs).toISOString(), base: latest };
    pk2.perfSince = pk2.perfSince || target;
    pk2.spreadSince = pk2.spreadSince || target;
    writeFileSync(PICKS, JSON.stringify(pk2, null, 1) + '\n');
    console.log(`ตามผลงานสูตร: ล็อกงวด ${target} · 2 ตัว ชุด 10 = ${set.slice(0, 10).join(' ')} | 3 ตัว ชุด 10 = ${set3.slice(0, 10).join(' ')}`);
  }
}

// ===== ชุดลุ้นแบบ "คัด 2 วิธี" (ติดอันดับดีทั้งเลขที่ตรงกันหลายสูตรและเลขเด่นจากผลงานสูตร) → picks[].combo =====
// k / k3 = จำนวนเลขช่วงต้นที่ผ่านทั้ง 2 วิธี (ที่เหลือเติมด้วยคะแนนรวม) · ล็อกครั้งเดียวต่องวด ก่อนเวลาออก
{
  const late = nowMs > drawMs - LOCK_MARGIN_MIN * 60e3;
  const pk2 = existsSync(PICKS) ? JSON.parse(readFileSync(PICKS, 'utf8')) : null;
  const p = pk2 && (pk2.picks || []).find(x => x.d === target);
  if (!p) console.log(`คัด 2 วิธี: ยังไม่มีรายการงวด ${target}`);
  else if (p.combo) console.log(`คัด 2 วิธี: งวด ${target} ล็อกไว้แล้ว`);
  else if (late) console.log(`คัด 2 วิธี: งวด ${target} เลยเวลาล็อกแล้ว`);
  else if (nowMs < WIN_START) console.log(`คัด 2 วิธี: งวด ${target} รอล็อกพร้อมเลขเด็ด (เริ่ม ${new Date(WIN_START + 7 * 3600e3).toISOString().slice(0, 16).replace('T', ' ')} น.)`);
  else {
    const v = C.comboLucky(draws, kd(target), L3, TIPS_DAY);
    const set = v.set.map(n => pad(n)), set3 = v.set3.map(n => pad(n, 3));
    if (set.length !== 20 || new Set(set).size !== 20) throw new Error('คัด 2 วิธี: ชุดเลข 2 ตัวไม่ครบ 20 ตัว');
    if (set3.length !== 20 || new Set(set3).size !== 20) throw new Error('คัด 2 วิธี: ชุดเลข 3 ตัวไม่ครบ 20 ตัว');
    const s3b = (v.set3b || []).map(n => pad(n, 3));
    p.combo = { ...lockInfo(), set, set3, k: v.k, k3: v.k3, ...(s3b.length === 20 && new Set(s3b).size === 20 ? { set3b: s3b, kb: v.kb } : {}), at: new Date(nowMs).toISOString(), base: latest };
    pk2.comboSince = pk2.comboSince || target;
    pk2.spreadSince = pk2.spreadSince || target;
    writeFileSync(PICKS, JSON.stringify(pk2, null, 1) + '\n');
    console.log(`คัด 2 วิธี: ล็อกงวด ${target} · 2 ตัว (ผ่าน ${v.k}) ชุด 10 = ${set.slice(0, 10).join(' ')} | 3 ตัว (ผ่าน ${v.k3}) ชุด 10 = ${set3.slice(0, 10).join(' ')}`);
  }
}

// ===== ชุดลุ้นแบบ "รวม 3 แบบ" (โหวตจากชุดที่ล็อกแล้วของ สูตรผสม · ตามผลงาน · คัด 2 วิธี) → picks[].all3 =====
{
  const late = nowMs > drawMs - LOCK_MARGIN_MIN * 60e3;
  const pk2 = existsSync(PICKS) ? JSON.parse(readFileSync(PICKS, 'utf8')) : null;
  const p = pk2 && (pk2.picks || []).find(x => x.d === target);
  const num = x => x && { set: (x.set || []).map(Number), set3: Array.isArray(x.set3) ? x.set3.map(Number) : null, set3b: Array.isArray(x.set3b) ? x.set3b.map(Number) : null };
  if (!p || !p.perf || !p.combo) console.log(`รวม 3 แบบ: งวด ${target} ยังล็อกแบบอื่นไม่ครบ`);
  else if (p.all3) console.log(`รวม 3 แบบ: งวด ${target} ล็อกไว้แล้ว`);
  else if (late) console.log(`รวม 3 แบบ: งวด ${target} เลยเวลาล็อกแล้ว`);
  else if (nowMs < WIN_START) console.log(`รวม 3 แบบ: งวด ${target} รอล็อกพร้อมเลขเด็ด (เริ่ม ${new Date(WIN_START + 7 * 3600e3).toISOString().slice(0, 16).replace('T', ' ')} น.)`);
  else {
    const v = C.all3Lucky([num(p), num(p.perf), num(p.combo)]);
    const set = v.set.map(n => pad(n)), set3 = v.set3.map(n => pad(n, 3));
    if (set.length !== 20 || new Set(set).size !== 20) throw new Error('รวม 3 แบบ: ชุดเลข 2 ตัวไม่ครบ 20 ตัว');
    const s3b = (v.set3b || []).map(n => pad(n, 3));
    p.all3 = { ...lockInfo(), set, ...(set3.length === 20 ? { set3 } : {}), ...(s3b.length === 20 ? { set3b: s3b, b3: v.b3, b2: v.b2 } : {}), c3: v.c3, c2: v.c2, t3: v.t3, t2: v.t2, at: new Date(nowMs).toISOString(), base: latest };
    pk2.all3Since = pk2.all3Since || target;
    pk2.spreadSince = pk2.spreadSince || target;
    writeFileSync(PICKS, JSON.stringify(pk2, null, 1) + '\n');
    console.log(`รวม 3 แบบ: ล็อกงวด ${target} · 2 ตัว (ครบ 3 ชุด ${v.c3} · 2 ชุด ${v.c2}) ชุด 10 = ${set.slice(0, 10).join(' ')}`);
  }
}

// ===== สถิติสูตร: ล็อกเลข 10 ตัวแรกของทุกสูตร (2 ตัว และ 3 ตัวบน) ลง data/formulas.json =====
{
  const FILE = new URL('data/formulas.json', ROOT);
  const N = 10;
  const fx = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {};
  fx.note = 'เลข 10 ตัวแรกของทุกสูตรที่ล็อกไว้ก่อนผลออก (d = งวดวันที่ ค.ศ., f2 = เลข 2 ตัวต่อกัน, f3 = เลข 3 ตัวบนต่อกัน, at = เวลาที่ล็อก, base = งวดล่าสุดที่ใช้คำนวณ) · ล็อกแล้วไม่แก้ไข';
  fx.since = fx.since || target;
  fx.n = N;
  fx.picks = Array.isArray(fx.picks) ? fx.picks : [];
  const late = nowMs > drawMs - LOCK_MARGIN_MIN * 60e3;
  if (fx.picks.some(p => p.d === target)) console.log(`สถิติสูตร: งวด ${target} ล็อกไว้แล้ว`);
  else if (late) console.log(`สถิติสูตร: งวด ${target} เลยเวลาล็อกแล้ว`);
  else {
    const date = kd(target);
    const f2 = {}, f3 = {};
    for (const f of C.FORMULAS) {
      if (f.id === 'tips' || f.id === 'overlap' || typeof f.score !== 'function') continue;
      const nums = C.predict(f.id, draws, date, N).pairs.map(p => pad(p.n));
      if (nums.length === N) f2[f.id] = nums.join('');
    }
    for (const k of Object.keys(C.F3)) {
      const nums = C.predict3(k, draws, date, N, 'top3', null).pairs.map(p => pad(p.n, 3));
      if (nums.length === N) f3[k] = nums.join('');
    }
    fx.picks.push({ d: target, f2, f3, at: new Date(nowMs).toISOString(), base: latest });
    fx.picks.sort((a, b) => a.d.localeCompare(b.d));
    writeFileSync(FILE, JSON.stringify(fx) + '\n');
    console.log(`สถิติสูตร: ล็อกงวด ${target} · 2 ตัว ${Object.keys(f2).length} สูตร · 3 ตัว ${Object.keys(f3).length} สูตร`);
  }
}
