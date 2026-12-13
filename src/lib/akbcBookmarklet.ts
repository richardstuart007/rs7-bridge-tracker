//==============================================================================================
//  1) DESCRIPTION
//    buildAkbcScript / buildTrackedScript — the code the nzbridge bookmarks (rows 1e and 2e)
//    run: they load nzbridge.co.nz data from the user's own browser tab, where Cloudflare lets
//    the requests through, into the app the bookmark was copied from.
//    buildBookmarkLoader — the installed bookmark itself: fetches the script and runs it.
//
//    Parameters:
//      base     — this app's origin, e.g. http://localhost:4040; the bookmark always posts to
//                 the app (and so the database) it was copied from
//      delayMs  — pause before every nzbridge fetch after the first
//      from     — AKBC only: YYYY-MM-DD = gap fill from this day; null = the normal catch-up
//                 from the last stored AKBC day + 1 (see NOTES)
//      recheck  — AKBC only: a gap fill also searches days 1e has already searched
//      bookmark — loader only: 'akbc' or 'tracked'
//
//    Returns:
//      the script text; buildBookmarkLoader the `javascript:` bookmark URL
//
//  2) NOTES
//    The bookmark is only a loader, installed once: each click fetches the script from
//    /api/build/bookmark-script, built with the settings the row's Run saved (tbm_bookmarks).
//
//    Both share bookmarkletPrelude(): the progress box (fixed, top right, × to close), line
//    helpers, the delayMs pause before every nzbridge fetch after the first,
//    and the "must be on nzbridge" check.
//
//    AKBC (1e) per click:
//      1. GET <base>/api/build/akbc-next-day → { next_date, cap }; lists every day this click
//         covers (up to AKBC_BOOKMARKLET_MAX_DAYS, never past cap) as "waiting"
//      2. Per day: fetch the day's AKBC search → POST it to /api/build/import-akbc-page. A day
//         with no sessions (400 + empty) is skipped.
//      3. Busy day (400 + capped — the search hit nzbridge's 100-row limit): search again
//         with mp_exclude_zero=y (only rows that earned master points), collect every run_id
//         link, then fetch each session's own page and POST it with ?run_id=N, so each
//         session loads with all its pairs. /api/build/akbc-missing says which are already
//         stored; those are not fetched. One sub-line per session. If this search also
//         reaches 100 rows, the sessions it lists are loaded and the click carries on; a
//         session outside those rows is missed (accepted by the user, 2026-12-13).
//
//    AKBC gap fill (from set): days run from `from` up to the day before the normal catch-up's
//      start (next-day's next_date, or past cap when up to date). After each completed day the
//      script moves tbm_bookmarks.bm_from on (/api/build/bookmark-gap), so the next click
//      carries on; at the end it clears it and the next click is the normal catch-up. A
//      from that is already past the end is cleared and the normal catch-up runs at once. Days
//      already searched (next-day's done_days) are skipped unless `recheck`; the first day of
//      a click is always searched, so a busy day that stopped part-way is completed. A failed
//      day is not advanced past, so the next click retries it.
//
//    Tracked (2e) per click — mirrors scrapeTrackedPlayerSessions, no date filter:
//      1. GET <base>/api/build/tracked-players → { batch, players }; one line per player
//      2. Per player: fetch online-points.html → POST it to /api/build/tracked-missing (logs
//         the per-player row) → for each missing run_id, fetch its session page → POST it to
//         /api/build/import-akbc-page?group=tracked&run_id=N
//      3. At most TRACKED_BOOKMARKLET_MAX_SESSIONS session pages per click; the rest wait for
//         the next click (stored run_ids drop out, so it carries on by itself)
//      4. Finally POST the totals to /api/build/tracked-done (the click's combined row)
//
//    Any other failure stops the click; what's left is marked "not run". The scripts are
//    plain browser JavaScript inside strings — they run on nzbridge's page, not in this app.
//
//  3) CHANGE HISTORY
//    2026-12-11 — all days listed up front and updated in place; bigger box with × and a
//                 summary line; busy-day path via mp_exclude_zero=y + per-run_id pages
//    2026-12-11 — buildTrackedBookmarklet added; shared prelude; busy-day session pages are
//                 posted with ?run_id=N
//    2026-12-12 — buildAkbcBookmarklet takes an optional `from` (gap-fill bookmark)
//    2026-12-13 — a day whose master-points search also reaches 100 rows no longer stops the
//                 click: the sessions it lists are loaded
//    2026-12-13 — delayMs parameter (the page's "Delay (s)" box) + bookmarkletDelayMs; a busy
//                 day's stored sessions are not fetched; day lines show "already stored"
//    2026-12-13 — gap fill skips days already searched; `recheck` parameter searches them too
//    2026-12-13 — the bookmark is now a loader (buildBookmarkLoader); the builders return the
//                 script, renamed buildAkbcScript / buildTrackedScript; gap progress moved from
//                 the browser's localStorage to tbm_bookmarks; bookmarkletDelayMs removed
//==============================================================================================

