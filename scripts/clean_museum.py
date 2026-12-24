import argparse, glob, json, os, re, zipfile, csv
import xml.etree.ElementTree as ET
from collections import Counter
from pathlib import Path

NS = '{http://schemas.openxmlformats.org/spreadsheetml/2006/main}'

def read_rows(path):
    with zipfile.ZipFile(path) as z:
        root = ET.fromstring(z.read('xl/sharedStrings.xml'))
        strings = [''.join(t.text or '' for t in si.iter(NS+'t')) for si in root]
        del root
        with z.open('xl/worksheets/sheet1.xml') as stream:
            for _, row in ET.iterparse(stream, events=['end']):
                if row.tag != NS+'row':
                    continue
                values = {}
                for cell in row:
                    ref = re.match(r'[A-Z]+', cell.get('r','')).group()
                    v = cell.findtext(NS+'v')
                    if v is not None:
                        values[ref] = strings[int(v)] if cell.get('t') == 's' else v
                yield values
                row.clear()

def source_path():
    return str(Path.home()/'Downloads'/'channel2_data'/'人文可视化创意赛数据'/'博物馆数据精选.xlsx')

def lexicon(text):
    result = {}
    for line in text.strip().splitlines():
        zh, terms = line.split('|', 1)
        for term in terms.split(';'):
            result[term.strip().lower()] = zh
        result[zh] = zh
    return result

MATERIAL = lexicon("""
亚麻|linen
羊毛|wool
丝绸|silk;silk textile
棉|cotton;cotton textile
瓷|porcelain
炻器|stoneware
陶|earthenware;ceramic;ceramics
釉|glaze
铅釉|lead glaze
钴|cobalt
化妆土|slip
玻璃|glass
纸|paper
金|gold
青铜|bronze
银|silver
木|wood
铜|copper
玉|jade
竹|bamboo
漆|lacquer
墨|ink
珐琅|enamel
丝线|silk thread
金线|gold thread
金属线|metal thread
皮革|leather
植物纤维|plant fibre
塑料|plastic
""")
TECHNIQUE = lexicon("""
织锦|tapestry
施釉|glazed;glazing
绘画|painted;painting
烧制|fired
平纹织|plain weave
雕刻|carved;carving
刻划|incised
模制|moulded;moulding
织造|weaving;woven
缎纹织|satin weave
刺绣|embroidering;embroidered;embroidery
缝纫|sewing;stitching
鎏金|gilding;gilded
印刷|printing;printed
铸造|cast;casting
绞缬|resist dyeing
斜纹织|twill weave
印花|stamped
珐琅|enamelling
""")
CATEGORY = lexicon("""
花瓶|vase;vases
罐|jar;jars
碗|bowl;bowls
杯|cup;cups
碟|dish;dishes
茶碗|teabowl;tea bowl
器皿|vessel;vessels;containers
浇注器|pouring vessel
织物|textile;textiles;various textiles;miscellaneous textiles;fabric
挂毯|tapestry
陶瓷|ceramic;ceramics
瓷器|porcelain
炻器|stoneware
陶器|earthenware
雕塑|sculpture
人物像|figure;figures
海报|poster;posters
版画|print;prints
服装|clothing
刺绣|embroidery
礼仪器物|ceremonial objects
首饰|jewellery
""")
MOTIF = lexicon("""
花卉|flower;flowers;floral patterns;floral pattern;flower decoration;花
植物|plant;plants;plant decor;plant decoration;植物
叶纹|leaf;leaves;foliage;葉;叶
龙纹|dragon;dragons;龍;龙
莲纹|lotus;lotus flower;lotus flowers;蓮;莲
牡丹纹|peony;peonies;牡丹
鸟纹|bird;birds;鳥;鸟
马纹|horse;horses;馬;马
鱼纹|fish;fishes;魚;鱼
动物纹|animal;animals;動物;动物
卷草纹|scrolling foliage;scrollwork;卷草;卷草紋
缠枝纹|纏枝花卉;缠枝花卉;scrolling flowers
折枝纹|折枝;sprig;sprigs
弦纹|弦紋;弦纹
几何纹|geometric pattern;geometric patterns;geometric decoration;幾何紋
云纹|cloud pattern;clouds;雲紋;云纹
波浪纹|wave pattern;waves;波紋
花鸟纹|flowers and birds
开光|開光
人物纹|human figures;人物紋
条纹|stripes;striped;條紋
菱形纹|lozenge;lozenges;diamond pattern
圆纹|circles;圆纹
葡萄纹|grapes;grape;葡萄
凤纹|phoenix;鳳紋
虎纹|tiger;彪紋
狮纹|lion;lions;獅子
""")

