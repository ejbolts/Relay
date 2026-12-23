"""Builds r1/b-browser.md: hand-written findings around a table read from the bench output files."""
import json, glob, os
D='/tmp/relay-review/b-browser/'
data={}
def load(f,cpu=None):
    if not os.path.exists(D+f): return
    for l in open(D+f):
        if l[:1]=='{':
            d=json.loads(l)
            if d['median'] is None or d['metric'].startswith('env'): continue
            data[(d['metric'],d['account'][7:],d['cpu'])]=d
for f in ['out-heavy-open.log','res-sample-regular-open.log','res-sample-edge-open.log','res-sample-heavy-6x.log','res-sample-regular-6x.log']+[f'res-sample-{a}-{s}.log' for a in('regular','heavy') for s in('workout','screens','finish','scroll','idle')]: load(f)
def cell(m,a,c=4):
    d=data.get((m,a,c))
    if not d: return '-'
    return f"{d['median']:g} ({d['min']:g}-{d['max']:g})" + (f" n{d['n']}" if d['n']!=5 else '')
def rows(items,cols):
    out=[]
    for label,m in items: out.append('| '+label+' | '+' | '.join(cell(m,a,c) for a,c in cols)+' |')
    return '\n'.join(out)
R=('regular',4);H=('heavy',4);H6=('heavy',6);R6=('regular',6);E=('edge',4)
opening=[('Cold: first paint (splash)','open.cold.first-paint'),('Cold: Home with real data','open.cold.home-real-data'),('Cold: last visible change on Home','open.cold.home-last-change'),('Cold: main thread quiet','open.cold.busy-until'),('Cold: long tasks, total','open.cold.long-tasks'),('Cold: longest task','open.cold.longest-task'),('Cold: layout shift (score)','open.cold.layout-shift'),('Cold: API requests (count)','open.cold.api-requests'),('Warm: first paint','open.warm.first-paint'),('Warm: Home with real data','open.warm.home-real-data'),('Warm: main thread quiet','open.warm.busy-until'),('Warm: long tasks, total','open.warm.long-tasks'),('Warm: layout shift (score)','open.warm.layout-shift'),('Warm: API requests (count)','open.warm.api-requests'),('Return after 3 s hidden: long tasks','open.resume.long-tasks'),('Return after 3 s hidden: API requests (count)','open.resume.api-requests')]
tabs=[(f'{n}, {k}: ready',f'tab.{n}.{k}.ready') for k in('first','repeat') for n in('Training','Social','Body','Home')]+[(f'{n}, repeat: worst frame gap',f'tab.{n}.repeat.worst') for n in('Training','Social','Body','Home')]
workout=[('Start workout: ready','workout.start.ready'),('Start workout: long tasks','workout.start.long'),('Tick a set: ready','workout.tick-set.ready'),('Tick a set: INP','workout.tick-set.inp'),('Add set: ready','workout.add-set.ready'),('Add set: long tasks','workout.add-set.long'),('Open the weight field: ready','workout.edit-weight.ready'),('Type a digit: INP','workout.type-weight.inp'),('Exercise picker open: ready','picker.open.ready'),('Exercise picker open: long tasks','picker.open.long'),('Type a letter in the picker: INP','picker.type.inp'),('Exercise picker close: ready','picker.close.ready'),('Minimise: ready','workout.minimise.ready'),('Resume: ready','workout.resume.ready')]
finish=[('Tap Finish until the question: ready','workout.finish-tap.ready'),('Confirm Finish until Home: ready','workout.finish-confirm.ready'),('Confirm Finish: long tasks','workout.finish-confirm.long')]
screens=[('Settings, first','settings.first.ready'),('Settings group','settings.group.ready'),('Own profile, first','own-profile.first.ready'),('Own profile, first: long tasks','own-profile.first.long'),('Collection, first','collection.first.ready'),('Collection, first: long tasks','collection.first.long'),('Exercise list, first','exercises.first.ready'),('Exercise progress open','exercise-progress.open.ready'),('Exercise progress close','exercise-progress.close.ready'),('History card expand','history-card.expand.ready'),('History next page','history.next-page.ready'),('Calendar load earlier','calendar.load-earlier.ready'),('Friend profile open','friend-profile.open.ready'),('Friend profile open: long tasks','friend-profile.open.long')]
scroll=[(f'{n}: {l}',f'scroll.{k}.{m}') for n,k in(('Home','Home'),('Training','Training'),('Social','Social'),('Body','Body'),('Own profile','own-profile')) for l,m in(('frames/s','fps'),('worst frame','worst'),('style + layout in the scroll','style+layout'))]
idle=[(f'{n}: main thread busy, %',f'idle.{k}.main-thread-busy') for n,k in(('Home','Home'),('Training','Training'),('Social','Social'),('Body','Body'),('Home, workout live','Home-live-workout'),('Live workout screen','Logger'))]+[(f'{n}: style passes/s',f'idle.{k}.style-recalcs') for n,k in(('Home','Home'),('Social','Social'),('Live workout screen','Logger'))]
def table(items,cols,heads): return '| Metric | '+' | '.join(heads)+' |\n|---'+'|---'*len(cols)+'|\n'+rows(items,cols)
t=open(D+'report.tpl.md').read(); t=t.replace('{{COLD}}',open(D+'coldtext.txt').read().strip())
for k,v in dict(OPEN=table(opening,[R,H,E,H6],['regular 4x','heavy 4x','edge 4x','heavy 6x']),TABS=table(tabs,[R,H,E,H6],['regular 4x','heavy 4x','edge 4x','heavy 6x']),WORKOUT=table(workout+finish,[R,H,R6],['regular 4x','heavy 4x','regular 6x']),SCREENS=table(screens,[R,H],['regular 4x','heavy 4x']),SCROLL=table(scroll,[R,H],['regular 4x','heavy 4x']),IDLE=table(idle,[R,H],['regular 4x','heavy 4x'])).items(): t=t.replace('{{'+k+'}}',v)
open('/tmp/relay-review/r1/b-browser.md','w').write(t); print(len(t.split()),'words')
