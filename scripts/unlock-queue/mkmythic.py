import sys
from api import *
r=R(int(sys.argv[1]),'sample-regular'); r.workout(dt.date.today(),[('Back Squat',145,3,1)],name='Heavy single'); print(r.unlocks())
