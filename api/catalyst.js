// api/catalyst.js — what is moving one stock's BUSINESS: the industry-level triggers (China prices, USFDA actions,
// RBI policy, crude, defence approvals…) read against what the company actually does, plus company news and the
// exchange's own announcements. Read-only proxy; never touches Supabase.
//   GET /api/catalyst?sym=WAAREEENER&name=Waaree%20Energies%20Ltd.&industry=Capital%20Goods
//     → { symbol, name, industry, fetchedAt,
//         business: { themes: [{ id, label, basis: [..], confidence }] },     // what the business is, and how we know
//         drivers:  [{ theme, themeLabel, kind, kindLabel, effect, why, title, source, link, pubDate, company, also }],
//                                                                              // effect = tailwind | headwind | mixed
//         net:      { tailwind, headwind, mixed, read },                        // Supportive | Cautious | Mixed | Quiet
//         events:   [{ type, tone, why, title, source, link, pubDate }],       // company-specific (orders, results, approvals…)
//         company:  [...], exchange: [...], sector: [...],                      // supporting headline lists
//         top: { type, tone, title, pubDate, why } | null }                     // single most relevant item (used for the chip)
//
// HOW IT WORKS (no LLM in this project — rules, stated honestly):
//  1. The stock is mapped to one or two BUSINESS THEMES (api/_themes.js): known-symbol overrides, company-name patterns,
//     its own headlines, and last the NSE industry.
//  2. For each theme we search Google News for the things that move that business (across India and the world — e.g. China
//     solar prices for a module maker, USFDA actions for a drugmaker), plus the company's own news.
//  3. Each headline is run through the theme's ordered rules; the first match decides the KIND (policy, China, prices…),
//     the EFFECT for this kind of business (tailwind / headwind / mixed) and a one-line WHY. The headline is always shown
//     beside that reading so it can be checked. Headlines that match no rule are not presented as catalysts.
// SOURCES: Google News RSS (the only free, server-reachable per-company/per-topic headline source), and NSE's announcement RSS
// (exchange subject lines, matched to the company by normalised NAME; roughly the last day only). BSE's API returns 403 to servers.

const { THEMES, MACRO, KINDS, INDUSTRY_DEFAULT, SYM_THEMES } = require('./_themes.js');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const COMPANY_DAYS = 30, THEME_DAYS = 14, MAX_COMPANY = 8, MAX_DRIVERS = 4, MAX_EVENTS = 3, MAX_BACKGROUND = 4;
const THEME_TTL_MS = 20 * 60 * 1000;

