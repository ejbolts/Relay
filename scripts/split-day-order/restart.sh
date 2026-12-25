p=$(ps -eo pid,args | awk '/uvicorn app.main:app/ && /--port 8411/ && !/awk/ {print $1}' | head -1); kill $p
