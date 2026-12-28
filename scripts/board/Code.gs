/**
 * The shared board of "Kohanim Zerizim", in a Google Sheet. How to set it up: docs/board.md.
 * It is not part of the site: it is pasted into the sheet (Extensions > Apps Script) and deployed there as a web app.
 *
 * @OnlyCurrentDoc
 */

var SHEET = 'תוצאות';
var HEAD = ['תאריך', 'שם', 'ניקוד', 'דיוק', 'זריזות', 'הורדה', 'שניות', 'להסתיר', 'שחקן', 'משחק', 'מסלול', 'פירוט'];
var COL = { date: 0, name: 1, total: 2, accuracy: 3, speed: 4, penalty: 5, seconds: 6, hide: 7, player: 8, run: 9, course: 10, details: 11 };
var TOP = 20;
var NAME_MAX = 20;
var MOST_ROWS = 20000;
/** Results taken in one minute, from everyone together: more than that is not people playing. */
var A_MINUTE = 60;

// (the same as src/contest/score.ts: the points are summed here again, not believed)
var SPEED_MAX = 25;
var RUN_COST = 10;

/** The best results: ?course=... */
function doGet(e) {
  var course = String((e && e.parameter && e.parameter.course) || '').slice(0, 600);
  var cache = CacheService.getScriptCache();
  var key = 'top:' + digest(course);
  var kept = cache.get(key);
  if (kept) return json(JSON.parse(kept));
  var answer = { ok: true, top: strip(ranked(course)) };
  cache.put(key, JSON.stringify(answer), 30);
  return json(answer);
}

/** A result: { name, player, run, course, results }. Answers with the best results and the player's own place. */
function doPost(e) {
  var r;
  try {
    var text = e.postData.contents;
    if (text.length > 20000) throw new Error('long');
    r = checked(JSON.parse(text));
  } catch (err) {
    return json({ ok: false, error: 'bad' });
  }
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return json({ ok: false, error: 'busy' });
  try {
    var sh = sheet();
    var rows = read(sh);
    // (sent twice because the first answer was lost: it is written once)
    var known = rows.some(function (x) { return x[COL.run] === r.run; });
    if (!known) {
      var cache = CacheService.getScriptCache();
      var minute = 'n:' + Math.floor(Date.now() / 60000);
      var n = Number(cache.get(minute) || 0);
      if (n >= A_MINUTE || rows.length >= MOST_ROWS) return json({ ok: false, error: 'busy' });
      cache.put(minute, String(n + 1), 120);
      // (the apostrophe keeps a name as text: never a formula, a number or a date)
      sh.appendRow([new Date(), "'" + r.name, r.total, r.accuracy, r.speed, r.penalty, r.seconds, '', "'" + r.player, "'" + r.run, "'" + r.course, "'" + r.details]);
      SpreadsheetApp.flush();
      cache.remove('top:' + digest(r.course));
      rows = read(sh);
    }
    var all = ranked(r.course, rows);
    var place = all.map(function (x) { return x.player; }).indexOf(r.player);
    return json({ ok: true, top: strip(all, r.player), place: place + 1, of: all.length, best: place < 0 ? r.total : all[place].total });
  } finally {
    lock.releaseLock();
  }
}

/** What was sent, only if it can be a true result; the points are summed here. */
function checked(d) {
  var name = String(d.name).replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
  need(name);
  need(/^[\w-]{8,40}$/.test(d.player) && /^[\w-]{8,40}$/.test(d.run));
  var steps = d.results;
  need(Array.isArray(steps) && steps.length > 0 && steps.length <= 30);
  need(d.course === steps.map(function (s) { return s.id; }).join());
  var out = { name: name, player: d.player, run: d.run, course: d.course, accuracy: 0, speed: 0, penalty: 0, total: 0, seconds: 0 };
  var details = [];
  steps.forEach(function (s) {
    need(/^z-[a-z0-9]{1,20}$/.test(s.id) && number(s.seconds, 1, 7200) && number(s.par, 10, 600) && whole(s.runs, 1000));
    need(Array.isArray(s.checks) && s.checks.length > 0 && s.checks.length <= 12);
    var all = 0, accuracy = 0, clean = true;
    s.checks.forEach(function (c) {
      need(whole(c.points, 100) && whole(c.misses, 1000));
      all += c.points;
      accuracy += c.misses === 0 ? c.points : c.misses === 1 ? Math.round(c.points / 2) : 0;
      if (c.misses) clean = false;
    });
    need(all === 100);
    var speed = clean ? Math.round(SPEED_MAX * Math.max(0, Math.min(1, 2 - s.seconds / s.par))) : 0;
    var total = Math.max(0, accuracy + speed - s.runs * RUN_COST);
    out.accuracy += accuracy;
    out.speed += speed;
    out.penalty += accuracy + speed - total;
    out.total += total;
    out.seconds += s.seconds;
    details.push(s.id + ' ' + total);
  });
  out.seconds = Math.round(out.seconds);
  out.details = details.join(', ');
  return out;
}

function need(ok) { if (!ok) throw new Error('bad'); }
function number(x, from, to) { return typeof x === 'number' && isFinite(x) && x >= from && x <= to; }
function whole(x, to) { return number(x, 0, to) && Math.floor(x) === x; }

/** The best of each player in this course, the highest first; equal points: the quicker first. */
function ranked(course, rows) {
  var best = {};
  (rows || read(sheet())).forEach(function (x) {
    if (x[COL.course] !== course || String(x[COL.hide]).trim() || !x[COL.name]) return;
    var r = { name: String(x[COL.name]), total: Number(x[COL.total]) || 0, seconds: Number(x[COL.seconds]) || 0, player: String(x[COL.player]) };
    var b = best['p:' + r.player];
    if (!b || before(r, b) < 0) best['p:' + r.player] = r;
  });
  return Object.keys(best).map(function (k) { return best[k]; }).sort(before);
}
function before(a, b) { return b.total - a.total || a.seconds - b.seconds; }

/** What everyone may see: no player's id. */
function strip(all, me) {
  return all.slice(0, TOP).map(function (r) {
    var x = { name: r.name, total: r.total, seconds: r.seconds };
    if (me && r.player === me) x.me = true;
    return x;
  });
}

function sheet() {
  var book = SpreadsheetApp.getActiveSpreadsheet();
  var sh = book.getSheetByName(SHEET);
  if (!sh) {
    sh = book.insertSheet(SHEET);
    sh.appendRow(HEAD);
    sh.setFrozenRows(1);
    sh.setRightToLeft(true);
  }
  return sh;
}
function read(sh) {
  var n = sh.getLastRow() - 1;
  return n > 0 ? sh.getRange(2, 1, n, HEAD.length).getValues() : [];
}
function digest(s) {
  return Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, s, Utilities.Charset.UTF_8));
}
function json(x) {
  return ContentService.createTextOutput(JSON.stringify(x)).setMimeType(ContentService.MimeType.JSON);
}
