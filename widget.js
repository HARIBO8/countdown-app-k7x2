// 面接までカウントダウン — iPhone ウィジェット（Scriptable 用）
// 初回だけ、アプリでコピーした「つなぐリンク」を持った状態で、このスクリプトをScriptable内で実行してください。
const P = 'countdown-app-a5fb3';
const API = 'AIzaSyA6gP9JRsAf9rJoVE32P6lxfRPf2f4WwmE';
const KC = 'countdown-sync-key';

// ---- 合言葉の保存（初回のみ。クリップボードのリンクから取り出す） ----
if (!config.runsInWidget) {
  const m = /#k=([A-Za-z0-9_-]{24,})/.exec(Pasteboard.paste() || '');
  if (m) {
    Keychain.set(KC, m[1]);
    const a = new Alert();
    a.title = 'つながりました';
    a.message = 'ホーム画面に Scriptable のウィジェットを追加して、このスクリプトを選んでください。';
    a.addAction('OK');
    await a.present();
  }
}
const key = Keychain.contains(KC) ? Keychain.get(KC) : null;

// ---- データ取得 ----
async function load() {
  const url = `https://firestore.googleapis.com/v1/projects/${P}/databases/(default)/documents/state/${key}?key=${API}`;
  const d = await new Request(url).loadJSON();
  return JSON.parse(d.fields.json.stringValue);
}

// ---- 計算（アプリと同じ） ----
function calc(S, now) {
  const end = new Date(S.deadline);
  if (isNaN(end) || end <= now) return { over: true, totalSec: 0, freeSec: 0, end };
  const totalSec = (end - now) / 1000;
  let fixedMin = 0, cur = new Date(now);
  while (cur < end) {
    const next = new Date(cur.getFullYear(), cur.getMonth(), cur.getDate() + 1);
    const segEnd = next < end ? next : end;
    const frac = (segEnd - cur) / 864e5, dow = cur.getDay();
    for (const f of S.fixed) if (f.days.includes(dow)) fixedMin += f.min * frac;
    cur = segEnd;
  }
  const dk = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const today = dk(now), endDay = dk(end);
  for (const sp of (S.spots || [])) {
    const d = sp.date || sp.start.slice(0, 10);
    const m = sp.min != null ? sp.min : (new Date(sp.end) - new Date(sp.start)) / 60000;
    if (d >= today && d <= endDay) fixedMin += m;
  }
  return { over: false, totalSec, freeSec: totalSec - fixedMin * 60, end };
}
const hm = s => { s = Math.abs(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return h ? `${h}時間${m}分` : `${m}分`; };

// ---- 表示 ----
const INK = new Color('#2b2d42'), BG = new Color('#fff6e5');
const w = new ListWidget();
w.backgroundColor = BG;
w.setPadding(14, 14, 14, 14);
w.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);

function label(stack, text, color, size, bold) {
  const t = stack.addText(text);
  t.textColor = color; t.font = bold ? Font.heavySystemFont(size) : Font.mediumSystemFont(size);
  t.minimumScaleFactor = 0.6; t.lineLimit = 1;
  return t;
}

if (!key) {
  label(w, 'つながっていません', INK, 14, true);
  label(w, 'アプリで「つなぐリンク」をコピーして、Scriptableでこのスクリプトを実行してください', INK, 10, false);
} else {
  try {
    const S = await load();
    const now = new Date();
    const c = calc(S, now);
    let work = 0;
    for (const t of S.tasks) {
      if (t.done) continue;
      let sp = t.logs.reduce((a, l) => a + l.sec, 0);
      if (S.timer && S.timer.taskId === t.id) sp += Math.max(0, (Date.now() - S.timer.start) / 1000);
      work += Math.max(t.est * 3600 - sp, 0);
    }
    const margin = c.freeSec - work;
    let status, col;
    if (c.over) { status = '面接の時刻を過ぎました'; col = new Color('#ff4d5e'); }
    else if (margin < 0) { status = `${hm(margin)}足りない！`; col = new Color('#ff4d5e'); }
    else if (margin < work * 0.2 || margin < 5 * 3600) { status = 'ギリギリ！'; col = new Color('#d98a00'); }
    else { status = '余裕あり'; col = new Color('#0e8a50'); }

    label(w, '面接まで', new Color('#7a7f98'), 11, true);
    if (!c.over) {
      const dt = w.addDate(c.end);
      dt.applyTimerStyle(); dt.textColor = INK; dt.font = Font.heavySystemFont(22); dt.minimumScaleFactor = 0.6;
    }
    w.addSpacer(6);
    const row = w.addStack(); row.layoutHorizontally();
    const a = row.addStack(); a.layoutVertically();
    label(a, '自由時間', new Color('#7a7f98'), 10, true);
    label(a, hm(c.freeSec), new Color('#1fa5d6'), 17, true);
    row.addSpacer(12);
    const b = row.addStack(); b.layoutVertically();
    label(b, '残り工数', new Color('#7a7f98'), 10, true);
    label(b, hm(work), new Color('#ff6b9d'), 17, true);
    w.addSpacer(6);
    label(w, status, col, 13, true);
  } catch (e) {
    label(w, '読み込めませんでした', INK, 13, true);
    label(w, String(e).slice(0, 60), INK, 9, false);
  }
}

if (config.runsInWidget) Script.setWidget(w);
else await w.presentSmall();
Script.complete();
