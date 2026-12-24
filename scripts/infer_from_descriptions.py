# -*- coding: utf-8 -*-
"""Conservative, evidence-bearing candidates inferred from object descriptions.

This is deliberately a second layer, not a rewrite of curatorial metadata:
  * only records whose normalized material / technique / motif is still empty;
  * values come only from the English or Chinese description in source.jsonl;
  * every value keeps the matched text and confidence, all still unreviewed;
  * the strict lexicon-only records.jsonl is left untouched.

Run from the project root after clean_museum.py:
    python -X utf8 scripts/infer_from_descriptions.py
Inputs:  data/cleaned/records.jsonl, data/cleaned/source.jsonl
Outputs: data/cleaned/description_inferences.jsonl
         data/cleaned/records_with_description_inference.jsonl
"""
from __future__ import annotations
import importlib.util
import json
import re
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CLEAN = ROOT / "data" / "cleaned"
spec = importlib.util.spec_from_file_location("clean_museum", Path(__file__).with_name("clean_museum.py"))
cm = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cm)
MISSING = {"", "——", "—", "na", "n/a", "unknown", "未注明", "未知", "无"}


def present(v):
    return v is not None and str(v).strip().lower() not in MISSING


def flat(v):
    return re.sub(r"\s+", " ", str(v or "")).strip()


def sentence_at(text, start, end):
    left = max(text.rfind(".", 0, start), text.rfind("。", 0, start), text.rfind("!", 0, start), text.rfind("？", 0, start), text.rfind("?", 0, start), text.rfind(";", 0, start), text.rfind("；", 0, start), text.rfind("\n", 0, start))
    right_candidates = [i for i in (text.find(".", end), text.find("。", end), text.find("!", end), text.find("？", end), text.find("?", end), text.find(";", end), text.find("；", end), text.find("\n", end)) if i >= 0]
    right = min(right_candidates) if right_candidates else len(text)
    s = text[left + 1:right + 1].strip()
    return s if len(s) <= 420 else text[max(0, start - 120):min(len(text), end + 160)].strip()


# --------------------------------------------------------------------------- material
# Concrete material labels only. No generic "other", and no aliases whose sense is
# normally the country / subject rather than the material (e.g. china, bamboo painting).
MATERIAL_EXCLUDE_LABEL = {"其他材料", "装饰工艺说明", "挂毯", "填充物", "胶粘剂", "订书钉", "电子元件", "绘画材料", "彩绘装饰", "染料", "着色剂", "清漆", "石膏底料", "印刷油墨", "水彩", "化妆品"}
MATERIAL_EXCLUDE_TERM = {"china", "card", "color", "colour", "canvas", "polish", "pattern", "print", "felt", "rubber", "glass", "lead", "gold", "metal", "paper"}
MATERIAL_EXTRA = {"wooden": "木", "gilt": "金"}
material_terms = {}
for term, label in cm.MATERIAL.items():
    if term in MATERIAL_EXTRA:
        material_terms[term] = MATERIAL_EXTRA[term]
    elif term.isascii() and 3 <= len(term) <= 30 and label not in MATERIAL_EXCLUDE_LABEL and term not in MATERIAL_EXCLUDE_TERM and re.fullmatch(r"[a-z][a-z' -]*", term):
        material_terms[term] = label
# longest term first; overlapping shorter terms within a longer hit are suppressed
MATERIAL_PATTERN = re.compile(r"(?<![a-z])(?:" + "|".join(re.escape(x) for x in sorted(material_terms, key=len, reverse=True)) + r")(?![a-z])")
RELATION = re.compile(r"\b(?:made|formed|fashioned|constructed|composed|manufactured|built|created|cast)\b(?:\s+[\w'-]+){0,4}\s+(?:of|from|out of|with)\b|\bconsists?\s+of\b|\bmaterials?\s*[:\-]\s*", re.I)
# adjective directly before an artifact noun: porcelain cup, silver box, jade pendant
DIRECT = re.compile(r"(?<![a-z])([a-z][a-z'-]+)\s+(?:vase|bowl|jar|box|pendant|cup|dish|plate|tray|basin|ewer|bottle|flask|jug|teapot|vessel|figure|figurine|statue|sculpture|mask|tile|panel|screen|mirror|lamp|cabinet|table|chair|book|dress|robe|coat|textile|fabric|ornament|bead|ring|bracelet|necklace|container|pot|censor|incense burner|finial|stand|mould|mold|seal|weight)\b", re.I)


