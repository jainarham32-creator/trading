// api/cron-breadth.js — daily scheduled job (Vercel Cron, see vercel.json) that keeps
// market_breadth_history, ema_state, and market_regime current for every user, independent
// of whether anyone actually opens the app that day.
//
// This is the ONE place in the whole project that uses a Supabase service_role key — every
// other write happens client-side, authenticated as the logged-in user (see supabase-backend
// skill). service_role is required here specifically because a cron job has no user session
// to authenticate as, and this app duplicates market-wide breadth/regime data per user
// (rather than one shared row) — a deliberate earlier tradeoff specifically to avoid ever
// needing this key, revisited only now because genuinely day-independent updates aren't
// possible any other way. The key lives only as a server-side Vercel environment variable —
// never in this repo, never sent to the browser.
//
// Protected by CRON_SECRET: Vercel automatically sends `Authorization: Bearer $CRON_SECRET`
// on scheduled invocations when that env var is set, so this can't be triggered by anyone
// hitting the URL directly.

const { createClient } = require('@supabase/supabase-js');

const SUPABASE_URL = 'https://xrvkzxqzfchcpudfyapt.supabase.co';
const NSE_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
};

// ---- Regime score v5 — MUST be kept in sync by hand with REGIME_CONFIG / computeRegimeScore()
// in index.html if that formula ever changes. 4 components, 0-100:
//   % of Nifty 500 above 200 DMA (30%, as-is) · market thrust (25%, 5-day avg of adv/(adv+dec)*100)
//   · new highs vs lows (25%, 5-day avg of NH/(NH+NL)*100) · PCR (20%, 0.7→0, 1.0→50, 1.3→100,
//   capped at 70 above 1.6). ≥60 Risk-On, 40–59 Neutral, <40 Risk-Off. ----
const REGIME_CONFIG = {
  weights: { above200: 30, thrust: 25, highsLows: 25, pcr: 20 },
  thresholds: { riskOn: 60, riskOff: 40 },
  avgDays: 5,
  pcr: { zeroAt: 0.7, midAt: 1.0, fullAt: 1.3, crowdedAbove: 1.6, crowdedCap: 70 },
};
function clamp01to100(v) { return Math.max(0, Math.min(100, v)); }
function pcrScore(p) {
  if (p == null || isNaN(p)) return null;
  const c = REGIME_CONFIG.pcr;
  let s;
  if (p <= c.zeroAt) s = 0;
  else if (p <= c.midAt) s = (p - c.zeroAt) / (c.midAt - c.zeroAt) * 50;
  else if (p < c.fullAt) s = 50 + (p - c.midAt) / (c.fullAt - c.midAt) * 50;
  else s = 100;
  if (p > c.crowdedAbove) s = Math.min(s, c.crowdedCap);
  return s;
}
// rows are newest-first breadth rows (snake_case DB columns)
function avgRecent(rows, fn) {
  const vals = [];
  for (const r of rows) {
    const v = fn(r);
    if (v != null && !isNaN(v)) vals.push(v);
    if (vals.length >= REGIME_CONFIG.avgDays) break;
  }
  return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
}
function computeRegimeScore(rows, pcr) {
  const W = REGIME_CONFIG.weights;
  const latest = rows[0] || null;
  const raw = {
    above200: latest ? latest.pct_above_200ema : null,
    thrust: avgRecent(rows, (r) => {
      if (r.count_advances == null || r.count_declines == null) return null;
      const t = r.count_advances + r.count_declines;
      return t ? r.count_advances / t * 100 : null;
    }),
    highsLows: avgRecent(rows, (r) => {
      if (r.count_newhigh_n500 == null || r.count_newlow_n500 == null) return null;
      const t = r.count_newhigh_n500 + r.count_newlow_n500;
      return t ? r.count_newhigh_n500 / t * 100 : 50;
    }),
    pcr: pcr == null ? null : pcr,
  };
  const s = {
    above200: raw.above200 == null ? null : clamp01to100(raw.above200),
    thrust: raw.thrust == null ? null : clamp01to100(raw.thrust),
    highsLows: raw.highsLows == null ? null : clamp01to100(raw.highsLows),
    pcr: pcrScore(raw.pcr),
  };
  if (Object.keys(W).some((k) => s[k] == null)) return { score: null, label: null };
  const total = Object.values(W).reduce((a, b) => a + b, 0);
  const score = Math.round(Object.keys(W).reduce((a, k) => a + s[k] * W[k] / total, 0));
  const label = score >= REGIME_CONFIG.thresholds.riskOn ? 'Risk-On' : (score >= REGIME_CONFIG.thresholds.riskOff ? 'Neutral' : 'Risk-Off');
  return { score, label };
}
// Upsert that survives a missing optional column (migration_008 not run yet): on a
// "column ... does not exist / schema cache" error, retry once without the optional columns.
async function upsertTolerant(supabase, table, row, onConflict, optionalCols) {
  let res = await supabase.from(table).upsert(row, { onConflict });
  if (res.error && /column|schema cache/i.test(res.error.message || '')) {
    const slim = Object.assign({}, row);
    optionalCols.forEach((c) => delete slim[c]);
    res = await supabase.from(table).upsert(slim, { onConflict });
  }
  return res.error;
}

