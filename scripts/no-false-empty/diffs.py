import json,sys
a=json.load(open(sys.argv[1])); n=a['none'] if len(sys.argv)<3 else json.load(open(sys.argv[2]))['none']
for k,t in a.items():
    if k=='none': continue
    print('==',k)
    for tab,l in t.items():
        extra=[x for x in l if x not in n[tab]]; gone=len([x for x in n[tab] if x not in l])
        if extra: print('  ',tab,'NEW:',' | '.join(x[:70] for x in extra[:14]),'  (gone',gone,')')
