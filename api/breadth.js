// api/breadth.js — server-side NSE proxy for the *ongoing* EMA-breadth + 5D-move +
// volume-move update. Fetches only ONE day's bhavcopy (fast, safe inside a single request,
// now returning both close price AND volume per symbol) — the one-time historical backfill
// needed ~300 sequential fetches and was run offline instead (see scripts/backfill_ema.py
// and .claude/skills/nse-market-data/SKILL.md). Read-only: never touches Supabase, never
// sees a service_role key — all math + persistence happens client-side, authenticated as
// the logged-in user, same as every other table in this app. Always returns 200 — a
// not-yet-published day (market still open, holiday) is an `error`, never a 500.

const NSE_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
};

function ddmmyyyy(date) {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  return `${dd}${mm}${date.getFullYear()}`;
}

function parseClosesAndVolumes(text) {
  const lines = text.trim().split('\n');
  const header = lines[0].split(',').map(h => h.trim());
  const symI = header.indexOf('SYMBOL');
  const seriesI = header.indexOf('SERIES');
  const closeI = header.indexOf('CLOSE_PRICE');
  const volI = header.indexOf('TTL_TRD_QNTY');
  const prevCloseI = header.indexOf('PREV_CLOSE');
  const dateI = header.indexOf('DATE1');
  const openI = header.indexOf('OPEN_PRICE'), highI = header.indexOf('HIGH_PRICE'), lowI = header.indexOf('LOW_PRICE');
  if (symI === -1 || seriesI === -1 || closeI === -1 || volI === -1) return null;
  const closes = {};
  const volumes = {};
  const prevCloses = {};
  const opens = {}, highs = {}, lows = {};   // added for the Technical Scans candle charts / swing-based scans
  let fileDate = null;
  for (let i = 1; i < lines.length; i++) {
    const cells = lines[i].split(',');
    if (cells.length <= volI) continue;
    const sym = cells[symI].trim();
    const series = cells[seriesI].trim();
    if (series !== 'EQ') continue;
    if (!fileDate && dateI !== -1) fileDate = cells[dateI].trim(); // the trading date INSIDE the file, e.g. 19-Oct-2026
    const price = parseFloat(cells[closeI].trim());
    const vol = parseFloat(cells[volI].trim());
    if (!isNaN(price)) closes[sym] = price;
    if (!isNaN(vol)) volumes[sym] = vol;
    if (openI !== -1) { const o = parseFloat(cells[openI].trim()); if (!isNaN(o)) opens[sym] = o; }
    if (highI !== -1) { const hh = parseFloat(cells[highI].trim()); if (!isNaN(hh)) highs[sym] = hh; }
    if (lowI !== -1) { const ll = parseFloat(cells[lowI].trim()); if (!isNaN(ll)) lows[sym] = ll; }
    if (prevCloseI !== -1) {
      const prev = parseFloat(cells[prevCloseI].trim());
      if (!isNaN(prev)) prevCloses[sym] = prev;
    }
  }
  return { closes, volumes, prevCloses, opens, highs, lows, fileDate: isoFromNseDate(fileDate) };
}
// '19-Oct-2026' -> '2026-10-19' (null if it can't be read)
function isoFromNseDate(s) {
  const m = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/.exec(s || '');
  if (!m) return null;
  const mon = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(m[2].toLowerCase());
  return mon === -1 ? null : `${m[3]}-${String(mon + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
}

// Index closes for the Technical Scans' Relative Strength scans: Nifty 50, Nifty 500 and Nifty MidSmallcap 400 from NSE's
// all-indices daily file. Returned only when the file's own "Index Date" is the requested day (a holiday serves nothing / an old file).
const IDX_NAMES = { 'nifty 50': 'N50', 'nifty 500': 'N500', 'nifty midsmallcap 400': 'MS400' };
async function fetchIndexCloses(date, wantIso) {
  try {
    const r = await fetch(`https://archives.nseindia.com/content/indices/ind_close_all_${ddmmyyyy(date)}.csv`, { headers: NSE_HEADERS });
    if (!r.ok) return null;
    const lines = (await r.text()).trim().split('\n');
    const h = lines[0].split(',').map((x) => x.trim().toLowerCase());
    const nameI = h.indexOf('index name'), dateI = h.indexOf('index date'), closeI = h.indexOf('closing index value');
    if (nameI === -1 || dateI === -1 || closeI === -1) return null;
    const out = {};
    for (let i = 1; i < lines.length; i++) {
      const c = lines[i].split(',');
      const key = IDX_NAMES[(c[nameI] || '').trim().toLowerCase()];
      if (!key) continue;
      const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec((c[dateI] || '').trim());
      if (!m || `${m[3]}-${m[2]}-${m[1]}` !== wantIso) return null;
      const v = parseFloat(c[closeI]);
      if (!isNaN(v)) out[key] = v;
    }
    return Object.keys(out).length ? out : null;
  } catch (e) { return null; }
}

module.exports = async (req, res) => {
  let date;
  if (req.query && req.query.date) {
    date = new Date(req.query.date);
    if (isNaN(date.getTime())) date = new Date();
  } else {
    date = new Date();
  }

  const url = `https://archives.nseindia.com/products/content/sec_bhavdata_full_${ddmmyyyy(date)}.csv`;
  try {
    const r = await fetch(url, { headers: NSE_HEADERS });
    if (!r.ok) {
      res.status(200).json({ date: date.toISOString().slice(0, 10), closes: null, volumes: null, error: `HTTP ${r.status} (not published yet?)` });
      return;
    }
    const parsed = parseClosesAndVolumes(await r.text());
    if (!parsed || Object.keys(parsed.closes).length === 0) {
      res.status(200).json({ date: date.toISOString().slice(0, 10), closes: null, volumes: null, prevCloses: null, error: 'unexpected response shape' });
      return;
    }
    // On a market holiday NSE's archive serves the PREVIOUS trading day's file under the holiday's name.
    // Saving that as the holiday would double-count a day in every EMA and breadth series — refuse it.
    const wantIso = date.toISOString().slice(0, 10);
    if (parsed.fileDate && parsed.fileDate !== wantIso) {
      res.status(200).json({ date: wantIso, closes: null, volumes: null, prevCloses: null, error: `market closed on ${wantIso} (NSE served the ${parsed.fileDate} file)` });
      return;
    }
    const indices = await fetchIndexCloses(date, wantIso);
    res.status(200).json({ date: wantIso, closes: parsed.closes, volumes: parsed.volumes, prevCloses: parsed.prevCloses, opens: parsed.opens, highs: parsed.highs, lows: parsed.lows, indices, error: null });
  } catch (e) {
    res.status(200).json({ date: date.toISOString().slice(0, 10), closes: null, volumes: null, error: e.message || String(e) });
  }
};
