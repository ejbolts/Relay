import json,sys
for f in sys.argv[1:]:
    d=json.load(open(f+'.json')); print('==',f,'steps',d['did'],'failed',d['failed'])
    for r in d['rows']: print(f"  {r['phase']:10}{r['round']:4} {r['mb']:7.2f} MB  on page {r['inPage']:6} detached {r['nodes']-r['inPage']:5} listeners {r['listeners']}")
