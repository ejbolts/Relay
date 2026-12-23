import sys; sys.path.insert(0,'/tmp/relay-review/a-ch2')
from replay import client
import uuid,datetime,threading,json
c=client('sample-regular'); d=datetime.date.today().isoformat()
ex=[e for e in c('GET','/api/exercises')[1] if e['kind']=='cardio' and e['name']=='Cycling'][0]
W=lambda:c('GET','/api/workouts')[1]; C=lambda:(lambda r:r['sessions'] if isinstance(r,dict) and 'sessions' in r else r)(c('GET','/api/cardio')[1])
w0,c0=len(W()),len(C()); print('before workouts',w0,'cardio',c0)
sid=str(uuid.uuid4())
body={'client_session_id':sid,'name':f"{ex['name']} cardio",'workout_date':d,'category':'cardio','workout_type_id':None,'notes':None,'duration_minutes':32,'start_time':None,'end_time':None,
 'movements':[{'exercise_id':ex['id'],'notes':'easy ride','machine_photo_ids':[],'machine_settings':[],'sets':[{'reps':None,'weight_kg':None,'duration_seconds':1920,'distance_km':12.4,'calories_kcal':310,'average_heart_rate_bpm':131,'speed_kph':23.2,'steps_per_minute':None,'incline_percent':None,'completed':True}]}]}
a=c('POST','/api/workouts',body); print('first',a[0],a[2],'ms', a[1] if a[0]>=400 else '')
b=c('POST','/api/workouts',body); print('again',b[0],b[2],'ms same id',a[1]['id']==b[1]['id'])
sid2=str(uuid.uuid4()); body2={**body,'client_session_id':sid2}; out=[]
ts=[threading.Thread(target=lambda:out.append(client('sample-regular')('POST','/api/workouts',body2))) for _ in range(4)]
[t.start() for t in ts];[t.join() for t in ts]; print('4 at once',[x[0] for x in out],len({x[1]['id'] for x in out if x[0]<400}))
print('after workouts +',len(W())-w0,'cardio +',len(C())-c0,'(2 expected)')
o=c('POST','/api/cardio',{'session_date':d,'activity_type':'Cycling','duration_minutes':32,'calories_kcal':310,'average_heart_rate_bpm':131,'distance_km':12.4,'average_speed_kph':23.2,'notes':'easy ride','exercise_id':ex['id'],'zone':None,'qualifies_zone2':False}); print('old route',o[0],o[2],'ms')
o2=c('POST','/api/cardio',{'session_date':d,'activity_type':'Cycling','duration_minutes':32,'exercise_id':ex['id']}); 
print('old route sent twice -> cardio +',len(C())-c0)
new=[s for s in C() if s.get('source_workout_id')==a[1]['id']][0]; old=[s for s in C() if s['id']==o[1]['id']][0]
print('differences',{k:(new[k],old[k]) for k in new if new[k]!=old.get(k) and k not in('id','source_workout_id','created_at','updated_at')})
ws={w['id']:w for w in W()}; nw,ow=ws[a[1]['id']],ws[old['source_workout_id']]
def strip(x):
    if isinstance(x,dict): return {k:strip(v) for k,v in x.items() if k not in('id','created_at','updated_at','workout_id','client_session_id','revision')}
    return [strip(i) for i in x] if isinstance(x,list) else x
nw,ow=strip(nw),strip(ow); print('workout differences',{k:(nw[k],ow.get(k)) for k in nw if nw[k]!=ow.get(k)})
for w in {a[1]['id'],*[x[1]['id'] for x in out if x[0]<400],old['source_workout_id'],o2[1]['source_workout_id']}: print('clean',c('DELETE','/api/workouts/'+w)[0],end=' ')
print(); print('end',len(W())-w0,len(C())-c0)