# AI-assisted normalization/clustering of raw terms that were not covered by the
# base lexicon. The extension is kept as data so updates are reviewable: every
# entry is still (raw term -> normalized Chinese tag). Base entries win if a
# term ever appears in both places. Terms that were only noise/annotations are
# mapped to explicit "其他…" buckets rather than silently dropped.
_EXTENSION = json.loads((Path(__file__).with_name('lexicon_extensions.json')).read_text(encoding='utf8'))
for _name, _target in (('材质', MATERIAL), ('技法', TECHNIQUE), ('分类', CATEGORY)):
    for _term, _label in _EXTENSION[_name].items():
        _target.setdefault(_term, _label)

def normalize_term(s):
    s = s.lower().strip()
    # Remove balanced parenthetical explanations before splitting.
    previous = None
    while previous != s:
        previous = s
        s = re.sub(r'\([^()]*\)|（[^（）]*）', '', s)
    return re.sub(r'\s+', ' ', re.split('[=＝]', s, maxsplit=1)[0]).strip(' .')

def terms(s):
    # Remove explanations before splitting so commas inside them stay together.
    previous = None
    while previous != s:
        previous = s
        s = re.sub(r'\([^()]*\)|（[^（）]*）', '', s)
    return list(dict.fromkeys(t for part in re.split('[;,，；]', s) if (t := normalize_term(part)) and t not in ('——','—','na','n/a','unknown','未注明')))

def translate(s, dictionary, audit, field):
    out = []
    for term in terms(s):
        zh = dictionary.get(term)
        audit[(field, term, zh or '')] += 1
        # Keep unknown terms separately in the audit, never invent a translation.
        if zh and zh not in out:
            out.append(zh)
    return out

def motifs(r, audit):
    found = {}
    for col, name in [('T','AAT'),('U','AAT中文'),('R','Metadata'),('S','Metadata中文')]:
        for term in terms(r.get(col,'')):
            zh = MOTIF.get(term)
            if zh:
                found.setdefault(zh, []).append(name)
    # Description matches require explicit decorative context nearby.
    for col, name in [('X','英文描述'),('Y','中文描述')]:
        desc = r.get(col,'').lower()
        for term, zh in MOTIF.items():
            if len(term) < 2:
                continue
            pattern = re.escape(term)
            if term.isascii():
                pattern = r'(?<![a-z])' + pattern + r'(?![a-z])'
            for match in re.finditer(pattern, desc):
                window = desc[max(0,match.start()-35):match.end()+35]
                if re.search(r'decorat|motif|pattern|ornament|design|纹|紋|饰|飾|绘|繪', window):
                    found.setdefault(zh, []).append(name)
                    break
    return {k:list(dict.fromkeys(v)) for k,v in sorted(found.items())}

DYNASTIES = {
    '秦':(-221,-207),'西汉':(-206,9),'东汉':(25,220),'汉':(-206,220),
    '唐':(618,907),'宋':(960,1279),'北宋':(960,1127),'南宋':(1127,1279),
    '元':(1271,1368),'明':(1368,1644),'清':(1644,1911),
    '明宣德':(1426,1435),'清康熙':(1662,1722),'清雍正':(1723,1735),
    '清乾隆':(1736,1795),'清嘉庆':(1796,1820),'清道光':(1821,1850),
    '清光绪':(1875,1908),'清宣统':(1909,1911),'清顺治':(1644,1661),
    'ming dynasty':(1368,1644),'yuan dynasty':(1271,1368),'qing dynasty':(1644,1911)
}