// ---------------------------------------------------------------- headline typing (company news)
const TYPES = [
  ['Risk', /\b(penalty|show[- ]cause|(gst|tax|customs|duty)\b.{0,25}\b(demand|notice|order)\b|fraud|probe|raid|default|insolvency)\b/i],
  ['Results', /\b(results?|q[1-4]|quarter(?:ly)?|profit|net loss|revenue|earnings|ebitda|net sales|margins?|guidance|fy\d{2})\b/i],
  ['M&A / Stake', /\b(acqui(?:re|res|red|sition)|merger|demerger|stake|buyout|takeover|open offer|divest\w*|block deal|bulk deal|promoters?)\b/i],
  ['Order / Deal', /\b(orders?|contracts?|bags?|wins?|won|deals?|mou|agreements?|tie-?ups?|partnership|awarded|letter of intent)\b/i],
  ['Capex / Expansion', /\b(capex|capacity|plant|expansion|facility|commission(?:s|ed|ing)?|greenfield|brownfield|invests?|investment)\b/i],
  ['Approval / Regulatory', /\b(usfda|fda|approvals?|approves?|approved|sebi|rbi|nclt|cci|licen[cs]e|clearance|patent|gets nod)\b/i],
  ['Corporate action', /\b(dividend|bonus|stock split|split|buyback|rights issue|qip|ipo|fund ?rais\w*|raises|preferential|ncds?|warrants?)\b/i],
  ['Management', /\b(ceo|cfo|chairman|resigns?|resignation|appoints?|appointed|director|board meeting)\b/i],
  ['Brokerage view', /\b(target price|brokerage|upgrade[sd]?|downgrade[sd]?|initiates? coverage|buy rating|sell rating|rated (?:buy|sell|hold)|overweight|underweight|crisil|icra|care ratings|credit rating|stocks? to (?:buy|watch)|top stock picks?)\b/i],
  ['Risk', /\b(probe|fraud|penalty|fine[sd]?|default|raid|fire|ban|show[- ]cause|notice|insolvency|cancel\w*)\b/i],
];
const EVENT_WHY = {
  'Results': 'Earnings reset expectations for growth and margins — the headline usually says whether it beat or missed.',
  'Order / Deal': 'New orders or contracts add to revenue visibility.',
  'M&A / Stake': 'A deal or change in ownership can re-rate the stock — check price, funding and who is buying or selling.',
  'Capex / Expansion': 'Capacity and investment plans set future growth; watch funding and timelines.',
  'Approval / Regulatory': 'Regulatory clearances (or objections) can open or block revenue streams.',
  'Corporate action': 'Dividends, buybacks, splits or fund-raises change returns or dilution.',
  'Management': 'Leadership or board changes can signal a strategy shift — or governance issues.',
  'Brokerage view': 'An analyst opinion: informative about expectations, but not a business event.',
  'Risk': 'A probe, penalty, default or disruption — potentially negative; read the detail.',
};
const POS = /\b(surge[sd]?|jump[sd]?|soar[sd]?|rall(?:y|ies|ied)|gain[sd]?|rise[sn]?|record|bags?|wins?|won|order|deal|approval|approved|upgrade[sd]?|outperform\w*|beat[s]?|growth|expan\w+|strong|boost\w*|hits? (?:new )?high|buy)\b/i;
const NEG = /\b(fall[sn]?|drops?|dropped|slump\w*|plunge[sd]?|crash\w*|loss|probe|fraud|penalty|downgrade[sd]?|sell|cuts?|resign\w*|default|raid|ban|miss(?:es|ed)?|declines?|weak\w*|concern\w*|warn\w*|slips?|tumbles?)\b/i;

function classify(title) {
  let type = 'News';
  for (const [name, re] of TYPES) if (re.test(title)) { type = name; break; }
  const score = (POS.test(title) ? 1 : 0) - (NEG.test(title) ? 1 : 0);
  return { type, tone: score > 0 ? 'positive' : (score < 0 ? 'negative' : 'neutral') };
}

// ---------------------------------------------------------------- plumbing
function decode(s) {
  return String(s || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&apos;/g, "'").trim();
}
function parseRss(xml) {
  const out = [];
  const re = /<item>([\s\S]*?)<\/item>/g;
  let m;
  while ((m = re.exec(xml))) {
    const b = m[1];
    const get = (tag) => { const r = new RegExp('<' + tag + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + tag + '>').exec(b); return r ? decode(r[1]) : ''; };
    const pub = get('pubDate');
    out.push({ title: get('title'), link: get('link'), pubDate: pub, source: get('source'), description: get('description'), time: Date.parse(pub) || (/^\d{2}-[A-Za-z]{3}-\d{4}/.test(pub) ? Date.parse(pub.replace(/^(\d{2})-([A-Za-z]{3})-(\d{4})/, '$2 $1 $3') + ' GMT+0530') : NaN) });
  }
  return out;
}
// Google News rate-limits shared server IPs (HTTP 429) when several queries arrive close together — retry with backoff.
async function fetchText(url, tries) {
  const max = tries || 3;
  for (let a = 0; a < max; a++) {
    let r;
    try { r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(7000) }); }
    catch (e) { if (a === max - 1) throw e; await new Promise((ok) => setTimeout(ok, 400)); continue; }
    if (r.ok) return r.text();
    if (r.status !== 429 && r.status < 500) throw new Error('HTTP ' + r.status);
    if (a === max - 1) throw new Error('HTTP ' + r.status);
    await new Promise((ok) => setTimeout(ok, 700 * (a + 1) + Math.random() * 400));
  }
}
const GN = (q) => 'https://news.google.com/rss/search?q=' + encodeURIComponent(q) + '&hl=en-IN&gl=IN&ceid=IN:en';