def material_candidates(text: str):
    txt = flat(text)
    low = txt.lower()
    hits = []
    # 1) explicit construction relation: take concrete material terms in the following clause
    for rel in RELATION.finditer(txt):
        tail = txt[rel.end():rel.end() + 100]
        for m in MATERIAL_PATTERN.finditer(tail):
            term = m.group(0)
            label = material_terms[term]
            if any(x["value"] == label and x["term"] != term for x in hits):
                continue
            before = low[max(0, rel.start() - 5):rel.start()]
            if re.search(r"\b(?:not|never|without)\b", before):
                continue
            hits.append({"value": label, "term": term, "evidence": sentence_at(txt, rel.start(), rel.end() + m.end()), "confidence": 0.82, "rule": "制作材料明示句式"})
    # 2) direct material adjective + artifact noun (no intervening words)
    for m in DIRECT.finditer(txt):
        term = m.group(1).lower()
        if term not in material_terms:
            continue
        label = material_terms[term]
        if any(x["value"] == label for x in hits):
            continue
        hits.append({"value": label, "term": term, "evidence": sentence_at(txt, m.start(), m.end()), "confidence": 0.68, "rule": "材质修饰器物名词"})
    # deduplicate by value, keep highest confidence / first evidence
    out = []
    for x in sorted(hits, key=lambda y: -y["confidence"]):
        if x["value"] not in [y["value"] for y in out]:
            out.append(x)
    return out