def date_range(r):
    raw = r.get('J','')
    era = r.get('I','').strip()
    a,b = r.get('AA',''),r.get('AB','')
    # Internally parse historical signed years (-1 = 1 BCE, no year zero),
    # then convert at every return to astronomical years (1 BCE = 0).
    def astronomical(value):
        return value + 1 if value is not None and value < 0 else value
    def astronomical_pair(x, y):
        return astronomical(x), astronomical(y)
    era_token = r'(?:B\.?C\.?E?\.?|A\.?D\.?|C\.?E\.?)'
    explicit = re.fullmatch(r'\s*(\d{1,4})\s*('+era_token+r')?\s*[-–—]\s*(\d{1,4})\s*('+era_token+r')\s*(?:\([^()]*\))?\s*',raw,re.I)
    if explicit:
        n1,e1,n2,e2=explicit.groups()
        def signed(n,e):
            return -int(n) if e and e.upper().replace('.','').startswith('BC') else int(n)
        x,y=signed(n1,e1 or e2),signed(n2,e2)
        if x and y:
            if x <= y:
                return (*astronomical_pair(x,y),'原文纪年区间')
            # 596/648: both endpoints are BC but written in reverse order.
            if e1 and e2 and all(e.upper().replace('.','').startswith('BC') for e in (e1,e2)):
                return (*astronomical_pair(y,x),'原文纪年区间')
    century_range = re.fullmatch(
        r'\s*(\d{1,2})(?:st|nd|rd|th)\s+century\s*('+era_token+r')\s*(?:\s+to\s+|[-–—])\s*'
        r'(\d{1,2})(?:st|nd|rd|th)\s+century\s*('+era_token+r')\s*(?:\([^()]*\))?\s*',raw,re.I)
    if century_range:
        n1,e1,n2,e2=century_range.groups()
        if all(1 <= int(n) <= 21 for n in (n1,n2)):
            def century_bounds(n,e):
                low,high=100*(int(n)-1)+1,100*int(n)
                if e.upper().replace('.','').startswith('BC'):
                    low,high=-high,-low
                return low,high
            bounds=[century_bounds(n1,e1),century_bounds(n2,e2)]
            x,y=min(b[0] for b in bounds),max(b[1] for b in bounds)
            return (*astronomical_pair(x,y), '原文世纪区间')
    century = re.fullmatch(r'\s*(\d{1,2})(?:st|nd|rd|th)\s+century\s*('+era_token+r')\s*(?:\([^()]*\))?\s*',raw,re.I)
    if century:
        n=int(century[1])
        if 1 <= n <= 21:
            x,y=(100*(n-1)+1,100*n)
            if century[2].upper().replace('.','').startswith('BC'):
                x,y=-y,-x
            return (*astronomical_pair(x,y),'原文世纪区间')
    # Explicit unsigned ranges in the original text override erroneous negative
    # spreadsheet endpoints only when both endpoints are unambiguous.
    plain = re.fullmatch(r'\s*(\d{1,4})\s*[-–—]\s*(\d{1,4})\s*(?:\((?:made|created|manufactured)\))?\s*',raw,re.I)
    if plain:
        x,y=map(int,plain.groups())
        if 0 < x <= y <= 2100:
            return (*astronomical_pair(x,y),'原文明确区间' if (str(x),str(y)) != (a,b) else '原表起止年')
    try:
        x,y = int(a),int(b)
        if x > y:
            return None,None,'区间倒置待核'
        if (re.search(r'(?<![a-z])b\.?c\.?e?(?![a-z])',raw,re.I) and x >= 0) or x == 0 or y == 0:
            return None,None,'纪年待核'
        return (*astronomical_pair(x,y),'原表起止年')
    except ValueError:
        pass
    for name,(x,y) in sorted(DYNASTIES.items(),key=lambda item:-len(item[0])):
        if era.lower() == name or era.lower().startswith(name+' ('):
            return (*astronomical_pair(x,y),'朝代近似区间')
    return None,None,'未知'

