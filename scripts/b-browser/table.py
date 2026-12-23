"""Markdown rows from bench output files: python3 table.py FILE... [--only prefix,prefix]"""
import json, sys
for name in sys.argv[1:]:
    print(f"\n### {name.split('/')[-1]}")
    for line in open(name):
        if line[:1] != "{": continue
        d = json.loads(line)
        print(f"| {d['metric']} | {d['account'][7:]} | {d['cpu']}x | {d['median']} | {d['min']}-{d['max']} | {d['unit']} | {d['n']} |")