# --------------------------------------------------------------------------- technique
# (normalized value, compiled regex). Only descriptions of actual making/decoration
# are accepted; ambiguous single nouns such as "print" require context.
TECH_RULES = [
    ("鎏金", r"\b(?:gilded|gilt|gilding|fire-gilded|mercury-gilded|amalgam[- ]gilded|gold[- ]gilded)\b"),
    ("掐丝珐琅", r"\bcloisonn[ée]\b"),
    ("刺绣", r"\b(?:embroider(?:ed|y|ing|ies)?|needlework|needle-work)\b"),
    ("织锦", r"\b(?:brocad(?:e|ed|ing)|tapestry weave|damask weave|lampas)\b"),
    ("缂丝", r"\b(?:k'?o[- ]?ssu|kesi)\b"),
    ("针织", r"\b(?:knitted|knitting|hand-knitted|crocheted|crochet)\b"),
    ("编织", r"\b(?:plaited|plaiting|braided|braiding|wickerwork|basketry|basketwork)\b"),
    ("刺绣", r"\b(?:appliqu[ée]d?|appliqu[ée] embroidery)\b"),
    ("缝纫", r"\b(?:sewn|sewing|stitched|stitching|hand-stitched|machine-stitched)\b"),
    ("绗缝", r"\bquilted\b"),
    ("毡制", r"\b(?:felted|felting|needle-felted)\b"),
    ("织造", r"\b(?:woven|weaving|hand-woven|handwoven|hand-weaving|loom-woven|twill-woven|plain-woven|damask-woven)\b"),
    ("纺织工艺", r"\b(?:textile (?:techniques?|production|process)|weaving techniques?|woven textile)\b"),
    ("施釉", r"\b(?:glazed|glazing|glaze-fired|underglazed|overglazed|slip-glazed|celadon-glazed|lead-glazed)\b"),
    ("青花", r"\b(?:blue and white|underglaze blue|under-glaze blue)\b"),
    ("釉下彩", r"\b(?:underglaze (?:red|copper red|colours?|decoration)|under-glaze decoration)\b"),
    ("釉上彩", r"\b(?:overglaze (?:enamel|decoration|colours?)|famille rose enamels?)\b"),
    ("烧制", r"\b(?:fired|kiln-fired|kiln fired|biscuit-fired|high-fired|low-fired|wood-fired)\b"),
    ("拉坯", r"\b(?:wheel-thrown|thrown on (?:a |the )?(?:potter's )?wheel|wheel-throwing)\b"),
    ("模制", r"\b(?:moulded|molded|moulding|molding|slip-cast|slip-casting|die-stamped|die-struck)\b"),
    ("铸造", r"\b(?:lost-wax (?:casting|process)|cire perdue|sand-cast|sand-casting|investment-cast|cast in (?:bronze|brass|silver|gold|iron|metal)|(?:bronze|brass) (?:was )?cast|cast bronze|cast metal)\b"),
    ("金属工艺", r"\b(?:hammered|forged|chased|chasing|repouss[ée]|soldered|riveted|filigree|granulated|granulation|damascened)\b"),
    ("雕刻", r"\b(?:carved|carving|incised|incising|chiselled|chiseled|sculpted|sculpture in relief|high relief|low relief|bas-relief)\b"),
    ("镶嵌", r"\b(?:inlaid|inlaying|inlay|set with (?:enamel|gemstones?|jewels?|pearls?|turquoise))\b"),
    ("漆制", r"\b(?:lacquered|lacquerware|lacquer work)\b"),
    ("印刷", r"\b(?:printing|printed from|woodblock print|wood-block print|colour print|color print|lithograph(?:ed|y|ic)?|screenprint(?:ted)?|screen print|offset print(?:ing)?|etching|drypoint)\b"),
    ("印花", r"\b(?:printed (?:cotton|silk|cloth|textile|fabric|velvet)|block-printed (?:cotton|silk|cloth|textile|fabric)|roller-printed)\b"),
    ("摄影", r"\b(?:photograph(?:ed|y|s)?|albumen print|gelatin silver print|cyanotype|daguerreotype)\b"),
    ("绘画", r"\b(?:painted|painting|drawn|drawing|watercolou?r|gouache|tempera|oil on (?:canvas|panel|board|copper)|ink (?:and|&) (?:colou?r|wash)|coloured ink)\b"),
    ("装裱", r"\b(?:mounted (?:as|on) (?:a )?(?:scroll|panel)|handscroll|hanging scroll|album leaf)\b"),
    ("造纸", r"\b(?:handmade paper|hand-made paper|papermaking|paper-making)\b"),
]


def technique_candidates(text: str):
    txt = flat(text)
    hits = []
    for label, pattern in TECH_RULES:
        m = re.search(pattern, txt, re.I)
        if not m:
            continue
        # ignore negated glazing or gilding when immediately negated
        before = txt[max(0, m.start() - 15):m.start()]
        if re.search(r"\b(?:not|never|ungilt|without)\s+(?:a\s+)?$", before, re.I):
            continue
        if any(x["value"] == label for x in hits):
            continue
        hits.append({"value": label, "term": m.group(0), "evidence": sentence_at(txt, m.start(), m.end()), "confidence": 0.78, "rule": "描述中的制作/装饰工艺明示"})
    return hits