def locations(raw):
    if raw.strip() in ('','——','—','NA'):
        return [{'地点':'未知','角色':'未注明'}]
    rolemap = {'made':'制作','manufactured':'制造','excavated':'发掘','found':'发现',
               'discovered':'发现','designed':'设计','photographed':'拍摄','woven':'织造'}
    # Preserve parenthetical geographic hierarchies as unclassified raw text.
    matches = list(re.finditer(r'([^()]+)\((made|manufactured|excavated|found|discovered|designed|photographed|woven)\)',raw,re.I))
    if not matches:
        return [{'地点':raw,'角色':'未注明'}]
    places={'china':'中国','japan':'日本','vietnam':'越南','egypt':'埃及','france':'法国',
            'england':'英格兰','london':'伦敦','germany':'德国','iran':'伊朗',
            'jingdezhen':'景德镇','zhejiang':'浙江','henan':'河南','hebei':'河北',
            'netherlands':'荷兰','united states':'美国','shanghai':'上海','dunhuang':'敦煌'}
    return [{'地点':places.get(m.group(1).strip().lower(),m.group(1).strip()),
             '角色':rolemap[m.group(2).lower()]} for m in matches]

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--source',default=None)
    parser.add_argument('--out',default='data/cleaned')
    args=parser.parse_args()
    out=Path(args.out)
    out.mkdir(parents=True,exist_ok=True)
    rows=read_rows(args.source or source_path())
    headers=next(rows)
    audit=Counter()
    stats=Counter()
    seen=set()
    with (out/'records.jsonl').open('w',encoding='utf8') as clean, (out/'source.jsonl').open('w',encoding='utf8') as source:
        for r in rows:
            if not r.get('C'):
                continue
            ident=r['C']
            if ident in seen:
                raise ValueError('重复 Main_ID: '+ident)
            seen.add(ident)
            original={headers[k]:v for k,v in r.items() if k in headers}
            source.write(json.dumps(original,ensure_ascii=False)+'\n')
            start,end,date_status=date_range(r)
            pattern=motifs(r,audit)
            record={'Main_ID':int(ident),'博物馆':r.get('A','未知'),'索引号':r.get('F','未知'),
                    '名称':next((r[k] for k in ('W','V') if r.get(k) not in (None,'','——','NA')), '未知'),
                    '分类':translate(r.get('L',''),CATEGORY,audit,'分类'),
                    '材质':translate(r.get('N',''),MATERIAL,audit,'材质'),
                    '技法':translate(r.get('P',''),TECHNIQUE,audit,'技法'),
                    '纹样':list(pattern),'纹样证据字段':pattern,
                    '起始年':start,'终止年':end,'年代依据':date_status,'年代原文':r.get('J',''),
                    '来源地':locations(r.get('H','')),'来源地原文':r.get('H',''),
                    '作者':r.get('G') if r.get('G') not in (None,'','——') else '未知'}
            record['未映射词'] = {field:[t for t in terms(r.get(col,'')) if t not in dic]
                for field,col,dic in [('分类','L',CATEGORY),('材质','N',MATERIAL),('技法','P',TECHNIQUE)]}
            clean.write(json.dumps(record,ensure_ascii=False)+'\n')
            stats['记录数']+=1
            stats['有纹样候选']+=bool(pattern)
            stats['有年代区间']+=start is not None
            stats['有来源地']+=bool(r.get('H') and r.get('H')!='——')
            stats['年代：'+date_status]+=1
    with (out/'词项映射审查.csv').open('w',encoding='utf-8-sig',newline='') as f:
        writer=csv.writer(f)
        writer.writerow(['字段','原词','中文规范词','出现次数','状态'])
        for (field,term,zh),count in sorted(audit.items(),key=lambda x:(x[0][0],-x[1])):
            writer.writerow([field,term,zh,count,'词表匹配' if zh else '未映射'])
    stats['date_scheme']='astronomical'
    (out/'统计.json').write_text(json.dumps(stats,ensure_ascii=False,indent=2),encoding='utf8')
    with (out/'records.csv').open('w',encoding='utf-8-sig',newline='') as f:
        reader=(json.loads(line) for line in (out/'records.jsonl').open(encoding='utf8'))
        first=next(reader)
        writer=csv.DictWriter(f,fieldnames=list(first))
        writer.writeheader()
        def flatten(record):
            return {k:json.dumps(v,ensure_ascii=False) if isinstance(v,(list,dict)) else v for k,v in record.items()}
        writer.writerow(flatten(first))
        for record in reader:
            writer.writerow(flatten(record))
    print(json.dumps(stats,ensure_ascii=False,indent=2))

if __name__ == '__main__':
    main()
