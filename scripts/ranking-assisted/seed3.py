"""≈ and pounds: two machines, normalised to the first, and the account switched to pounds."""
import sys, io; from api import *
from PIL import Image
c = client(sys.argv[1], 'sample-regular')
ex = exercise(c, 'Assisted Pull-up', 'Machine')
def photo(cap, col):
    b = io.BytesIO(); Image.new('RGB', (64, 48), col).save(b, format='JPEG')
    r = c.post(f'/exercises/{ex}/machine-photos', data={'caption': cap}, files={'file': ('m.jpg', b.getvalue(), 'image/jpeg')}); assert r.status_code == 201, r.text; return r.json()['id']
home, travel = photo('Home', '#e86f35'), photo('Travel', '#293d6b')
r = c.post('/workouts', json={'name': 'Travel', 'workout_date': '2026-12-18', 'category': 'pull', 'movements': [{'exercise_id': ex, 'machine_photo_ids': [travel], 'sets': [{'weight_kg': 52.5, 'reps': 9}]}]}); assert r.status_code == 201
r = c.put(f'/exercises/{ex}/weight-mapping', json={'enabled': True, 'reference_machine_id': home, 'machines': [{'id': travel, 'machine_kg': 100, 'reference_kg': 55}]}); assert r.status_code == 200, r.text
p = c.get('/training-preferences').json(); p['preferred_weight_unit'] = 'lb'; print(c.put('/training-preferences', json=p).status_code)
print(ranking(c, ex))