# --------------------------------------------------------------------------- motif
# Inflection / vernacular expansions of the motif lexicon. These only enrich
# description extraction; they do not relabel AAT/Metadata terms.
MOTIF_EN = {
    "花卉": r"flowers?|floral|florals|flowering|flowerheads?|blossoms?|blooms?|blossoming|inflorescence",
    "植物": r"plants?|planting|vegetation|vegetal|vines?|climbing plants?|plant stems?",
    "叶纹": r"leaves|leaf|leafage|foliage|foliate|acanthus(?: leaves?)?|foliated",
    "莲纹": r"lotus(?:es| flowers?| leaves?)?|water ?lil(?:y|ies)",
    "牡丹纹": r"peon(?:y|ies)",
    "鸟纹": r"birds?|avian|fowls?|roosters?|cockerels?|hens?|peacocks?|swans?|ducks?|geese|eagles?|pheasants?|parrots?|cranes?",
    "凤纹": r"phoenix|phoenixes|fenghuang",
    "马纹": r"horses?|equine|stallions?|ponies|pony|horsemen",
    "鱼纹": r"fish|fishes|carps?|koi|goldfish",
    "动物纹": r"animals?|beasts?|creatures?|fauna|quadrupeds?",
    "狮纹": r"lions?",
    "虎纹": r"tigers?",
    "龙纹": r"dragons?|dragon-like|draco",
    "云纹": r"clouds?|cloud ?scrolls?|cloud ?motifs?|cloud ?shapes?|stylized clouds?",
    "波浪纹": r"waves?|wave ?pattern|wave ?designs?|rolling waves?|water waves?|rippling waves?",
    "卷草纹": r"scrollwork|scroll work|scrolling foliage|scrolling leaves|arabesques?|rinceaux",
    "缠枝纹": r"scrolling flowers|scrolling vines?|interlaced flowers|interlacing flowers|continuous floral|flower scrolls?",
    "折枝纹": r"sprigs?|cut branches?|broken branches?|flowering branches?",
    "弦纹": r"horizontal bands?|raised bands?|incised bands?|string courses?",
    "几何纹": r"geometric (?:patterns?|designs?|motifs?|decoration)|geometrics?|tessellat(?:ed|ion)|diaper patterns?",
    "波浪纹": r"waves?|wave ?patterns?|wave ?designs?|rolling waves?|water waves?",
    "条纹": r"stripes?|striped|striping|banded pattern",
    "菱形纹": r"lozenges?|lozenge ?patterns?|diamond ?patterns?|diaper of diamonds?",
    "圆纹": r"circles?|circular (?:motifs?|pattern|designs?|roundels?)|roundels?",
    "葡萄纹": r"grapes?|grape ?vines?|grape ?clusters?|vines? laden with grapes",
    "花鸟纹": r"flowers? and birds?|flower-and-bird|birds? and flowers?",
    "人物纹": r"human figures?|figurative|figured scenes?|figures? (?:carrying|holding|standing|seated|playing|dancing|wearing|depicted)|(?:\w+\s+){0,3}figures? (?:carrying|holding|standing|seated|playing|dancing|wearing)|men and women",
    "开光": r"cartouches?|reserved panels?|lobed panels?|tableaux",
    "莲纹": r"lotus(?:es| flowers?| leaves?)?|lotus ?petals?",
    "牡丹纹": r"peon(?:y|ies)",
    "几何纹": r"geometric (?:patterns?|designs?|motifs?|decoration)|geometric diaper|diaper pattern",
}
# avoid mapping generic "figures" or "waves" unless contextual words are near
DECOR_CONTEXT = re.compile(r"decorat\w*|motifs?|patterns?|ornament\w*|design|adorn\w*|embroider\w*|carv\w*|incis\w*|painted|paintings?|depict\w*|shows?|showing|represent\w*|figured|sculpt\w*|model(?:led|ed)|relief|engrav\w*|inlay|inlaid|diaper|theme|iconograph\w*|with .{0,24}(?:flowers?|birds?|animals?|dragons?|leaves)", re.I)


def motif_candidates(text: str):
    txt = flat(text)
    low = txt.lower()
    hits = []
    for label, pattern in MOTIF_EN.items():
        # longest matching phrase per label; keep only if in decorative/iconographic context
        found = None
        for m in re.finditer(r"(?<![a-z])(?:" + pattern + r")(?![a-z])", low, re.I):
            # context: same sentence or nearby ±130 characters, must include decoration/representation language
            # map match offsets back to original-case evidence; low and txt differ only in case for EN
            win = txt[max(0, m.start() - 130):min(len(txt), m.end() + 130)]
            sentence = sentence_at(txt, m.start(), m.end())
            if DECOR_CONTEXT.search(win):
                found = (m.group(0), sentence, 0.74 if DECOR_CONTEXT.search(sentence) else 0.64)
                break
        if found and label not in [x["value"] for x in hits]:
            term, evidence, conf = found
            hits.append({"value": label, "term": term, "evidence": evidence, "confidence": conf, "rule": "描述中纹样词形+装饰语境"})
    return hits


