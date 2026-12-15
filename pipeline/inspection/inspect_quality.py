"""T1.3 只读质量检查。默认打印 Markdown；--write-report 写入固定报告路径。

沿用 inspect_structure.py 的项目相对路径和 pandas 汇总方式。
用 OOXML 读取值，避免 pandas 默认 NA 转换丢失空字符串/占位符的区别。
不修改输入、不输出清洗数据；无网络访问。Python >=3.10，pandas >=2.0。
"""
from __future__ import annotations

import argparse
from collections import Counter
from datetime import date
import hashlib
import math
from pathlib import Path
import platform
import posixpath
import re
import sys
import xml.etree.ElementTree as ET
import zipfile

import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "data/raw/channel2_original/博物馆数据精选.xlsx"
REPORT = ROOT / "docs/data_quality_report.md"
NS = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
PLACEHOLDERS = {"——", "—", "--", "-", "–", "…", "...", "n/a", "na", "nan", "null", "none", "unknown", "未知", "不详", "无", "暂无"}


def digest(path):
    with path.open("rb") as handle:
        return hashlib.file_digest(handle, "sha256").hexdigest() if hasattr(hashlib, "file_digest") else hashlib.sha256(handle.read()).hexdigest()


def cell_kind(value):
    if value is None:
        return "空单元格"
    if isinstance(value, str):
        if value == "":
            return "空字符串"
        if not value.strip():
            return "纯空白"
        if value.strip().casefold() in PLACEHOLDERS:
            return "疑似占位符"
    return "有值"


def number(value):
    if cell_kind(value) != "有值" or isinstance(value, bool):
        return None
    try:
        result = float(value)
        return result if math.isfinite(result) else None
    except (ValueError, TypeError):
        return None


def read_source(path):
    """读取首张表的全部有值行，跳过只有样式的行；保留真实 Excel 行号。

    空单元格=缺少值节点；显式字符串节点的空内容=空字符串。
    不猜测 Excel 格式或解析历史纪年；公式单元格不静默使用缓存。
    """
    with zipfile.ZipFile(path) as archive:
        workbook = ET.fromstring(archive.read("xl/workbook.xml"))
        sheets = workbook.find(NS + "sheets")
        names = [s.get("name") for s in sheets]
        sheet = sheets[0]
        rel_id = sheet.get("{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id")
        rels = ET.fromstring(archive.read("xl/_rels/workbook.xml.rels"))
        target = next(r.get("Target") for r in rels if r.get("Id") == rel_id)
        member = target.lstrip("/") if target.startswith("/") else posixpath.normpath(posixpath.join("xl", target))
        strings = []
        if "xl/sharedStrings.xml" in archive.namelist():
            for item in ET.fromstring(archive.read("xl/sharedStrings.xml")):
                strings.append("".join(t.text or "" for t in item.iter(NS + "t")))
        records, row_numbers, headers = [], [], None
        blank_rows = 0
        with archive.open(member) as stream:
            for _, element in ET.iterparse(stream, events=("end",)):
                if element.tag != NS + "row":
                    continue
                values = {}
                for cell in element:
                    if cell.find(NS + "f") is not None:
                        raise ValueError(f"存在公式单元格 {cell.get('r')}，需另行核验，停止生成报告")
                    ref = re.match(r"([A-Z]+)", cell.get("r"))[1]
                    column = 0
                    for char in ref:
                        column = column * 26 + ord(char) - 64
                    raw = cell.find(NS + "v")
                    kind = cell.get("t")
                    if kind == "inlineStr":
                        value = "".join(t.text or "" for t in cell.iter(NS + "t"))
                    elif raw is None:
                        value = None
                    elif kind == "s":
                        value = strings[int(raw.text)]
                    elif kind in {"str", "e", "d"}:
                        value = raw.text or ""
                    elif kind == "b":
                        value = raw.text == "1"
                    elif raw.text is None:
                        value = None
                    else:
                        parsed = float(raw.text)
                        value = int(parsed) if parsed.is_integer() else parsed
                    values[column - 1] = value
                if not any(v is not None for v in values.values()):
                    blank_rows += 1
                elif headers is None:
                    headers = [values.get(i) for i in range(max(values) + 1)]
                    if None in headers or len(set(headers)) != len(headers):
                        raise ValueError("表头为空或重复，停止生成报告")
                else:
                    if any(v is not None and i >= len(headers) for i, v in values.items()):
                        raise ValueError("表头之外存在值，停止生成报告")
                    records.append([values.get(i) for i in range(len(headers))])
                    row_numbers.append(int(element.get("r")))
                element.clear()
    return pd.DataFrame(records, columns=headers, index=row_numbers, dtype=object), names, blank_rows


