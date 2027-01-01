// api/catalyst.js — what is happening in / around one stock: recent company news, the exchange's own
// latest announcements, and recent news for its sector. Read-only proxy; never touches Supabase.
//   GET /api/catalyst?sym=SUDEEPPHRM&name=Sudeep%20Pharma%20Ltd.&industry=Healthcare
//     → { symbol, name, industry, fetchedAt,
//         company:  [{ title, source, link, pubDate, type, tone }],   // Google News, last 30 days, de-duplicated, newest first
//         exchange: [{ subject, text, link, pubDate }],               // NSE "Latest Announcements" feed (roughly the last day only)
//         sector:   [{ title, source, link, pubDate, type, tone }],   // Google News for the sector, last 14 days
//         top: { type, tone, title, pubDate } | null }                // the single most relevant recent development
//
// SOURCES (why these): Google News RSS is the only free, server-reachable source of per-company headlines
// (same source api/news.js already uses for Reuters/Moneycontrol). NSE's announcement RSS gives the exchange's own
// subject line ("Outcome of Board Meeting", "Acquisition", "Change in Directors"…) but only the most recent
// few hundred filings and it identifies companies by NAME, so it is matched to the stock by normalised name.
// BSE's announcement API returns 403 to servers, so it is not used.
// Classification is plain keyword rules (no LLM in this project): each headline gets a TYPE (Results, Order / Deal,
// M&A / Stake, Capex / Expansion, Approval / Regulatory, Corporate action, Management, Brokerage view, Risk) and a
// TONE (positive / negative / neutral). That is a reading aid, not an analysis — read the headline.

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const COMPANY_DAYS = 30, SECTOR_DAYS = 14, MAX_COMPANY = 8, MAX_SECTOR = 4;

const TYPES = [
  ['Results', /\b(results?|q[1-4]|quarter(?:ly)?|profit|net loss|revenue|earnings|ebitda|net sales|margins?|guidance|fy\d{2})\b/i],
  ['Order / Deal', /\b(orders?|contracts?|bags?|wins?|won|deals?|supply|mou|agreements?|tie-?ups?|partnership|awarded|letter of intent)\b/i],
  ['M&A / Stake', /\b(acqui(?:re|res|red|sition)|merger|demerger|stake|buyout|takeover|open offer|divest\w*|block deal|bulk deal|promoters?)\b/i],
  ['Capex / Expansion', /\b(capex|capacity|plant|expansion|facility|commission(?:s|ed|ing)?|greenfield|brownfield|invests?|investment)\b/i],
  ['Approval / Regulatory', /\b(usfda|fda|approvals?|approves?|approved|sebi|rbi|nclt|cci|licen[cs]e|clearance|patent|gets nod)\b/i],
  ['Corporate action', /\b(dividend|bonus|stock split|split|buyback|rights issue|qip|ipo|fund ?rais\w*|raises|preferential|ncds?|warrants?)\b/i],
  ['Management', /\b(ceo|cfo|chairman|resigns?|resignation|appoints?|appointed|director|board meeting)\b/i],
  ['Brokerage view', /\b(target price|brokerage|upgrade[sd]?|downgrade[sd]?|initiates? coverage|buy rating|sell rating|rated (?:buy|sell|hold)|overweight|underweight|crisil|icra|care ratings|credit rating|stocks? to (?:buy|watch)|top stock picks?)\b/i],
  ['Risk', /\b(probe|fraud|penalty|fine[sd]?|default|raid|fire|ban|show[- ]cause|notice|insolvency|cancel\w*)\b/i],
];
const POS = /\b(surge[sd]?|jump[sd]?|soar[sd]?|rall(?:y|ies|ied)|gain[sd]?|rise[sn]?|record|bags?|wins?|won|order|deal|approval|approved|upgrade[sd]?|outperform\w*|beat[s]?|growth|expan\w+|strong|boost\w*|hits? (?:new )?high|buy)\b/i;
const NEG = /\b(fall[sn]?|drops?|dropped|slump\w*|plunge[sd]?|crash\w*|loss|probe|fraud|penalty|downgrade[sd]?|sell|cuts?|resign\w*|default|raid|ban|miss(?:es|ed)?|declines?|weak\w*|concern\w*|warn\w*|slips?|tumbles?)\b/i;