# Chinese descriptions: only exact standardized motif words, with explicit decorative context nearby.
def motif_candidates_zh(text: str):
    txt = flat(text)
    hits = []
    for label in sorted(set(cm.MOTIF.values())):
        if len(label) < 2:
            continue
        m = re.search(re.escape(label), txt)
        if not m:
            # very common two-character motif stems with adornment words
            stem = label.rstrip("纹")
            if len(stem) >= 2:
                m = re.search(re.escape(stem) + r"(?:纹|纹饰|纹样|图案|装饰|花)", txt)
        if m:
            win = txt[max(0, m.start() - 40):min(len(txt), m.end() + 40)]
            if re.search(r"饰|纹|图|绘|刻|印|绣|雕|装|描绘|装饰|pattern|decorat", win, re.I):
                hits.append({"value": label, "term": m.group(0), "evidence": sentence_at(txt, m.start(), m.end()), "confidence": 0.7, "rule": "中文描述纹样词+装饰语境"})
    return hits


def infer_record(r, s):
    out = {}
    if not r["材质"] and present(s.get("描述_EN")):
        c = material_candidates(s.get("描述_EN", ""))
        if c:
            out["材质"] = c
    if not r["技法"] and present(s.get("描述_EN")):
        c = technique_candidates(s.get("描述_EN", ""))
        if c:
            out["技法"] = c
    if not r["纹样"]:
        c = motif_candidates(s.get("描述_EN", "")) if present(s.get("描述_EN")) else []
        if not c and present(s.get("描述_ZN")):
            c = motif_candidates_zh(s.get("描述_ZN", ""))
        # if English candidates exist but Chinese has different motifs, include Chinese candidates too
        if c and present(s.get("描述_ZN")):
            have = {x["value"] for x in c}
            for x in motif_candidates_zh(s.get("描述_ZN", "")):
                if x["value"] not in have:
                    c.append(x)
                    have.add(x["value"])
        if c:
            out["纹样"] = c
    return out


def main():
    records = [json.loads(line) for line in (CLEAN / "records.jsonl").open(encoding="utf8")]
    sources = {str(r["Main_ID"]): r for r in (json.loads(line) for line in (CLEAN / "source.jsonl").open(encoding="utf8"))}
    inference_rows, enriched = [], []
    stats = Counter()
    for r in records:
        oid = str(r["Main_ID"])
        inf = infer_record(r, sources[oid])
        rr = dict(r)
        if inf:
            rr["描述推断"] = inf
            for field in ("材质", "技法", "纹样"):
                vals = [x["value"] for x in inf.get(field, [])]
                if vals:
                    rr[field + "_含描述推断"] = list(dict.fromkeys(list(r[field]) + vals))
                    stats[field + "_records"] += 1
                    stats[field + "_labels"] += len(vals)
            inference_rows.append({"Main_ID": r["Main_ID"], "博物馆": r["博物馆"], "名称": r["名称"], "推断": inf})
        enriched.append(rr)
    with (CLEAN / "description_inferences.jsonl").open("w", encoding="utf8") as f:
        for x in inference_rows:
            f.write(json.dumps(x, ensure_ascii=False) + "\n")
    with (CLEAN / "records_with_description_inference.jsonl").open("w", encoding="utf8") as f:
        for x in enriched:
            f.write(json.dumps(x, ensure_ascii=False) + "\n")
    summary = {"total_records": len(records), "records_with_any_inference": len(inference_rows), "coverage": dict(stats)}
    (CLEAN / "description_inference_stats.json").write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf8")
    print(json.dumps(summary, ensure_ascii=False, indent=2))
    for field in ("材质", "技法", "纹样"):
        c = Counter(x["value"] for r in inference_rows for x in r["推断"].get(field, []))
        print("\n" + field + " labels:", c.most_common(40))
        print("confidence:", Counter(x["confidence"] for r in inference_rows for x in r["推断"].get(field, [])))


if __name__ == "__main__":
    main()
