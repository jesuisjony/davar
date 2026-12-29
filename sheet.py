import json,csv,glob,sys
from pathlib import Path
from scripts.dict.build_contextual_glosses import load_books, verses
books={b['id']:b for b in load_books()}
cache={}
def src(bid):
    if bid in cache: return cache[bid]
    b=books[bid]; d={}
    for v in verses(b): d[f"{v['chapter']}:{v['verse']}"]=v
    cache[bid]=d; return d
rows=list(csv.reader(open(sys.argv[1]),delimiter='	'))
out=open(sys.argv[2],'w')
for n,r in enumerate(rows,1):
    t,bid,k,i=r[0],r[1],r[2],int(r[3])
    v=src(bid)[k]; g=json.loads(Path(f'data/dict/interlinear/books/{bid}.json').read_bytes())[k]
    print(f"=== #{n} {t} {bid} {k} word {i} | strong {r[4]} morph {r[5]} | EN: {r[6]} | FR: {r[7]} | ES: {r[8]}",file=out)
    print("verse: "+" ".join(w['text'] for w in v['words']),file=out)
    cells=[]
    for j,w in enumerate(v['words']):
        gg=g[j] if j<len(g) else None
        s=f"{j}:{w['text']} [{w.get('morph','')}] = " + (" / ".join(gg) if gg else "—")
        if j==i: s=">>"+s+"<<"
        cells.append(s)
    print(" | ".join(cells),file=out)
