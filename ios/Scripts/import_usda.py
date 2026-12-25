#!/usr/bin/env python3
"""Build the app's offline, source-traceable four-nutrient catalog from USDA SR Legacy CSV ZIP. No runtime network access."""
import argparse, csv, io, json, math, zipfile
from pathlib import Path

FIELDS = {'1008':'calories','1003':'proteinGrams','1005':'carbohydrateGrams','1004':'fatGrams'}

def import_catalog(archive, out):
    out = Path(out); out.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(archive) as z:
        def rows(name):
            member = next(n for n in z.namelist() if n.endswith('/'+name))
            with z.open(member) as f:
                yield from csv.DictReader(io.TextIOWrapper(f, encoding='utf-8-sig', newline=''))
        foods = {r['fdc_id']:r for r in rows('food.csv')}
        cats = {r['id']:r['description'] for r in rows('food_category.csv')}
        nutrients = {}; conflicts=set()
        for r in rows('food_nutrient.csv'):
            if r['nutrient_id'] not in FIELDS or not r['amount']: continue
            try: v=float(r['amount'])
            except ValueError: continue
            if not math.isfinite(v) or v < 0: continue
            if (r['nutrient_id']=='1008' and v>1000) or (r['nutrient_id']!='1008' and v>100): continue
            k=r['fdc_id']; field=FIELDS[r['nutrient_id']]; row=nutrients.setdefault(k,{})
            if field in row and row[field]!=v: conflicts.add(k)
            row[field]=v
        result=[]
        for k, f in foods.items():
            n=nutrients.get(k,{})
            if k in conflicts or set(n)!=set(FIELDS.values()): continue
            result.append({'id':int(k),'name':f['description'],'category':cats.get(f['food_category_id'],'Other'),'per100g':n})
        result.sort(key=lambda x:x['id'])
        for old in out.glob('food-catalog-*.json'): old.unlink()
        for i in range(0,len(result),350):
            (out/f'food-catalog-{i//350:03}.json').write_text(json.dumps(result[i:i+350],ensure_ascii=False,separators=(',',':'))+'\n')
        print(f'Retained {len(result)} complete food references in {(len(result)+349)//350} files. Excluded missing, implausible, or conflicting nutrient records.')
        return result
if __name__=='__main__':
    ap=argparse.ArgumentParser();ap.add_argument('archive');ap.add_argument('out');a=ap.parse_args();import_catalog(a.archive,a.out)
