// ดึงราคาทอง (สมาคมค้าทองคำ) · น้ำมัน (บางจาก) · ค่าเงิน (exchangerate-api) → data/prices.json
// เขียนไฟล์เฉพาะเมื่อข้อมูลเปลี่ยน (ไม่นับเวลาที่เช็ก) เพื่อไม่ให้ commit ถี่โดยไม่จำเป็น
import fs from "node:fs";
const F = "data/prices.json";
const old = fs.existsSync(F) ? JSON.parse(fs.readFileSync(F, "utf8")) : {};
const H = { "User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36", "Accept": "application/json,text/html;q=0.9,*/*;q=0.8", "Accept-Language": "th,en;q=0.8" };
async function get(url) {
  const r = await fetch(url, { headers: H, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`${url} → HTTP ${r.status}`);
  return r.text();
}
const num = s => s == null ? null : +String(s).replace(/,/g, "");
const out = { ...old };

// ---------- ทอง ----------
try {
  let g = null;
  try {
    const t = await get("https://www.goldtraders.or.th/api/GoldPrices/Latest?readjson=false");
    const j = JSON.parse(t);
    if (j && j.bL_SellPrice) g = { at: j.asTime, seq: j.seq, barBuy: j.bL_BuyPrice, barSell: j.bL_SellPrice, ornBase: j.oM965_BuyPrice, ornSell: j.oM965_SellPrice, chgPrev: j.priceChangeFromPrevRow, chgDay: j.priceChangeFromPrevDayLast, spot: j.goldSpot, usd: j.bahtPerUSD };
  } catch (e) { console.log("gold api:", e.message); }
  if (!g) {
    const h = await get("https://www.goldtraders.or.th/");
    const t = h.replace(/<!--.*?-->/g, "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");
    const m = t.match(/ประจำวันที่ (\d+)\/(\d+)\/(\d+) เวลา (\d+):(\d+) \(ครั้งที่ (\d+)\).*?ทองคำแท่ง.*?รับซื้อ ([\d,]+\.\d+) ขายออก ([\d,]+\.\d+).*?ทองรูปพรรณ.*?ฐานภาษี ([\d,]+\.\d+) ขายออก ([\d,]+\.\d+)/);
    if (!m) throw new Error("gold html: pattern not found");
    const y = +m[3] - 543;
    g = { at: `${y}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}T${m[4].padStart(2, "0")}:${m[5]}:00`, seq: +m[6], barBuy: num(m[7]), barSell: num(m[8]), ornBase: num(m[9]), ornSell: num(m[10]), chgPrev: null, chgDay: null };
    const d = t.match(/เทียบกับวันก่อนหน้า ([+-]?[\d,]+(?:\.\d+)?)/); if (d) g.chgDay = num(d[1]);
    const p = t.match(/เทียบกับประกาศก่อนหน้า ([+-]?[\d,]+(?:\.\d+)?)/); if (p) g.chgPrev = num(p[1]);
  }
  out.gold = g;
  console.log("gold ok", g.at, g.barSell);
} catch (e) { console.log("gold FAILED:", e.message); }

// ---------- น้ำมัน ----------
try {
  const a = JSON.parse(await get("https://oil-price.bangchak.co.th/ApiOilPrice2/th"))[0];
  const L = JSON.parse(a.OilList);
  const nameOf = n => /E85/.test(n) ? "E85" : /E20/.test(n) ? "E20" : /95/.test(n) && /โซฮอล์/.test(n) ? "แก๊สโซฮอล์ 95" : /91/.test(n) ? "แก๊สโซฮอล์ 91" : /98/.test(n) ? "เบนซินพรีเมียม 98" : /B20/.test(n) ? "ดีเซล B20" : /พรีเมียม/.test(n) && /ดีเซล/.test(n) ? "ดีเซลพรีเมียม" : /ดีเซล/.test(n) ? "ดีเซล" : n;
  const ORDER = ["ดีเซล", "แก๊สโซฮอล์ 95", "แก๊สโซฮอล์ 91", "E20", "E85", "ดีเซล B20", "เบนซินพรีเมียม 98", "ดีเซลพรีเมียม"];
  const items = L.map(o => ({ name: nameOf(o.OilName), src: o.OilName, yesterday: o.PriceYesterday, today: o.PriceToday, tomorrow: o.PriceTomorrow, dTomorrow: Math.round((o.PriceTomorrow - o.PriceToday) * 100) / 100, dYesterday: Math.round((o.PriceToday - o.PriceYesterday) * 100) / 100 }))
    .filter(o => o.today > 0).sort((x, y) => (ORDER.indexOf(x.name) + 1 || 99) - (ORDER.indexOf(y.name) + 1 || 99));
  if (!items.length) throw new Error("no oil items");
  out.oil = { source: "บางจาก", effective: a.OilRemark2 || "", announced: `${a.OilMessageDate || ""} ${a.OilMessageTime || ""}`.trim(), items };
  console.log("oil ok", items.length);
} catch (e) { console.log("oil FAILED:", e.message); }

// ---------- ค่าเงิน (บาทต่อหน่วย) ----------
try {
  const j = JSON.parse(await get("https://open.er-api.com/v6/latest/THB"));
  if (j.result !== "success") throw new Error("fx result " + j.result);
  const r = j.rates, q = (c, u = 1) => r[c] ? Math.round(u / r[c] * 10000) / 10000 : null;
  const rates = { USD: q("USD"), EUR: q("EUR"), CNY: q("CNY"), JPY: q("JPY", 100), KRW: q("KRW", 1000), LAK: q("LAK", 1000), VND: q("VND", 1000) };
  const at = j.time_last_update_unix ? new Date(j.time_last_update_unix * 1000).toISOString() : new Date().toISOString();
  const prev = old.fx && old.fx.at !== at ? old.fx.rates : (old.fx && old.fx.prev) || null;
  out.fx = { at, rates, prev };
  console.log("fx ok", rates.USD);
} catch (e) { console.log("fx FAILED:", e.message); }

const strip = o => JSON.stringify({ ...o, checkedAt: undefined });
if (strip(out) !== strip(old)) {
  out.checkedAt = new Date().toISOString();
  fs.mkdirSync("data", { recursive: true });
  fs.writeFileSync(F, JSON.stringify(out, null, 1));
  console.log("prices.json updated");
} else console.log("no change");
