"""生成「学习范围」选课界面的测试页。

用途：改完选课组件后，先用这个页面确认效果，确认了再发到线上。

做法：直接读 data/*.json，把真实数据内联进 HTML —— 页面上看到的就是
App 里会显示的单元、课、课文题目和词数，不会出现"预览和实际不一致"。
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "draft" / "draft-lesson-picker.html"

BOOKS = [
    ("g5a", "五年级上 英语单词表"),
    ("g4b-houhai", "四下 厚海单词表"),
]

CSS = """
:root {
  --brand: #7132f5;
  --brand-50: #f2ecff;
  --brand-400: #9b6bff;
  --ink: #17161a;
  --ink-2: #5c5a63;
  --ink-3: #9b99a3;
  --line: #e8e7ec;
  --bg: #f4f4f6;
}
* { box-sizing: border-box; }
body {
  margin: 0; background: var(--bg); color: var(--ink);
  font-family: -apple-system, 'PingFang SC', 'Microsoft YaHei', system-ui, sans-serif;
  -webkit-font-smoothing: antialiased;
}
.wrap { max-width: 480px; margin: 0 auto; padding: 24px 16px 48px; }
.hd { margin-bottom: 18px; }
.hd h1 { font-size: 19px; font-weight: 600; margin: 0 0 6px; }
.hd p { margin: 0; font-size: 12px; color: var(--ink-3); line-height: 1.7; }
.badge {
  display: inline-block; margin-top: 8px; padding: 3px 8px; border-radius: 6px;
  background: #fff3d6; color: #8a5312; font-size: 11px;
}
.card {
  background: #fff; border-radius: 12px; padding: 16px;
  box-shadow: 0 1px 2px rgba(0,0,0,.04); border: 1px solid rgba(0,0,0,.05);
  margin-bottom: 14px;
}
.card h2 { font-size: 13px; font-weight: 500; margin: 0; }
.row { display: flex; align-items: center; justify-content: space-between; }
.lnk { font-size: 11px; color: var(--brand); background: none; border: 0; cursor: pointer; padding: 0; }
.lnk.off { color: var(--ink-3); }
.hint { font-size: 11px; color: var(--ink-3); margin-top: 5px; line-height: 1.6; }
.tabs { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 12px; }
.tab {
  font-size: 12px; padding: 5px 10px; border-radius: 8px; border: 0; cursor: pointer;
  background: #eeeef1; color: var(--ink-2);
}
.tab.on { background: var(--brand); color: #fff; }
.tree { margin-top: 12px; max-height: 460px; overflow-y: auto; }
.unit { margin-bottom: 10px; }
.urow { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.ubtn {
  display: flex; align-items: center; gap: 8px; min-width: 0;
  background: none; border: 0; padding: 0; cursor: pointer; text-align: left;
  font-size: 12px; font-weight: 500; color: #3f3d47;
}
.ubtn .t { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.ubtn .t em { font-style: normal; font-weight: 400; color: var(--ink-3); }
.cnt { font-size: 11px; color: var(--ink-3); flex: none; }
.box {
  flex: none; width: 16px; height: 16px; border-radius: 4px; border: 1px solid #d3d2d9;
  display: inline-flex; align-items: center; justify-content: center;
  font-size: 10px; color: #fff; background: #fff; cursor: pointer;
}
.box.on { background: var(--brand); border-color: var(--brand); }
.box.half { background: var(--brand); border-color: var(--brand); }
.lessons { margin-top: 6px; padding-left: 24px; display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.lbtn {
  display: flex; align-items: flex-start; gap: 6px; padding: 6px 8px; border-radius: 8px;
  background: #f5f5f7; border: 0; cursor: pointer; text-align: left; width: 100%;
}
.lbtn.on { background: var(--brand-50); }
.lbtn .box { margin-top: 2px; width: 14px; height: 14px; font-size: 9px; }
.ltxt { min-width: 0; flex: 1; }
.ltxt b { display: block; font-size: 12px; font-weight: 400; color: #3f3d47; }
.lbtn:not(.on) .ltxt b { color: var(--ink-3); }
.ltxt i { display: block; font-size: 10px; line-height: 1.35; font-style: normal; color: var(--ink-3); }
.ln { flex: none; font-size: 10px; color: var(--ink-3); margin-top: 2px; }
.warn { margin-top: 8px; font-size: 11px; color: #a32d2d; }
.foot { font-size: 11px; color: var(--ink-3); line-height: 1.8; }
.foot b { color: var(--ink-2); font-weight: 500; }
"""

JS = """
const DATA = __DATA__;
let cur = DATA.books[0].id;
const state = {};   // bookId -> Set of "unit:lesson"
DATA.books.forEach(b => {
  const s = new Set();
  b.units.forEach(u => u.lessons.forEach(l => s.add(u.order + ':' + l.order)));
  state[b.id] = s;
});
const keyOf = (u, l) => u + ':' + l;

function render() {
  const book = DATA.books.find(b => b.id === cur);
  const sel = state[cur];
  const total = book.units.reduce((n, u) => n + u.lessons.length, 0);

  const tabs = DATA.books.map(b =>
    `<button class="tab ${b.id === cur ? 'on' : ''}" data-book="${b.id}">${b.name}</button>`
  ).join('');

  const units = book.units.map(u => {
    const keys = u.lessons.map(l => keyOf(u.order, l.order));
    const on = keys.filter(k => sel.has(k)).length;
    const st = on === keys.length ? 'on' : on > 0 ? 'half' : '';
    const lessons = u.lessons.map(l => {
      const k = keyOf(u.order, l.order);
      const isOn = sel.has(k);
      return `<button class="lbtn ${isOn ? 'on' : ''}" data-k="${k}">
        <span class="box ${isOn ? 'on' : ''}">${isOn ? '✓' : ''}</span>
        <span class="ltxt"><b>${l.label}</b><i>${l.title}</i></span>
        <span class="ln">${l.count}</span>
      </button>`;
    }).join('');
    return `<div class="unit">
      <div class="urow">
        <button class="ubtn" data-unit="${u.order}">
          <span class="box ${st}" data-unit="${u.order}">${st === 'on' ? '✓' : st === 'half' ? '▪' : ''}</span>
          <span class="t">${u.label}${u.title ? ' <em>· ' + u.title + '</em>' : ''}</span>
        </button>
        <span class="cnt">${on}/${keys.length} 课</span>
      </div>
      <div class="lessons">${lessons}</div>
    </div>`;
  }).join('');

  document.getElementById('body').innerHTML = `
    <div class="card">
      <div class="row">
        <h2>学习范围</h2>
        <div style="display:flex;gap:10px">
          <button class="lnk" id="all">全选</button>
          <button class="lnk off" id="none">全不选</button>
        </div>
      </div>
      <div class="hint">没勾的课不出题，新词和复习都不出 · 现在是整本都能出</div>
      <div class="tabs">${tabs}</div>
      <div class="tree">${units}</div>
      ${sel.size === 0 ? '<div class="warn">这一本一课都没勾，打卡不会出任何词</div>' : ''}
      <div class="hint">已选 ${sel.size}/${total} 课</div>
    </div>`;

  document.getElementById('all').onclick = () => {
    const s = new Set();
    book.units.forEach(u => u.lessons.forEach(l => s.add(keyOf(u.order, l.order))));
    state[cur] = s; render();
  };
  document.getElementById('none').onclick = () => { state[cur] = new Set(); render(); };
  document.querySelectorAll('.tab').forEach(b => b.onclick = () => { cur = b.dataset.book; render(); });
  document.querySelectorAll('.lbtn').forEach(b => b.onclick = () => {
    const k = b.dataset.k;
    if (sel.has(k)) sel.delete(k); else sel.add(k);
    render();
  });
  document.querySelectorAll('[data-unit]').forEach(b => b.onclick = e => {
    e.stopPropagation();
    const uo = Number(b.dataset.unit);
    const u = book.units.find(x => x.order === uo);
    const keys = u.lessons.map(l => keyOf(u.order, l.order));
    const allOn = keys.every(k => sel.has(k));
    if (allOn) keys.forEach(k => sel.delete(k));
    else keys.forEach(k => sel.add(k));
    render();
  });
}
render();
"""


def build() -> dict:
    books = []
    for book_id, name in BOOKS:
        path = ROOT / "data" / f"{book_id}.json"
        data = json.loads(path.read_text(encoding="utf-8"))
        words = data["words"] if isinstance(data, dict) else data
        units: dict = {}
        for w in words:
            u = units.setdefault(
                w["unitOrder"],
                {"order": w["unitOrder"], "label": w["unit"], "title": w.get("unitTitle", ""), "lessons": {}},
            )
            l = u["lessons"].setdefault(
                w["lessonOrder"],
                {
                    "order": w["lessonOrder"],
                    "label": w["lesson"],
                    "title": w.get("lessonTitle", ""),
                    "count": 0,
                },
            )
            l["count"] += 1
        books.append(
            {
                "id": book_id,
                "name": name,
                "units": [
                    {**u, "lessons": [u["lessons"][k] for k in sorted(u["lessons"])]}
                    for u in sorted(units.values(), key=lambda x: x["order"])
                ],
            }
        )
    return {"books": books}


def main() -> None:
    payload = json.dumps(build(), ensure_ascii=False)
    html = f"""<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>学习范围选课 · 预览（测试页）</title>
<style>{CSS}</style>
</head>
<body>
<div class="wrap">
  <div class="hd">
    <h1>学习范围 · 选课界面预览</h1>
    <p>数据直接读自 <code>data/g5a.json</code> 和 <code>data/g4b-houhai.json</code>，
       看到的单元、课文题目、词数就是 App 里会显示的。<br>
       可以点单元名整组开关、点课单独开关。</p>
    <div class="badge">测试页 · 未发布到线上</div>
  </div>
  <div id="body"></div>
  <div class="foot">
    <b>这轮改了什么</b><br>
    · 四下厚海原来每课的「课文题目」是空的，只显示 Lesson 1/2/3，家长看不出每课讲什么 ——
      已按词表内容补了 18 个主题名（如「Waste and Recycling 垃圾与回收」）<br>
    · 厚海的单元主题原来带着重复的「Unit 7 」前缀，去掉了<br>
    · 选课列表现在两行显示：课名 + 课文题目<br>
    · 单元行也补上了单元主题（如「Unit One · My Favourite Things」）
  </div>
</div>
<script>{JS.replace('__DATA__', payload)}</script>
</body>
</html>
"""
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(html, encoding="utf-8")
    print(f"已生成 {OUT.relative_to(ROOT)}")
    for b in build()["books"]:
        n = sum(len(u["lessons"]) for u in b["units"])
        print(f"  {b['name']}: {len(b['units'])} 个单元 / {n} 课")


if __name__ == "__main__":
    main()
