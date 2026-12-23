import json,sys
for s in sys.argv[1:]:
    a,b=(json.load(open(f"check-{k}-{s}.json")) for k in ("before","after"))
    print(s,{k:"same" if a[k]==b[k] else "DIFFERENT" for k in a}, "afterDelete != collection:",a["collection"]!=a["afterDelete"])