function classify(title) {
  let type = 'News';
  for (const [name, re] of TYPES) if (re.test(title)) { type = name; break; }
  const score = (POS.test(title) ? 1 : 0) - (NEG.test(title) ? 1 : 0);
  return { type, tone: score > 0 ? 'positive' : (score < 0 ? 'negative' : 'neutral') };
}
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
    const r = await fetch(url, { headers: { 'User-Agent': UA } });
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
function isAbout(title, company, sym) {
  const t = normName(title).replace(/ /g, '');
  const toks = normName(company).split(' ').filter((w) => w.length > 2);
  const core = (toks.length > 1 ? toks.slice(0, 2).join('') : toks[0] || '').replace(/ /g, '');
  if (core && t.includes(core)) return true;
  return new RegExp('(^|[^A-Za-z0-9])' + sym.replace(/[^A-Za-z0-9]/g, '') + '([^A-Za-z0-9]|$)').test(title) && sym.length >= 4;
}
// de-duplicate near-identical headlines (first 6 significant words), newest first
function dedupe(items) {
  const seen = new Set(), out = [];
  items.sort((a, b) => b.time - a.time).forEach((it) => {
    const sig = it.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').slice(0, 6).join(' ');
    if (sig && seen.has(sig)) return;
    seen.add(sig); out.push(it);
  });
  return out;
}
function shape(it) {
  // Google appends " - Outlet" to titles
  let title = it.title;
  if (it.source && title.endsWith(' - ' + it.source)) title = title.slice(0, -(it.source.length + 3));
  const c = classify(title);
  return { title, source: it.source, link: it.link, pubDate: new Date(it.time).toISOString(), type: c.type, tone: c.tone };
}

module.exports = async (req, res) => {
  const q = req.query || {};
  const sym = String(q.sym || '').toUpperCase().replace(/[^A-Z0-9&-]/g, '').slice(0, 20);
  if (!sym) { res.status(200).json({ error: 'sym is required' }); return; }
  const name = String(q.name || '').slice(0, 120), industry = String(q.industry || '').slice(0, 80);
  const company = cleanName(name, sym);
  const now = Date.now();
  const errors = {};

  const [newsRes, nseRes] = await Promise.all([
    fetchText(GN(`"${company}" when:${COMPANY_DAYS}d`)).catch((e) => { errors.company = e.message; return null; }),
    fetchText('https://nsearchives.nseindia.com/content/RSS/Online_announcements.xml', 2).catch((e) => { errors.exchange = e.message; return null; }),
  ]);
  let companyRaw = newsRes ? parseRss(newsRes) : [];
  const relevant = (arr) => arr.filter((i) => i.time && i.time >= now - COMPANY_DAYS * 864e5 && i.time <= now + 36e5 && !AGGREGATOR.test(i.title) && isAbout(i.title, company, sym));
  if (newsRes && relevant(companyRaw).length === 0) {
    const alt = await fetchText(GN(`${company} when:${COMPANY_DAYS}d`)).catch((e) => { errors.company = e.message; return null; });
    if (alt) companyRaw = parseRss(alt);
  }
  const secRes = industry ? await fetchText(GN(`"${industry}" sector India (stocks OR earnings OR demand OR policy OR outlook) when:${SECTOR_DAYS}d`)).catch((e) => { errors.sector = e.message; return null; }) : null;

  const companyItems = newsRes ? dedupe(relevant(companyRaw)).slice(0, MAX_COMPANY).map(shape) : [];

  // exchange announcements: match by normalised company name (the feed has no ticker)
  const want = normName(name || sym);
  const exchange = [];
  if (nseRes && want) {
    parseRss(nseRes).forEach((it) => {
      if (normName(it.title) !== want) return;
      const subj = /SUBJECT:\s*(.*)$/i.exec(it.description);
      exchange.push({ subject: subj ? subj[1].trim() : 'Announcement', text: it.description.split('|')[0].trim(), link: it.link, pubDate: isNaN(it.time) ? null : new Date(it.time).toISOString() });
    });
  }
  const secCut = now - SECTOR_DAYS * 864e5;
  const sector = secRes ? dedupe(parseRss(secRes).filter((i) => i.time && i.time >= secCut && i.time <= now + 36e5)).slice(0, MAX_SECTOR).map(shape) : [];

  // "top" development: newest company item with a substantive type, else newest item
  const substantive = companyItems.find((i) => i.type !== 'News' && i.type !== 'Brokerage view') || companyItems[0] || null;
  const top = substantive ? { type: substantive.type, tone: substantive.tone, title: substantive.title, pubDate: substantive.pubDate } : null;

  res.setHeader('Cache-Control', 'public, s-maxage=1800, stale-while-revalidate=3600');
  res.status(200).json({ symbol: sym, name, industry, fetchedAt: new Date().toISOString(), company: companyItems, exchange, sector, top, errors });
};
