"""The reviewer's anyo2.py with the rule as built beside it (6th column: built), and whether the two ever differ."""
import sys, importlib.util
sys.path.insert(0,'/tmp/relay-review/split-day-order/reviewed/py'); import rules  # loads the reviewed code as `app`
B='/home/user/wt/split-day-order/backend/app/training_split.py'
spec=importlib.util.spec_from_file_location('app.training_split_built',B); N=importlib.util.module_from_spec(spec); spec.loader.exec_module(N)
diff=[0,0]
def built(steps,i,ws):
    o=sorted(range(len(ws)),key=lambda k:(ws[k][1] is not None, ws[k][1] or '',k))
    d=N._do_day(steps,i,[ws[k][0] for k in o],True); e=bta(steps,i,ws); diff[0]+=1; diff[1]+=(d.index,d.moved)!=(e.index,e.moved); return d
src=open('/tmp/relay-review/split-day-order/reviewed/py/anyo2.py').read().replace("'any order when it names a done type':bta}","'any order when it names a done type':bta,'built':built}")
exec(src); print('built differs from the proposal in',diff[1],'of',diff[0])
