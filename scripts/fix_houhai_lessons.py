"""给四下厚海补上每课的主题名。

背景：厚海词书原来 lessonTitle 是空的，家长端「学习范围」只能看到
"Lesson 1 / Lesson 2 / Lesson 3"，完全不知道每课讲什么 —— 跟没分层一样。

这里的标题是**按词表内容归纳出的主题名**（不是教材原文的课文题目，
厚海那份词表里本来就没有课文标题）， bilingual：西/英 + 中文。

顺带把 unitTitle 前面重复的 "Unit N" 去掉 —— 界面上单元名已经显示了
"Unit 7"，再带一遍前缀就成了 "Unit 7  Unit 7  自然与自然现象"。
"""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

# (unit, lessonOrder) -> 主题名
TITLES = {
    ("Unit 7", 1): "火山与野生动物 Volcanoes and Wildlife",
    ("Unit 7", 2): "生物与气候 Living Creatures and Climate",
    ("Unit 7", 3): "濒危物种与保护 Endangered Species",
    ("Unit 8", 1): "垃圾与回收 Waste and Recycling",
    ("Unit 8", 2): "污染与绿色生活 Pollution and Green Living",
    ("Unit 8", 3): "全球变暖 Global Warming",
    ("Unit 9", 1): "指路与寻宝 Directions and Treasure Hunts",
    ("Unit 9", 2): "城市场所与购物 City Places and Shopping",
    ("Unit 9", 3): "本地生活 Local Life",
    ("Unit 10", 1): "社交媒体与网络 Social Media and the Internet",
    ("Unit 10", 2): "电视节目 TV Programmes",
    ("Unit 10", 3): "频道与评论 Channels and Reviews",
    ("Unit 11", 1): "出行与交通 Getting Around",
    ("Unit 11", 2): "车站与公共场所 Stations and Public Places",
    ("Unit 11", 3): "景点与缆车 Attractions and Transport",
    ("Unit 12", 1): "职业与服务 Jobs and Service",
    ("Unit 12", 2): "职场与太空探索 Work and Space Exploration",
    ("Unit 12", 3): "品质与勇气 Qualities and Courage",
}

UNIT_PREFIX = re.compile(r"^Unit\s*\d+\s+")


def main() -> None:
    src = ROOT / "data" / "g4b-houhai.json"
    data = json.loads(src.read_text(encoding="utf-8"))
    words = data["words"]

    missing = []
    for w in words:
        key = (w["unit"], w["lessonOrder"])
        title = TITLES.get(key)
        if not title:
            missing.append(key)
            continue
        w["lessonTitle"] = title
        # 单元主题去掉重复的 "Unit N" 前缀
        w["unitTitle"] = UNIT_PREFIX.sub("", w.get("unitTitle", "")).strip()

    if missing:
        raise SystemExit(f"有课没配标题：{sorted(set(missing))}")

    out = json.dumps(data, ensure_ascii=False, indent=2) + "\n"
    src.write_text(out, encoding="utf-8")
    (ROOT / "public" / "data" / "g4b-houhai.json").write_text(out, encoding="utf-8")

    # all.json 是 gen_audio.py 读的那份汇总，也得同步
    allp = ROOT / "data" / "all.json"
    allw = json.loads(allp.read_text(encoding="utf-8"))
    by_id = {w["id"]: w for w in allw}
    for w in words:
        by_id[w["id"]] = w
    allp.write_text(
        json.dumps(list(by_id.values()), ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )

    print(f"已补 {len(TITLES)} 个课标题，{len(words)} 条词条")
    for w in words[:3]:
        print(f"  {w['unit']} / {w['lesson']} / {w['lessonTitle']}")


if __name__ == "__main__":
    main()