import {
  AKBC_CLUB_NZB, AKBC_BOOKMARKLET_MAX_DAYS, TRACKED_BOOKMARKLET_MAX_SESSIONS, NZB_ORIGIN
} from '@/src/lib/constants'

export function buildAkbcScript(base: string, delayMs: number, from: string | null, recheck: boolean): string {
  const script = `(async () => {
${bookmarkletPrelude(base, 'RS7 AKBC', delayMs)}
  const CLUB = ${AKBC_CLUB_NZB};
  const MAX = ${AKBC_BOOKMARKLET_MAX_DAYS};
  const FROM = ${JSON.stringify(from)};
  const RECHECK = ${recheck};
  async function saveGap(day) {
    const saved = await postPage('/api/build/bookmark-gap', JSON.stringify({ from: day }));
    if (!saved.ok) throw new Error('could not save the gap position: ' + saved.j.error);
  }
  function searchUrl(day, excludeZero) {
    const zero = excludeZero ? '&mp_exclude_zero=y' : '';
    const result = '/results.html?mp_filter_club=' + CLUB + '&date_start=' + day + '&date_end=' + day + zero + '&mp_results=Search';
    return result;
  }

  const totals = { days: 0, sessions: 0, pairs: 0 };
  let days = [];
  let i = 0;
  try {
    const nxRes = await fetch(BASE + '/api/build/akbc-next-day');
    const nx = await nxRes.json();
    if (!nxRes.ok) { setLine(footer, 'next-day failed: ' + nx.error, RED); return; }
    let gap = FROM !== null;
    let skipped = 0;
    let d, stop;
    if (gap) {
      d = FROM;
      stop = nx.next_date || nextDay(nx.cap);
      if (d >= stop) { await saveGap(null); gap = false; }
    }
    if (!gap) {
      if (!nx.next_date) { setLine(footer, 'Up to date (to ' + nx.cap + ')', GREEN); return; }
      d = nx.next_date;
      stop = nextDay(nx.cap);
    }
    const doneDays = new Set(gap && !RECHECK ? nx.done_days : []);
    while (days.length < MAX && d < stop) {
      if (days.length > 0 && doneDays.has(d)) { skipped++; d = nextDay(d); continue; }
      const wrap = document.createElement('div');
      list.appendChild(wrap);
      days.push({ label: d, day: d, wrap: wrap, line: addLine(wrap, d + '   waiting', GREY, false) });
      d = nextDay(d);
    }
    title.textContent = HEADING + (gap ? '   gap fill' : '') + '   ' + days.length + ' days: ' + days[0].day + ' – ' + days[days.length - 1].day;
    if (skipped > 0) addLine(list, skipped + ' days already searched — skipped', GREY, false);

    for (i = 0; i < days.length; i++) {
      const it = days[i];
      setLine(it.line, it.day + '   fetching…', BLUE);
      const first = await postPage('/api/build/import-akbc-page?day=' + it.day, await getNzb(searchUrl(it.day, false)));
      if (first.ok) {
        setLine(it.line, it.day + '   ' + first.j.run_ids + ' sessions' + (first.j.stored > 0 ? ' (' + first.j.stored + ' already stored)' : '') + ', ' + first.j.pairs + ' pairs, built ' + first.j.sessions + ' sessions / ' + first.j.results + ' results', BLACK);
        totals.sessions += first.j.run_ids;
        totals.pairs += first.j.pairs;
      } else if (first.j.empty) {
        setLine(it.line, it.day + '   no sessions', GREY);
      } else if (first.j.capped) {
        setLine(it.line, it.day + '   busy day (100 rows) — finding every session…', BLUE);
        const zeroHtml = await getNzb(searchUrl(it.day, true));
        const doc = new DOMParser().parseFromString(zeroHtml, 'text/html');
        const links = [...doc.querySelectorAll('a[href*="run_id="]')];
        const ids = [...new Set(links.map(a => (a.getAttribute('href').match(/run_id=(\\d+)/) || [])[1]).filter(Boolean))];
        if (ids.length === 0) throw new Error(it.day + ': busy day, but no sessions found in the master-points search');
        const chk = await postPage('/api/build/akbc-missing', JSON.stringify({ day: it.day, run_ids: ids.map(Number) }));
        if (!chk.ok) throw new Error(it.day + ': ' + chk.j.error);
        const storedNote = chk.j.stored.length > 0 ? ' (' + chk.j.stored.length + ' already stored)' : '';
        setLine(it.line, it.day + '   busy day — ' + ids.length + ' sessions' + storedNote, BLACK);
        chk.j.stored.forEach(id => addLine(it.wrap, 'run_id ' + id + '   already stored', GREY, true));
        totals.sessions += chk.j.stored.length;
        const subs = chk.j.missing.map(id => ({ id: id, line: addLine(it.wrap, 'run_id ' + id + '   waiting', GREY, true) }));
        for (let s = 0; s < subs.length; s++) {
          const sub = subs[s];
          setLine(sub.line, 'run_id ' + sub.id + '   fetching…', BLUE);
          const one = await postPage('/api/build/import-akbc-page?run_id=' + sub.id, await getNzb('/results.html?run_id=' + sub.id));
          if (!one.ok) {
            for (let k = s + 1; k < subs.length; k++) setLine(subs[k].line, 'run_id ' + subs[k].id + '   not run', GREY);
            throw new Error('run_id ' + sub.id + ': ' + one.j.error + ' — ' + it.day + ' is only partly loaded (' + s + ' of ' + subs.length + ' sessions)');
          }
          setLine(sub.line, 'run_id ' + sub.id + '   ' + one.j.pairs + ' pairs, built ' + one.j.sessions + ' sessions / ' + one.j.results + ' results', BLACK);
          totals.sessions += one.j.run_ids;
          totals.pairs += one.j.pairs;
        }
      } else {
        throw new Error(it.day + ': ' + first.j.error);
      }
      totals.days++;
      if (gap) await saveGap(i + 1 < days.length ? days[i + 1].day : d < stop ? d : null);
    }
    const more = d < stop;
    const doneTail = gap ? ' — gap filled: click the bookmark again for the normal catch-up' : ' — up to date (to ' + nx.cap + ')';
    const tail = more ? ' — click the bookmark again to continue' : doneTail;
    setLine(footer, 'Done: ' + totals.days + ' days, ' + totals.sessions + ' sessions, ' + totals.pairs + ' pairs' + tail, GREEN);
  } catch (e) {
    failAt(days, i, e);
  }
})();`
  return script
}

