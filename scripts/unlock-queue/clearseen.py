import sys
from api import *
r=R(int(sys.argv[1]),sys.argv[2]); u=r.get('/profile/unlocks')['unlocks']
r.s.post(r.b+'/profile/unlocks/seen',json=dict(borders=[x['key'] for x in u if x['kind']=='border'],badges=[x['key'] for x in u if x['kind']=='badge'])).raise_for_status(); print(len(u),'cleared')
