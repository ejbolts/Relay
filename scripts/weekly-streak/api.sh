# api.sh <port> <account> <method> <path> [json]
c=$(mktemp); curl -s -m 60 -c $c -H 'content-type: application/json' -d "{\"username\":\"$2\",\"password\":\"sample-data-only-1\"}" http://127.0.0.1:$1/api/auth/login -o /dev/null
curl -s -m 60 -b $c -X $3 -H 'content-type: application/json' ${5:+-d "$5"} "http://127.0.0.1:$1$4"; rm -f $c