export function buildTrackedScript(base: string, delayMs: number): string {
  const script = `(async () => {
${bookmarkletPrelude(base, 'RS7 Tracked', delayMs)}
  const MAXS = ${TRACKED_BOOKMARKLET_MAX_SESSIONS};

  const started = Date.now();
  const totals = { players: 0, fetched: 0, pairs: 0, sessions: 0, results: 0 };
  let rows = [];
  let i = 0;
  let batch = null;
  try {
    const plRes = await fetch(BASE + '/api/build/tracked-players');
    const pl = await plRes.json();
    if (!plRes.ok) { setLine(footer, 'tracked-players failed: ' + pl.error, RED); return; }
    if (pl.players.length === 0) { setLine(footer, 'No tracked players', GREY); return; }
    batch = pl.batch;
    title.textContent = HEADING + '   ' + pl.players.length + ' players (batch ' + batch + ', max ' + MAXS + ' sessions)';
    rows = pl.players.map(p => {
      const wrap = document.createElement('div');
      list.appendChild(wrap);
      const row = { label: p.name, p: p, wrap: wrap, line: addLine(wrap, p.name + '   waiting', GREY, false) };
      return row;
    });

    let full = false;
    for (i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (totals.fetched >= MAXS) { full = true; break; }
      setLine(r.line, r.p.name + '   checking…', BLUE);
      const page = await getNzb('/online-points.html?mpsr=1&mp_user=' + r.p.player_nzb);
      const chk = await postPage('/api/build/tracked-missing?plid=' + r.p.plid + '&batch=' + batch + '&sub_sub=' + r.p.sub_sub, page);
      if (!chk.ok) throw new Error(r.p.name + ': ' + chk.j.error);
      totals.players++;
      const miss = chk.j.missing;
      if (miss.length === 0) { setLine(r.line, r.p.name + '   up to date (' + chk.j.on_page + ' on page)', GREY); continue; }
      const take = miss.slice(0, MAXS - totals.fetched);
      const part = take.length < miss.length ? ' — ' + take.length + ' this click' : '';
      setLine(r.line, r.p.name + '   ' + miss.length + ' missing of ' + chk.j.on_page + part, BLACK);
      const subs = take.map(id => ({ id: id, line: addLine(r.wrap, 'run_id ' + id + '   waiting', GREY, true) }));
      for (let s = 0; s < subs.length; s++) {
        const sub = subs[s];
        setLine(sub.line, 'run_id ' + sub.id + '   fetching…', BLUE);
        const one = await postPage('/api/build/import-akbc-page?group=tracked&run_id=' + sub.id, await getNzb('/results.html?run_id=' + sub.id));
        totals.fetched++;
        if (!one.ok && one.j.empty) { setLine(sub.line, 'run_id ' + sub.id + '   no pairs on the page', GREY); continue; }
        if (!one.ok) {
          for (let k = s + 1; k < subs.length; k++) setLine(subs[k].line, 'run_id ' + subs[k].id + '   not run', GREY);
          throw new Error('run_id ' + sub.id + ': ' + one.j.error);
        }
        setLine(sub.line, 'run_id ' + sub.id + '   ' + one.j.from_date + '   ' + one.j.pairs + ' pairs, built ' + one.j.sessions + ' sessions / ' + one.j.results + ' results', BLACK);
        totals.pairs += one.j.pairs;
        totals.sessions += one.j.sessions;
        totals.results += one.j.results;
      }
      if (take.length < miss.length) { full = true; i++; break; }
    }
    for (let k = i; k < rows.length; k++) setLine(rows[k].line, rows[k].p.name + '   next click', GREY);
    const tail = full ? ' — limit of ' + MAXS + ' reached, click the bookmark again to continue' : ' — all players checked';
    setLine(footer, 'Done: ' + totals.players + ' players, ' + totals.fetched + ' sessions fetched, ' + totals.pairs + ' pairs' + tail, GREEN);
  } catch (e) {
    failAt(rows, i, e);
  } finally {
    if (batch !== null) {
      try {
        await fetch(BASE + '/api/build/tracked-done', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ batch: batch, players: totals.players, sessions_fetched: totals.fetched, pairs: totals.pairs, sessions: totals.sessions, results: totals.results, duration_ms: Date.now() - started })
        });
      } catch (e) {
        addLine(list, 'Could not log the click summary: ' + e.message, RED, false);
      }
    }
  }
})();`
  return script
}