def display(value):
    text = repr(value) if isinstance(value, str) else str(value)
    return text.replace("|", "\\|").replace("\n", " ")


def table(headers, rows):
    return "\n".join(["| " + " | ".join(headers) + " |", "| " + " | ".join(["---"] * len(headers)) + " |"] + ["| " + " | ".join(display(v) for v in row) + " |" for row in rows])


def build_report(df, sheets, blank_rows, sha, report_date):
    n = len(df)
    if not n:
        raise ValueError("无数据记录")
    required = {"Main_ID", "ID", "博物馆", "起始年", "终止年", "AAT_keyword_EN", "AAT_keyword_ZN"}
    if not required.issubset(df.columns):
        raise ValueError(f"缺少必要字段：{required - set(df.columns)}")
    kinds = df.apply(lambda col: col.map(cell_kind))
    missing = kinds.ne("有值")
    sections = ["# 数据质量报告（T1.3）", f"维护人：A\n\n版本：v1.0.1\n\n修订日期：{report_date}",
        "## 数据来源与复现方法",
        "来源：`data/raw/channel2_original/博物馆数据精选.xlsx`。官方数据包地址见 `docs/README_FOR_TEAM.md`；字段解释依据 `docs/channel2_dataDes.docx`。未联网核对博物馆原站。",
        f"输入 SHA-256：`{sha}`。Python {platform.python_version()}，pandas {pd.__version__}。",
        "运行：`python -X utf8 analysis/scripts/inspect_quality.py --write-report --report-date " + report_date + "`。不加 `--write-report` 仅打印；报告为脚本完整生成，请通过修改脚本更新。依赖：`python -m pip install -r analysis/requirements.txt`。",
        "使用标准库只读解析 OOXML 单元格，用 pandas 汇总。保留原始字符串、数值类型及 Excel 行号，未做清洗、筛选、去重或重命名。数值转换、strip 和 AAT 拆分仅为检查用临时计算。不是按固定行数读取。",
        f"工作表：{sheets}；检查首张表。实际有值记录 {n} 条、字段 {len(df.columns)} 个；忽略仅含样式/无值的 XML 行 {blank_rows} 行。显式空字符串记录仍保留。",
        "## 统计口径与字段缺失",
        "每列分母均为全部实际记录。空单元格指无值节点或不存在的单元格；空字符串指显式字符串内容长度为 0；纯空白指字符串非空但 strip 后为空。三者之和为严格空缺。疑似占位符单列，只在诊断用的扩展缺失率中加入，不能据此自动删除记录。",
        "疑似占位符完整匹配（忽略首尾空白和大小写）集合：`" + ", ".join(sorted(PLACEHOLDERS)) + "`。未将 0、负数、任意句中出现的占位词或空列表直接视为缺失。文本‘无’等也可能有实际含义，须由 B 判断。没有用 pandas 默认 NA 词表替换原值。",
    ]
    rows = []
    for c in df:
        counts = kinds[c].value_counts()
        a, b, w, p = [int(counts.get(k, 0)) for k in ["空单元格", "空字符串", "纯空白", "疑似占位符"]]
        rows.append([c, a, b, w, p, a+b+w, f"{(a+b+w)/n:.2%}", a+b+w+p, f"{(a+b+w+p)/n:.2%}"])
    sections.append(table(["字段（原名）", "空单元格", "空字符串", "纯空白", "占位符", "严格空缺", "严格缺失率", "扩展空缺", "扩展缺失率"], rows))

    def examples(mask, cols, limit=5):
        selected = df.loc[mask, list(dict.fromkeys(["Main_ID"] + cols))].head(limit)
        def excerpt(column, value):
            text = str(value)
            length = 120 if column.startswith("AAT_keyword_") else 350
            return text[:length] + "…[展示截断]" if len(text) > length else text
        return table(["Excel行号"] + selected.columns.tolist(), [[i] + [excerpt(c, v) for c, v in r.items()] for i, r in selected.iterrows()]) if len(selected) else "无命中。"

    sections += ["### 实际占位符及空白证据", "以下只列实际命中的原值及频数，字符串以 repr 展示；普通长证据截取前350字符，AAT长证据截取前120字符并标注省略，按Excel行号与Main_ID可查完整原值。仅展示截断，原始文件没有修改。"]
    for c in df:
        mask = kinds[c].isin(["疑似占位符", "空字符串", "纯空白"])
        if mask.any():
            sections += [f"- {c}：{Counter(df.loc[mask, c]).most_common()}", examples(mask, [c], 1)]
    museums = df["博物馆"].value_counts(dropna=False)
    sections += ["## 研究范围与来源分布", table(["原始名称", "记录数"], museums.items()),
        f"官方数据说明列出7家博物馆，但实际XLSX包含 {len(museums)} 个不同来源名称；总和 {int(museums.sum())}；扩展口径非空 {int((~missing['博物馆']).sum())}。来源名称数量不直接等同于馆藏机构数量。",
        "**团队已决定：后续研究保留全部8个来源，包括北京故宫博物院（故宫专题）235条记录。** 此项不再待确认；项目详细设计文档由组长更新，C的设计文件由相应负责人更新，本轮未修改。决策仅确定保留范围，不代表各来源字段质量或样本代表性已经验证。来源间数量差异明显，不能把样本数量当整馆收藏量或收藏偏好。",
        examples(df["博物馆"].astype(str).str.contains("北京"), ["博物馆"], 2), "## 标识符与重复记录"]
    for c in ["Main_ID", "ID"]:
        valid = df.loc[~missing[c], c]
        rows = []
        for label, values in [("原值", valid), ("转字符串并去首尾空白（诊断）", valid.map(lambda v: str(v).strip()))]:
            duplicate = values.duplicated(keep=False)
            rows.append([label, len(values), values.nunique(), int(duplicate.sum()), values[duplicate].nunique(), int(values.duplicated().sum())])
        sections += [f"### {c}", table(["口径", "非空", "唯一值", "重复涉及行", "重复值组数", "超出首条行数"], rows), examples(df[c].isin(valid[valid.duplicated(keep=False)]), [c, "博物馆"], 6)]
    sections += [f"28字段全部相同的重复涉及行：{int(df.duplicated(keep=False).sum())}（并非器物语义去重）。",
        "官方说明允许 ID 非唯一，它用于图片命名关联；ID 重复不直接判为错误，也不能据此删行。Main_ID 才是官方指定器物主键；图片关联需另行验证，本次未检查图片。", "## 年代字段",
        "**年代字段覆盖率高，不代表年代映射准确。** Main_ID=1003 的原始年代为 `450 BC-250 BC(made)`，时期却标为‘近现代’；Main_ID=4461 的原始年代为 `400-1000(made)`，起止年却均为 `-1000`。这类内部不一致可能扭曲时间轴、分期分组和历史解释，需B结合原文复核，不能仅因年份非空或可数值化就直接用于结论。下方保留Excel行号及完整年代证据；本轮未修改或重新推算原始年代。"]
    for c in ["时代", "年代", "时期", "起始年", "终止年"]:
        valid = df.loc[~missing[c], c]
        nums = valid.map(number).dropna()
        sections += [f"### {c}", f"全列 Python 值类型：{dict(Counter(type(v).__name__ for v in df[c]))}。非缺失值可直接数值化 {len(nums)} 条；数值范围 {nums.min() if len(nums) else '无'} 至 {nums.max() if len(nums) else '无'}。原文年代不能直接数值化通常正常，不把区间/朝代文字判为错误。",
            table(["常见原值", "频数"], valid.value_counts().head(5).items())]
    start, end = df["起始年"].map(number), df["终止年"].map(number)
    both = start.notna() & end.notna()
    checks = {
        "两端可数值化": both,
        "仅一端可数值化": start.notna() ^ end.notna(),
        "两端均不可数值化/缺失": start.isna() & end.isna(),
        "起始年大于终止年（区间一致性问题）": both & (start > end),
        "至少一端负数（公元前候选，不直接判错）": (start < 0) | (end < 0),
        "至少一端为0（纪年口径待确认）": (start == 0) | (end == 0),
        "至少一端超过报告年份（需核验）": (start > int(report_date[:4])) | (end > int(report_date[:4])),
        "非整数数值年份（需核验）": (start.notna() & start.mod(1).ne(0)) | (end.notna() & end.mod(1).ne(0)),
        "起始年非空但不可数值化": ~missing["起始年"] & start.isna(),
        "终止年非空但不可数值化": ~missing["终止年"] & end.isna(),
    }
    # 仅诊断形如 960-1279(made) 的无BC标记简单区间，不解析所有历史文字。
    simple_ranges = df["年代"].map(lambda v: re.fullmatch(r"\s*(\d{3,4})\s*-\s*(\d{3,4})\s*(?:\(made\))?\s*", str(v)))
    range_disagreement = pd.Series(False, index=df.index)
    for i, match in simple_ranges.items():
        if match and both.loc[i]:
            range_disagreement.loc[i] = (start.loc[i], end.loc[i]) != tuple(map(int, match.groups()))
    checks["无BC标记简单年代区间与数值端点不一致（疑似映射问题）"] = range_disagreement
    checks["时期为近现代但终止年小于1800（启发式待核验）"] = df["时期"].eq("近现代") & end.notna() & end.lt(1800)
    sections.append(table(["检查", "行数"], [(k, int(v.sum())) for k, v in checks.items()]))
    for label, mask in list(checks.items())[1:]:
        if mask.any():
            sections += [f"### 证据：{label}", examples(mask, ["年代", "时代", "时期", "起始年", "终止年"])]
    sections += ["简单区间检查只匹配三至四位非负数字的 `起年-止年`（可带 `(made)`），无BC标记；不一致是待核验候选，不代表原文一定正确。‘近现代且终止年<1800’仅为筛查阈值，不是本项目已确定的历史分期规则。",
        "### 各来源关键字段覆盖（扩展缺失口径）",
        table(["博物馆", "记录数", "分类_EN缺失", "材质_EN缺失", "技法_EN缺失", "两端可数值化"],
              [[museum, len(group), *[int(missing.loc[group.index, c].sum()) for c in ["分类_EN", "材质_EN", "技法_EN"]], int(both.loc[group.index].sum())] for museum, group in df.groupby("博物馆", sort=True, dropna=False)])]
    sections += ["数值范围只是存储值，不代表年代可信范围。负数可能正确表示公元前；必须结合原始年代逐条抽查映射。起止倒置会使时间筛选和区间图错误；文本数值混合会影响前端排序。未自动纠正符号、交换端点或推算缺失年。", "## 分类、材质、技法基础质量"]
    for stem in ["分类", "材质", "技法"]:
        for lang in ["EN", "ZN"]:
            c = stem + "_" + lang
            valid = df.loc[~missing[c], c]
            multi = valid.astype(str).str.contains(r"[;；,，\n]", regex=True)
            sections += [f"### {c}", f"非缺失 {len(valid)}，原值种类 {valid.nunique()}，含分号/逗号/换行的记录 {int(multi.sum())}（仅多值候选，未拆分类别）；首尾空白 {sum(isinstance(v, str) and v != v.strip() for v in valid)}。", table(["常见原值", "频数"], valid.value_counts().head(5).items()), examples(df.index.isin(valid[multi].index), [c], 2)]
        mismatch = missing[stem + "_EN"] ^ missing[stem + "_ZN"]
        sections += [f"{stem}中英文缺失状态不一致 {int(mismatch.sum())} 行。", examples(mismatch, [stem + "_EN", stem + "_ZN"], 2)]
    sections += ["复合分类不能直接当互斥大类；同义词、翻译与分隔符口径未经确认，直接计数会分散类别或重复计数。缺失率高的技法会使共现矩阵偏向有记录的子样本，应显示有效样本数并由 B 评估是否适合主图。", "## AAT关键词格式与可疑值",
        "实际字段名为 `AAT_keyword_EN/ZN`（keyword 小写），不同于部分设计文档。以下仅按英文分号临时切分检查，不输出清洗列表。重复词按 strip 后精确比较，大小写不合并。不是对 AAT 词表或语义匹配的认证。"]
    token_series = {}
    for c in ["AAT_keyword_EN", "AAT_keyword_ZN"]:
        valid = df.loc[~missing[c], c]
        tokens = valid.map(lambda v: [t.strip() for t in str(v).split(";")])
        token_series[c] = tokens
        flags = {
            "含英文分号": valid.map(lambda v: ";" in str(v)),
            "含中文分号": valid.map(lambda v: "；" in str(v)),
            "切分后有空词": tokens.map(lambda ts: "" in ts),
            "同记录重复词": tokens.map(lambda ts: len(ts) != len(set(ts))),
            "单条超过100词（长列表提示，非错误阈值）": tokens.map(lambda ts: len(ts) > 100),
            "仅extracts/萃取物（宽泛匹配待核验）": valid.map(lambda v: str(v).strip() in {"extracts", "萃取物"}),
        }
        sections += [f"### {c}", f"非缺失 {len(valid)}；值类型 {dict(Counter(type(v).__name__ for v in valid))}；单条最大分词数 {max(tokens.map(len), default=0)}。", table(["格式检查", "记录数"], [(k, int(v.sum())) for k,v in flags.items()])]
        for label, mask in flags.items():
            if mask.any():
                sections += [f"{label}示例：", examples(df.index.isin(mask[mask].index), [c], 2)]
    en, zn = token_series.values()
    common = en.index.intersection(zn.index)
    mismatch = en.loc[common].map(len) != zn.loc[common].map(len)
    sections += [f"中英文均有值记录中，分号切分词数不一致 {int(mismatch.sum())} 行（不等于翻译错误，但不能直接按位置配对）。", examples(df.index.isin(mismatch[mismatch].index), ["AAT_keyword_EN", "AAT_keyword_ZN"], 2),
        "重复词会放大关键词频次及共现边权；长列表、宽泛词与混合语义需结合原描述核验。未逐条查 AAT 标识或原馆页面，不能保证所有记录语义正确。",
        "## 与已有人工检查交叉核对"]
    observed = [n, len(df.columns), int((~missing["Main_ID"]).sum()), df.loc[~missing["Main_ID"], "Main_ID"].nunique(), int(df["Main_ID"].duplicated(keep=False).sum()), int((~missing["博物馆"]).sum()), len(museums), int(museums.get("the V&A", 0)), int(museums.get("卢浮宫博物馆", 0)), int(museums.get("北京故宫博物院（故宫专题）", 0))]
    expected = [4312, 28, 4312, 4312, 0, 4312, 8, 2478, 1495, 235]
    labels = ["行数", "字段数", "Main_ID非空", "Main_ID唯一", "Main_ID重复涉及行", "博物馆非空", "博物馆名称数", "V&A", "卢浮宫", "北京故宫专题"]
    sections += ["下列预期仅来自用户此前人工检查，脚本独立读取全表后比较，不作为统计输入或截断条件。", table(["指标", "人工结果", "实际重算", "一致"], [(l,e,o,e==o) for l,e,o in zip(labels,expected,observed)]),
        "## 协作决策、待确认事项与限制",
        "### 已决定",
        "组长已明确保留全部8个来源，包括北京故宫专题235条。此为研究范围决策，不是数据质量或代表性认证。",
        "### 仍待B或组长确认",
        "1. 缺失值及占位符的实际处理规则，尤其‘无/未知’是否表示无此属性；扩展缺失率仅作诊断。\n2. 分类、材质、技法的标准化、合并和多标签统计口径，以及各图有效样本规则。\n3. 年代区间、负数年份、公元前后、0年、单端、倒置区间及异常映射的处理方法；B主导原文和历史分期复核。\n4. AAT关键词的筛选、去重、宽泛词和长列表处理及语义复核规则。\n5. 哪些研究问题能得到当前数据充分支持，避免把设计假设当作结论。",
        "### 需D协作确认",
        "前端字段、类型、多值数组、缺失表示及年代状态等数据结构仍处于建议阶段，需A/B/D对齐，尚未形成正式接口。D不应把当前AAT字符串直接当标准数组；图表应说明有效样本范围。",
        "### 本轮限制",
        "未检查图像链接、版权许可、图片数量/关联或原站真实性；未验证设计文档研究假设，未全量核验语义。样本不是经验证的随机或代表性样本，各来源字段覆盖及规模不同。无检测命中不代表无错误。未清洗、筛选、去重或生成正式数据集，后续处理等待任务安排。",
    ]
    # 摘要引用本轮已计算指标，不改变既有检测规则。
    aat_duplicates = {c: int(ts.map(lambda values: len(values) != len(set(values))).sum()) for c, ts in token_series.items()}
    summary = ["## 核心发现与风险摘要",
        f"- 实际数据 {n} 条、{len(df.columns)} 个字段；Main_ID非空 {observed[2]} 条、唯一值 {observed[3]} 个、重复涉及 {observed[4]} 行。",
        f"- 已确认采用全部8个来源，包括北京故宫专题235条；官方说明仍列7家博物馆，来源名称数不等同机构数。各来源记录数从 {int(museums.min())} 到 {int(museums.max())}，差异明显；保留范围不代表字段质量或样本代表性通过验证。",
        "- 核心字段扩展缺失（含疑似占位符）：" + "；".join(f"{c} {int(missing[c].sum())}条（{missing[c].mean():.2%}）" for c in ["分类_EN", "材质_EN", "技法_EN"]) + "。中英文对应字段本轮缺失数相同；多值、翻译及统计口径仍需确认。",
        f"- 年代两端可数值化 {int(both.sum())} 条（{both.mean():.2%}），但覆盖率高不代表映射准确。简单年代区间不一致候选 {int(range_disagreement.sum())} 条；‘近现代但终止年早于1800’候选 {int(checks['时期为近现代但终止年小于1800（启发式待核验）'].sum())} 条。两规则可能重叠，不可相加，也不代表全部已确认错误；详见检测规则与Main_ID=1003、4461的证据。",
        f"- AAT同记录重复词：英文 {aat_duplicates['AAT_keyword_EN']} 条、中文 {aat_duplicates['AAT_keyword_ZN']} 条；中英文分词数不一致 {int(mismatch.sum())} 条。重复、冗余、宽泛匹配可能放大词频和共现边权，语义准确性仍需复核，不能直接视为可靠传播关系。"]
    sections[2:2] = summary
    return "\n\n".join(sections) + "\n"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write-report", action="store_true")
    parser.add_argument("--report-date", default="2026-11-06", type=lambda v: date.fromisoformat(v).isoformat())
    args = parser.parse_args()
    sha = digest(SOURCE)
    df, sheets, blanks = read_source(SOURCE)
    report = build_report(df, sheets, blanks, sha, args.report_date)
    if digest(SOURCE) != sha:
        raise RuntimeError("检查期间输入发生变化，停止输出")
    if args.write_report:
        REPORT.write_text(report, encoding="utf-8")
        print(f"已生成 {REPORT.relative_to(ROOT)}：{len(df)} 条，{len(df.columns)} 字段；输入哈希未变。")
    else:
        sys.stdout.reconfigure(encoding="utf-8")
        print(report, end="")


if __name__ == "__main__":
    main()
