import os, sys
D='/tmp/relay-review/rest-rewards/holders/'+os.environ.get('SIM_DATA','data')
os.makedirs(D,exist_ok=True)
for k in [k for k in os.environ if k.startswith('GYM_')]: del os.environ[k]
os.environ.update(GYM_DATA_DIR=D,GYM_DATABASE_PATH=D+'/relay.db',GYM_SEED_SAMPLE_DATA='false',GYM_WEB_PUSH_VAPID_PRIVATE_KEY_PATH=D+'/vapid.pem')
sys.path.insert(0,os.environ['SIM_BACKEND']); sys.dont_write_bytecode=True
import logging; logging.disable(logging.INFO)