export function buildBookmarkLoader(base: string, bookmark: 'akbc' | 'tracked'): string {
  const url = `${base}/api/build/bookmark-script?bookmark=${bookmark}`
  const loader = `void (async () => {
  try {
    const res = await fetch(${JSON.stringify(url)});
    const text = await res.text();
    if (!res.ok) throw new Error(text);
    (0, eval)(text);
  } catch (e) {
    alert('RS7: ' + e.message + (e.message === 'Failed to fetch' ? ' — is the app running at ' + ${JSON.stringify(base)} + '?' : ''));
  }
})();`
  const bookmarklet = `javascript:${encodeURIComponent(loader)}`
  return bookmarklet
}

//----------------------------------------------------------------------------------
//  bookmarkletPrelude — the browser-side code both bookmarks start with: constants, the
//  progress box (title, list, footer, × close), addLine / setLine / nextDay / pause,
//  getNzb (paused nzbridge fetch), postPage (POST to this app), failAt (marks the failed
//  item and the rest "not run"), and the must-be-on-nzbridge check (returns early)
//  Params:
//    base    — this app's origin
//    heading — the box title prefix, e.g. 'RS7 AKBC'
//    delayMs — the pause getNzb makes before every fetch after the first
//  Returns: the JavaScript text, placed inside the bookmark's async IIFE
//----------------------------------------------------------------------------------
function bookmarkletPrelude(base: string, heading: string, delayMs: number): string {
  const prelude = `  const BASE = ${JSON.stringify(base)};
  const NZB = ${JSON.stringify(NZB_ORIGIN)};
  const DELAY = ${delayMs};
  const HEADING = ${JSON.stringify(heading)} + ' → ' + BASE;
  const GREY = '#6b7280', BLUE = '#2563eb', RED = '#dc2626', GREEN = '#15803d', BLACK = '#111';

  const old = document.getElementById('rs7-nzb-box');
  if (old) old.remove();
  const box = document.createElement('div');
  box.id = 'rs7-nzb-box';
  box.style.cssText = 'position:fixed;top:8px;right:8px;z-index:2147483647;background:#fff;border:2px solid ' + BLUE + ';border-radius:6px;padding:10px 12px;font:13px/1.6 sans-serif;color:' + BLACK + ';min-width:480px;max-width:90vw;max-height:90vh;overflow:auto;box-shadow:0 2px 10px rgba(0,0,0,.35)';
  const head = document.createElement('div');
  head.style.cssText = 'display:flex;justify-content:space-between;gap:12px;font-weight:bold;margin-bottom:6px';
  const title = document.createElement('span');
  title.textContent = HEADING;
  const close = document.createElement('button');
  close.textContent = '×';
  close.title = 'Close';
  close.style.cssText = 'border:none;background:none;font-size:18px;line-height:1;cursor:pointer;color:' + GREY;
  close.onclick = function () { box.remove(); };
  head.appendChild(title);
  head.appendChild(close);
  const list = document.createElement('div');
  const footer = document.createElement('div');
  footer.style.cssText = 'margin-top:6px;font-weight:bold';
  box.appendChild(head);
  box.appendChild(list);
  box.appendChild(footer);
  document.body.appendChild(box);

  function addLine(parent, text, colour, indent) {
    const el = document.createElement('div');
    el.textContent = text;
    el.style.color = colour;
    if (indent) el.style.paddingLeft = '24px';
    parent.appendChild(el);
    return el;
  }
  function setLine(el, text, colour) {
    el.textContent = text;
    el.style.color = colour;
  }
  function nextDay(iso) {
    const d = new Date(iso + 'T00:00:00Z');
    d.setUTCDate(d.getUTCDate() + 1);
    const result = d.toISOString().slice(0, 10);
    return result;
  }
  function pause(ms) {
    const result = new Promise(resolve => setTimeout(resolve, ms));
    return result;
  }
  let fetches = 0;
  async function getNzb(url) {
    if (fetches > 0) await pause(DELAY);
    fetches++;
    const res = await fetch(url);
    if (!res.ok) throw new Error('nzbridge HTTP ' + res.status);
    const html = await res.text();
    return html;
  }
  async function postPage(path, html) {
    const res = await fetch(BASE + path, { method: 'POST', body: html });
    const json = await res.json();
    const result = { ok: res.ok, j: json };
    return result;
  }
  function failAt(items, at, e) {
    if (items[at]) setLine(items[at].line, items[at].label + '   failed', RED);
    for (let k = at + 1; k < items.length; k++) setLine(items[k].line, items[k].label + '   not run', GREY);
    setLine(footer, 'Stopped: ' + e.message + (e.message === 'Failed to fetch' ? ' — is the app running at ' + BASE + '?' : ''), RED);
  }

  if (location.origin !== NZB) { setLine(footer, 'Open a page on ' + NZB + ' first, then click the bookmark', RED); return; }
`
  return prelude
}
