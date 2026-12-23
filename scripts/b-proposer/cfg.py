from inproc import *
from app.training_blocks import training_blocks
from app.tracker_schemas import *
db=SessionLocal()
for n in ("sample-heavy","sample-regular","sample-edge"):
    u=user(db,n); c=training_blocks(db,u.id); print(n, c.model_dump() if hasattr(c,'model_dump') else c)
    print([ (s.key, len(s.value)) for s in db.scalars(select(UserSetting).where(UserSetting.user_id==u.id))])
