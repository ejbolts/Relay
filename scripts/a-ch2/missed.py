import sys; sys.path.insert(0,'/tmp/relay-review/a-ch2')
from replay import client
import datetime,uuid
c=client('sample-regular'); d=datetime.date.today().isoformat()
S=lambda:c('GET','/api/training-split?on_date='+d)[1]
s=S(); steps=[x['workout_type_id'] for x in s['steps']]; f=lambda s:(s['next_step'],steps[s['next_step']],s['next_date'],[(m['workout_date'][5:],m['workout_type_id']) for m in s['missed_days'] if m['workout_date']>='2026-12-08'])
print('steps',steps); print('before',f(s))
ex=[e for e in c('GET','/api/exercises')[1] if e['name']=='Back Squat'][0]
day='2026-12-21'
def body(dur,st=None,en=None): return {'client_session_id':str(uuid.uuid4()),'name':'Upper','workout_date':day,'category':'upper','notes':None,'duration_minutes':dur,'start_time':st,'end_time':en,'movements':[{'exercise_id':ex['id'],'notes':None,'sets':[{'reps':8,'weight_kg':80,'completed':True}]}]}
r=c('POST','/api/workouts',body(None)); print('no duration',r[0],r[1].get('duration_minutes') if r[0]<400 else r[1])
print('after logging Upper on 21 Dec',f(S()))
print(c('DELETE','/api/workouts/'+r[1]['id'])[0], 'restored', f(S())==f(s))