function cleanName(name, sym) {
  let n = String(name || '').replace(/\b(limited|ltd)\b\.?/gi, '').replace(/[.,]+\s*$/, '').replace(/\s+/g, ' ').trim();
  return n.length >= 3 ? n : String(sym || '');
}
function normName(s) {
  return String(s || '').toLowerCase().replace(/&/g, ' and ').replace(/\b(limited|ltd|the)\b/g, ' ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
}
// A headline is about the company only if it names it (spaces ignored, so "PathLabs" matches "Path Labs"),
// and price-aggregator listing pages ("… Share Price Today | Upstox") are not news.
const AGGREGATOR = /\b(share price|stock price|live price|price today|price chart|market cap\b.{0,6}(nse|bse)|charts?\b.*\b(nse|bse)|list of nse announcements)\b/i;
// Not news about the business: year-in-review/listicle pieces, "buy/sell/hold" roundups, options-chain chatter
const JUNK = /recalling \d{4}|\b\d{4} (recap|rewind)|year that was|trading window|f&o ban|ban list|mwpl|year[- ]in[- ]review|\b\d+ (big|key|major|new|biggest|best|important)\b|year[- ]?ender|stocks? to (buy|watch|sell)|buy,? sell,? (or )?hold|\btop \d+\b|\b\d+ (things|stocks|signals|trends|reasons|factors|takeaways|charts|picks)\b|what to expect|weekly (wrap|round-?up|outlook)|market (wrap|live|update|today)|live updates?|\bputs?\b.{0,60}\bcontracts?\b|\bcalls?\b.{0,60}\bcontracts?\b|open interest|options? (chain|data|traders?)|technical (view|outlook|analysis)|support and resistance|horoscope/i;
function isAbout(title, company, sym) {
  const t = normName(title).replace(/ /g, '');
  const toks = normName(company).split(' ').filter((w) => w.length > 2);
  const core = (toks.length > 1 ? toks.slice(0, 2).join('') : toks[0] || '').replace(/ /g, '');
  if (core && t.includes(core)) return true;
  return new RegExp('(^|[^A-Za-z0-9])' + sym.replace(/[^A-Za-z0-9]/g, '') + '([^A-Za-z0-9]|$)').test(title) && sym.length >= 4;
}
// near-identical headlines (first 6 significant words) collapse to one, newest first
function dedupe(items) {
  const seen = new Set(), out = [];
  items.sort((a, b) => b.time - a.time).forEach((it) => {
    const sig = it.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').slice(0, 6).join(' ');
    if (sig && seen.has(sig)) return;
    seen.add(sig); out.push(it);
  });
  return out;
}
function cleanTitle(it) {
  // Google appends " - Outlet" to titles
  let title = it.title;
  if (it.source && title.endsWith(' - ' + it.source)) title = title.slice(0, -(it.source.length + 3));
  return title;
}
function shape(it) {
  const title = cleanTitle(it), c = classify(title);
  return { title, source: it.source, link: it.link, pubDate: new Date(it.time).toISOString(), type: c.type, tone: c.tone };
}

// ---------------------------------------------------------------- business themes
const THEME_BY_ID = {};
THEMES.forEach((t) => { THEME_BY_ID[t.id] = t; });

// Which business is this? Evidence, strongest first: known-symbol override > company-name pattern > its own headlines > NSE industry.
function detectThemes(sym, name, industry, titles) {
  const score = {}, basis = {};
  const add = (id, pts, why) => { if (!THEME_BY_ID[id]) return; score[id] = (score[id] || 0) + pts; basis[id] = basis[id] || []; if (basis[id].indexOf(why) < 0) basis[id].push(why); };
  (SYM_THEMES[sym] || []).forEach((id, i) => add(id, 10 - i, 'known business'));
  THEMES.forEach((t) => {
    if (t.name && t.name.test(name || '')) add(t.id, 6, 'company name');
    if (t.news && titles && titles.length) { const hits = titles.filter((x) => t.news.test(x)).length; if (hits) add(t.id, Math.min(3, hits), 'its own headlines'); }
    if (t.industries && t.industries.indexOf(industry) >= 0 && score[t.id]) add(t.id, 2, 'NSE industry');
  });
  let ids = Object.keys(score);
  let confidence = 'strong';
  if (!ids.length || Math.max.apply(null, ids.map((i) => score[i])) < 3) {
    confidence = 'industry';
    (INDUSTRY_DEFAULT[industry] || []).forEach((id) => add(id, 1, 'NSE industry (default for this group)'));
    ids = Object.keys(score);
  }
  ids.sort((a, b) => score[b] - score[a]);
  const out = [];
  ids.forEach((id) => { if (out.length < 2 && score[id] >= score[ids[0]] * 0.85) out.push(id); });
  return { ids: out, basis, confidence };
}

const themeCache = new Map();   // query -> { at, items } — topic news is shared by every stock in the theme, so warm instances reuse it
async function themeNews(query) {
  const hit = themeCache.get(query);
  if (hit && Date.now() - hit.at < THEME_TTL_MS) return hit.items;
  const xml = await fetchText(GN(query + ' when:' + THEME_DAYS + 'd'), 3);
  const now = Date.now();
  const items = dedupe(parseRss(xml).filter((i) => i.time && i.time >= now - THEME_DAYS * 864e5 && i.time <= now + 36e5 && !AGGREGATOR.test(i.title) && !JUNK.test(i.title)));
  themeCache.set(query, { at: Date.now(), items });
  return items;
}

// structural triggers (China, trade, policy, regulation) outrank generic demand chatter when equally fresh
const KIND_WEIGHT = { china: 1.5, trade: 1.4, policy: 1.3, regulatory: 1.3, geopolitics: 1.2, prices: 1.15, currency: 1.15, credit: 1.1 };
const EFFECT_TONE = { tailwind: 'positive', headwind: 'negative', mixed: 'neutral' };
// Read one headline against a theme's ordered rules. Returns null when nothing in the theme recognises it.
function readHeadline(theme, title) {
  for (const ru of theme.rules) {
    if (ru.re.test(title)) return ru;
  }
  return null;
}
function driverFrom(theme, it, ru, now, fromCompany) {
  const age = Math.max(0, (now - it.time) / 864e5);
  const recency = Math.exp(-age / 6);                           // half-life ~4 days
  const score = recency * (fromCompany ? 1.5 : 1) * (ru.effect === 'mixed' ? 0.8 : 1) * (KIND_WEIGHT[ru.kind] || 1);
  return {
    theme: theme.id, themeLabel: theme.label, kind: ru.kind, kindLabel: KINDS[ru.kind] || ru.kind, effect: ru.effect, why: (!fromCompany && ru.kind === 'orders' ? 'Sector read-through \u2014 ' : '') + ru.why,
    title: cleanTitle(it), source: it.source, link: it.link, pubDate: new Date(it.time).toISOString(), company: !!fromCompany, score, also: 0,
  };
}
// Several headlines about the same development ⇒ keep the strongest, count the rest ("+2 more"); then cap per kind for variety.
function pickDrivers(all) {
  const byWhy = new Map();
  all.forEach((d) => {
    const k = d.theme + '|' + d.why;
    const cur = byWhy.get(k);
    if (!cur) byWhy.set(k, d);
    else if (d.score > cur.score) { d.also = cur.also + 1; byWhy.set(k, d); } else cur.also++;
  });
  const sorted = Array.from(byWhy.values()).sort((a, b) => b.score - a.score);
  const perKind = {}, out = [];
  sorted.forEach((d) => {
    perKind[d.kind] = (perKind[d.kind] || 0) + 1;
    if (out.length < MAX_DRIVERS && perKind[d.kind] <= 2) out.push(d);
  });
  return out;
}
function netRead(drivers) {
  let t = 0, h = 0, m = 0;
  drivers.forEach((d) => { if (d.effect === 'tailwind') t += d.score; else if (d.effect === 'headwind') h += d.score; else m += d.score; });
  const tot = t + h + m;
  let read = 'Quiet';
  if (tot >= 0.25) read = t > h * 1.6 ? 'Supportive' : (h > t * 1.6 ? 'Cautious' : 'Mixed');
  return { tailwind: drivers.filter((d) => d.effect === 'tailwind').length, headwind: drivers.filter((d) => d.effect === 'headwind').length, mixed: drivers.filter((d) => d.effect === 'mixed').length, read };
}

module.exports = async (req, res) => {
  const q = req.query || {};
  const sym = String(q.sym || '').toUpperCase().replace(/[^A-Z0-9&-]/g, '').slice(0, 20);
  if (!sym) { res.status(200).json({ error: 'sym is required' }); return; }
  const name = String(q.name || '').slice(0, 120), industry = String(q.industry || '').slice(0, 80);
  const company = cleanName(name, sym);
  const now = Date.now();
  const errors = {};

  // Stage 1: name / symbol / industry only — lets the topic searches start in parallel with the company search
  let det = detectThemes(sym, name || sym, industry, []);
  const themeFeeds = {};                 // theme id -> [items]
  const wantFeeds = (ids) => Promise.all(ids.map((id, idx) => {
    if (themeFeeds[id]) return null;
    themeFeeds[id] = [];
    const queries = THEME_BY_ID[id].queries.slice(0, idx === 0 ? 2 : 1);      // the primary theme gets both searches, the secondary one
    return Promise.all(queries.map((qq) => themeNews(qq).then((items) => { themeFeeds[id] = themeFeeds[id].concat(items); }).catch((e) => { errors['theme:' + id] = e.message; })));
  }));
  const macroFeed = [];
  const wantMacro = () => Promise.all(MACRO.queries.map((qq) => themeNews(qq).then((items) => { items.forEach((i) => macroFeed.push(i)); }).catch((e) => { errors.macro = e.message; })));

  const [newsRes, nseRes] = await Promise.all([
    fetchText(GN(`"${company}" when:${COMPANY_DAYS}d`)).catch((e) => { errors.company = e.message; return null; }),
    fetchText('https://nsearchives.nseindia.com/content/RSS/Online_announcements.xml', 2).catch((e) => { errors.exchange = e.message; return null; }),
    det.ids.length ? wantFeeds(det.ids) : wantMacro(),
  ]);
  let companyRaw = newsRes ? parseRss(newsRes) : [];
  const relevant = (arr) => arr.filter((i) => i.time && i.time >= now - COMPANY_DAYS * 864e5 && i.time <= now + 36e5 && !AGGREGATOR.test(i.title) && !JUNK.test(i.title) && isAbout(i.title, company, sym));
  if (newsRes && relevant(companyRaw).length === 0) {
    const alt = await fetchText(GN(`${company} when:${COMPANY_DAYS}d`)).catch((e) => { errors.company = e.message; return null; });
    if (alt) companyRaw = parseRss(alt);
  }
  const companyItems = newsRes ? dedupe(relevant(companyRaw)).slice(0, MAX_COMPANY) : [];

  // Stage 2: the company's own headlines can reveal the business when the name/industry could not (only if stage 1 was a weak guess)
  if (det.confidence === 'industry' && companyItems.length) {
    const det2 = detectThemes(sym, name || sym, industry, companyItems.map((i) => cleanTitle(i)));
    if (det2.confidence === 'strong' && det2.ids.join() !== det.ids.join()) { det = det2; await wantFeeds(det.ids); }
    else det.basis = Object.assign(det.basis, det2.basis);
  }

  const themes = det.ids.map((id) => THEME_BY_ID[id]);
  // read every candidate headline against the themes' rules
  const candidates = [];
  const usedCompany = new Set();
  themes.forEach((theme) => {
    (themeFeeds[theme.id] || []).forEach((it) => {
      const ru = readHeadline(theme, cleanTitle(it));
      if (ru) candidates.push(driverFrom(theme, it, ru, now, false));
    });
    companyItems.forEach((it, idx) => {
      const ru = readHeadline(theme, cleanTitle(it));
      if (ru) { candidates.push(driverFrom(theme, it, ru, now, true)); usedCompany.add(idx); }
    });
  });
  if (!themes.length) macroFeed.forEach((it) => { const ru = readHeadline(MACRO, cleanTitle(it)); if (ru) candidates.push(driverFrom(MACRO, it, ru, now, false)); });
  const picked = pickDrivers(candidates);
  const net = netRead(picked);
  const drivers = picked.map((d) => { const o = Object.assign({}, d); delete o.score; return o; });

  // company-specific developments: what the company itself announced/reported (orders, results, approvals…)
  const companyShaped = companyItems.map(shape);
  const events = companyShaped
    .filter((c, idx) => !usedCompany.has(idx) && c.type !== 'News' && c.type !== 'Brokerage view')
    .slice(0, MAX_EVENTS).map((c) => Object.assign({}, c, { why: EVENT_WHY[c.type] || '' }));

  // exchange announcements: match by normalised company name (the feed has no ticker)
  const want = normName(name || sym);
  const exchange = [];
  if (nseRes && want) {
    parseRss(nseRes).forEach((it) => {
      if (normName(it.title) !== want) return;
      const subj = /SUBJECT:\s*(.*)$/i.exec(it.description);
      const subject = subj ? subj[1].trim() : 'Announcement', c = classify(subject);
      exchange.push({ subject, text: it.description.split('|')[0].trim(), link: it.link, pubDate: isNaN(it.time) ? null : new Date(it.time).toISOString(), type: c.type, why: EVENT_WHY[c.type] || '' });
    });
  }

  // background: topic headlines that no rule classed as a catalyst (shown collapsed, never as a "catalyst")
  const usedTitles = new Set(candidates.map((c) => c.title));
  const sectorPool = [];
  themes.forEach((t) => (themeFeeds[t.id] || []).forEach((it) => { if (!usedTitles.has(cleanTitle(it))) sectorPool.push(it); }));
  const sector = dedupe(sectorPool).slice(0, MAX_BACKGROUND).map(shape);

  // "top": the single most relevant item — the best business driver vs the newest substantive company event
  let top = null;
  const bestDriver = drivers[0];
  const bestEvent = events.find((e) => ['Results', 'Order / Deal', 'M&A / Stake', 'Approval / Regulatory', 'Capex / Expansion'].indexOf(e.type) >= 0) || (bestDriver ? null : events[0]);
  const eventAge = bestEvent ? (now - Date.parse(bestEvent.pubDate)) / 864e5 : 99;
  const driverAge = bestDriver ? (now - Date.parse(bestDriver.pubDate)) / 864e5 : 99;
  if (bestDriver && (!bestEvent || driverAge <= eventAge + 3 || bestDriver.company)) {
    top = { type: bestDriver.kindLabel + (bestDriver.effect === 'mixed' ? ' (mixed)' : ' ' + bestDriver.effect), tone: EFFECT_TONE[bestDriver.effect], title: bestDriver.title, pubDate: bestDriver.pubDate, why: bestDriver.why };
  } else if (bestEvent) {
    top = { type: bestEvent.type, tone: bestEvent.tone, title: bestEvent.title, pubDate: bestEvent.pubDate, why: bestEvent.why };
  }

  const business = {
    themes: themes.map((t) => ({ id: t.id, label: t.label, basis: det.basis[t.id] || [], confidence: det.confidence })),
  };
  res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=3600');
  res.status(200).json({ symbol: sym, name, industry, fetchedAt: new Date().toISOString(), business, drivers, net, events, company: companyShaped, exchange, sector, top, errors });
};