// ---- Bhavcopy fetch — mirrors api/breadth.js's own parser (kept separate/duplicated rather
// than imported, since that file's default export is a request handler, not a reusable
// function; both are small and stable enough that duplication is lower-risk than refactoring
// a working, tested file). ----
function ddmmyyyy(date) {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  return `${dd}${mm}${date.getFullYear()}`;
}
function parseClosesAndVolumes(text) {
  const lines = text.trim().split('\n');
  const header = lines[0].split(',').map((h) => h.trim());
  const symI = header.indexOf('SYMBOL');
  const seriesI = header.indexOf('SERIES');
  const closeI = header.indexOf('CLOSE_PRICE');
  const volI = header.indexOf('TTL_TRD_QNTY');
  const prevCloseI = header.indexOf('PREV_CLOSE');
  const dateI = header.indexOf('DATE1');
  const openI = header.indexOf('OPEN_PRICE'), highI = header.indexOf('HIGH_PRICE'), lowI = header.indexOf('LOW_PRICE');
  if (symI === -1 || seriesI === -1 || closeI === -1 || volI === -1) return null;
  const closes = {}, volumes = {}, prevCloses = {};
  const opens = {}, highs = {}, lows = {};   // for the Technical Scans candle charts
  let fileDate = null; // the trading date INSIDE the file, e.g. 19-Oct-2026
  for (let i = 1; i < lines.length; i++) {
    const cells = lines[i].split(',');
    if (cells.length <= volI) continue;
    const sym = cells[symI].trim();
    if (cells[seriesI].trim() !== 'EQ') continue;
    if (!fileDate && dateI !== -1) fileDate = cells[dateI].trim();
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
async function fetchBhavcopy(date) {
  const url = `https://archives.nseindia.com/products/content/sec_bhavdata_full_${ddmmyyyy(date)}.csv`;
  try {
    const r = await fetch(url, { headers: NSE_HEADERS });
    if (!r.ok) return { error: `HTTP ${r.status}` };
    const parsed = parseClosesAndVolumes(await r.text());
    if (!parsed || !Object.keys(parsed.closes).length) return { error: 'unexpected response shape' };
    // Holiday guard: NSE serves the previous trading day's file under a holiday's name — never save it as a new day.
    if (parsed.fileDate && parsed.fileDate !== date.toISOString().slice(0, 10)) return { error: `market closed (NSE served the ${parsed.fileDate} file)` };
    const wantIso = date.toISOString().slice(0, 10);
    const indices = await fetchIndexCloses(date, wantIso);
    return { date: wantIso, closes: parsed.closes, volumes: parsed.volumes, prevCloses: parsed.prevCloses, opens: parsed.opens, highs: parsed.highs, lows: parsed.lows, indices };
  } catch (e) {
    return { error: e.message || String(e) };
  }
}

// One day's whole-universe EMA/breadth update, given prior ema_state.state — same math as
// updateBreadthIfNeeded() in index.html; keep the two in sync by hand if either changes.
function computeBreadthUpdate(resp, priorState) {
  const state = Object.assign({}, priorState);
  const k50 = 2 / 51, k200 = 2 / 201;
  let above50 = 0, above200 = 0, counted = 0;
  let up20_5d = 0, up30_5d = 0, up4pctVol = 0, down4pctVol = 0;
  let newHighN500 = 0, newLowN500 = 0;
  Object.keys(resp.closes).forEach((sym) => {
    const prior = state[sym];
    if (!prior || prior.ema50 == null || prior.ema200 == null) return;
    const price = resp.closes[sym];
    const vol = resp.volumes ? resp.volumes[sym] : null;
    const newEma50 = price * k50 + prior.ema50 * (1 - k50);
    const newEma200 = price * k200 + prior.ema200 * (1 - k200);

    const recentCloses = Array.isArray(prior.recentCloses) ? prior.recentCloses.slice() : [];
    if (recentCloses.length >= 6 && recentCloses[0]) {
      const pct5d = (price - recentCloses[0]) / recentCloses[0] * 100;
      if (pct5d >= 20) up20_5d++;
      if (pct5d >= 30) up30_5d++;
    }
    recentCloses.push(price);
    if (recentCloses.length > 6) recentCloses.shift();

    const recentVolumes = Array.isArray(prior.recentVolumes) ? prior.recentVolumes.slice() : [];
    if (recentVolumes.length >= 20 && vol != null && prior.lastClose) {
      const last20 = recentVolumes.slice(-20); // spike test stays on a 20-day average even though 30 days are stored
      const priorAvgVol = last20.reduce((a, b) => a + b, 0) / last20.length;
      const pct1d = (price - prior.lastClose) / prior.lastClose * 100;
      if (priorAvgVol && vol > priorAvgVol * 1.5) {
        if (pct1d >= 4) up4pctVol++;
        else if (pct1d <= -4) down4pctVol++;
      }
    }
    if (vol != null) {
      recentVolumes.push(vol);
      if (recentVolumes.length > 30) recentVolumes.shift(); // 30 days: RS Filter Study's average-turnover filter
    }

    const rsCloses = Array.isArray(prior.rsCloses) ? prior.rsCloses.slice() : [];
    rsCloses.push(price);
    if (rsCloses.length > 66) rsCloses.shift();

    const close252 = Array.isArray(prior.close252) ? prior.close252.slice() : [];
    if (close252.length === 252) {
      if (price > Math.max(...close252)) newHighN500++;
      else if (price < Math.min(...close252)) newLowN500++;
    }
    close252.push(price);
    if (close252.length > 252) close252.shift();

    state[sym] = { ema50: newEma50, ema200: newEma200, lastClose: price, lastDate: resp.date, recentCloses, recentVolumes, rsCloses, close252 };
    counted++;
    if (price > newEma50) above50++;
    if (price > newEma200) above200++;
  });

  let advances = 0, declines = 0, unchanged = 0;
  if (resp.prevCloses) {
    Object.keys(resp.closes).forEach((sym) => {
      const prev = resp.prevCloses[sym];
      if (prev == null || !prev) return;
      const price = resp.closes[sym];
      if (price > prev) advances++;
      else if (price < prev) declines++;
      else unchanged++;
    });
  }

  if (counted === 0) return null;
  return {
    state,
    breadthRow: {
      pct_above_50ema: +(above50 / counted * 100).toFixed(2),
      pct_above_200ema: +(above200 / counted * 100).toFixed(2),
      count_up20_5d: up20_5d, count_up30_5d: up30_5d,
      count_up4pct_vol: up4pctVol, count_down4pct_vol: down4pctVol,
      count_newhigh_n500: newHighN500, count_newlow_n500: newLowN500,
      count_advances: advances, count_declines: declines, count_unchanged: unchanged,
    },
  };
}

// ---- price_history (Technical Scans) — keep in sync by hand with applyPriceDay()/ensurePriceHistoryCurrent()
// in index.html. Up to 252 split/bonus/dividend-adjusted closes + 50 volumes per Nifty 750 stock. NSE adjusts
// PREV_CLOSE on the ex-date of a corporate action, so a PREV_CLOSE that differs from our stored last close
// means the stored series is rescaled by that ratio. ----
const PH_DAYS = 252, PH_VOL = 252;
// Next CALENDAR day: NSE holds occasional weekend special sessions (Budget day, Muhurat trading) that a weekday-only walk would skip.
function nextDayIso(iso) {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}
function applyPriceDay(ph, resp) {
  if (!resp || !resp.closes || !resp.date || (ph.lastDate && resp.date <= ph.lastDate)) return false;
  Object.keys(ph.s).forEach((sym) => {
    const e = ph.s[sym], lastC = e.c[e.c.length - 1], px = resp.closes[sym];
    const hasOhlc = Array.isArray(e.o);   // older stored rows (before the candle upgrade) have no OHLC arrays
    if (px == null) { e.c.push(lastC); e.v.push(0); if (hasOhlc) { e.o.push(0); e.h.push(0); e.l.push(0); } }
    else {
      const prev = resp.prevCloses ? resp.prevCloses[sym] : null;
      if (prev && lastC && Math.abs(prev / lastC - 1) > 0.0005) {
        const f = prev / lastC;
        for (let i = 0; i < e.c.length; i++) e.c[i] = Math.round(e.c[i] * f * 1000) / 1000;
      }
      e.c.push(px);
      e.v.push(resp.volumes && resp.volumes[sym] != null ? resp.volumes[sym] : 0);
      if (hasOhlc) {
        const bp = (val) => (val != null && px) ? Math.round((val / px - 1) * 1e4) : 0;
        e.o.push(bp(resp.opens && resp.opens[sym])); e.h.push(bp(resp.highs && resp.highs[sym])); e.l.push(bp(resp.lows && resp.lows[sym]));
      }
    }
    if (e.c.length > PH_DAYS) e.c.shift();
    if (e.v.length > PH_VOL) e.v.shift();
    if (hasOhlc) { if (e.o.length > PH_DAYS) e.o.shift(); if (e.h.length > PH_DAYS) e.h.shift(); if (e.l.length > PH_DAYS) e.l.shift(); }
  });
  // index series (Nifty 50 / 500 / MidSmallcap 400) aligned with ph.dates; a day with no index file carries the last value forward
  if (ph.idx) {
    Object.keys(ph.idx).forEach((k) => {
      const a = ph.idx[k], v = resp.indices && resp.indices[k];
      a.push(v != null ? v : a[a.length - 1]);
      if (a.length > PH_DAYS + 1) a.shift();
    });
  }
  ph.dates.push(resp.date);
  if (ph.dates.length > PH_DAYS) ph.dates.shift();
  if (ph.idx) Object.keys(ph.idx).forEach((k) => { while (ph.idx[k].length > ph.dates.length) ph.idx[k].shift(); });
  ph.lastDate = resp.date;
  return true;
}
// Applies every missing trading day up to `bhav.date`, in order. A weekday with no file / NSE's duplicate
// holiday file is a holiday (skipped); any other failure stops the catch-up so no silent gap is left.
async function updatePriceHistoryForUser(supabase, userId, bhav, bhavCache, log) {
  const { data, error } = await supabase.from('price_history').select('state').eq('user_id', userId).maybeSingle();
  if (error) { log.push(`${userId}: price_history unavailable (${error.message})`); return; }
  const ph = data && data.state;
  if (!ph || !ph.s || !ph.lastDate) { log.push(`${userId}: price_history not seeded yet — skipped`); return; }
  let d = nextDayIso(ph.lastDate), applied = 0, guard = 0;
  while (d <= bhav.date && guard++ < 15) {
    let b = d === bhav.date ? bhav : bhavCache.get(d);
    if (!b) { b = await fetchBhavcopy(new Date(d + 'T00:00:00Z')); bhavCache.set(d, b); }
    if (b.closes) { if (applyPriceDay(ph, b)) applied++; }
    else if (!/market closed|HTTP 404/i.test(b.error || '')) { log.push(`${userId}: price_history catch-up stopped at ${d}: ${b.error}`); break; }
    d = nextDayIso(d);
  }
  if (!applied) { log.push(`${userId}: price_history already current (${ph.lastDate})`); return; }
  const { error: upErr } = await supabase.from('price_history').upsert({ user_id: userId, state: ph, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
  log.push(`${userId}: price_history +${applied} day(s) → ${ph.lastDate}${upErr ? ` — error: ${upErr.message}` : ''}`);
}

module.exports = async (req, res) => {
  if (req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) {
    res.status(401).json({ error: 'unauthorized' });
    return;
  }
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) {
    res.status(500).json({ error: 'SUPABASE_SERVICE_ROLE_KEY not configured' });
    return;
  }
  const supabase = createClient(SUPABASE_URL, serviceKey);
  const log = [];

  // NSE is shut on weekends — checked in IST, since this function's own clock is UTC.
  const nowIst = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' }));
  if (nowIst.getDay() === 0 || nowIst.getDay() === 6) {
    res.status(200).json({ skipped: 'weekend', log });
    return;
  }

  const bhav = await fetchBhavcopy(new Date());
  if (bhav.error) {
    res.status(200).json({ skipped: `bhavcopy not available: ${bhav.error}`, log });
    return;
  }

  // Call the PUBLIC production domain, not req.headers.host: on a cron invocation the host is the
  // deployment URL, which can sit behind Vercel's deployment protection and answer with an HTML
  // login page instead of JSON (this is why earlier cron snapshots saved with empty VIX/PCR).
  let liveRegime = {};
  const regimeHosts = [process.env.VERCEL_PROJECT_PRODUCTION_URL, 'trading.arhamjain.in', req.headers.host].filter(Boolean);
  for (const h of regimeHosts) {
    try {
      const r = await fetch(`https://${h}/api/regime`);
      const j = await r.json();
      if (j && (j.vix != null || j.pcr != null)) { liveRegime = j; log.push(`api/regime ok via ${h}`); break; }
      log.push(`api/regime via ${h}: no vix/pcr in response (HTTP ${r.status})`);
    } catch (e) {
      log.push(`api/regime via ${h} failed: ${e.message || e}`);
    }
  }

  const { data: usersData, error: usersErr } = await supabase.auth.admin.listUsers({ perPage: 1000 });
  if (usersErr) {
    res.status(500).json({ error: `listUsers failed: ${usersErr.message}` });
    return;
  }

  const bhavCache = new Map();   // dates already fetched this run (shared across users)
  for (const user of usersData.users) {
    const userId = user.id;
    try {
      await updatePriceHistoryForUser(supabase, userId, bhav, bhavCache, log);
    } catch (e) {
      log.push(`${userId}: price_history FAILED — ${e.message || e}`);
    }
    try {
      const { data: stateRow } = await supabase.from('ema_state').select('state').eq('user_id', userId).maybeSingle();
      const priorState = stateRow ? stateRow.state : {};

      const { data: latestBreadth } = await supabase.from('market_breadth_history').select('snapshot_date').eq('user_id', userId).order('snapshot_date', { ascending: false }).limit(1).maybeSingle();
      if (latestBreadth && latestBreadth.snapshot_date === bhav.date) {
        log.push(`${userId}: breadth already up to date (${bhav.date})`);
      } else {
        const updated = computeBreadthUpdate(bhav, priorState);
        if (updated) {
          const { error: emaErr } = await supabase.from('ema_state').upsert({ user_id: userId, state: updated.state }, { onConflict: 'user_id' });
          const histErr = await upsertTolerant(supabase, 'market_breadth_history',
            Object.assign({ user_id: userId, snapshot_date: bhav.date }, updated.breadthRow),
            'user_id,snapshot_date', ['count_unchanged']);
          log.push(`${userId}: breadth updated for ${bhav.date}${emaErr ? ` (ema_state error: ${emaErr.message})` : ''}${histErr ? ` (history error: ${histErr.message})` : ''}`);
        } else {
          log.push(`${userId}: breadth update skipped (no matching symbols)`);
        }
      }

      // newest-first stored breadth rows: the score's 5-day averages and the 200-DMA input all come from these
      const { data: recentBreadth } = await supabase.from('market_breadth_history').select('*').eq('user_id', userId).order('snapshot_date', { ascending: false }).limit(10);
      const scored = computeRegimeScore(recentBreadth || [], liveRegime.pcr ?? null);

      const regimeErr = await upsertTolerant(supabase, 'market_regime', {
        user_id: userId,
        snapshot_date: new Date().toISOString().slice(0, 10),
        vix: liveRegime.vix ?? null,
        pcr: liveRegime.pcr ?? null,
        regime_label: scored.label,
        regime_score: scored.score,
        nifty500_close: liveRegime.nifty500Close ?? null,
      }, 'user_id,snapshot_date', ['regime_score']);
      log.push(`${userId}: regime snapshot saved (${scored.label ?? 'no score'}${scored.score != null ? ' ' + scored.score : ''})${regimeErr ? ` — error: ${regimeErr.message}` : ''}`);
    } catch (e) {
      log.push(`${userId}: FAILED — ${e.message || e}`);
    }
  }

  res.status(200).json({ date: bhav.date, usersProcessed: usersData.users.length, log });
};
