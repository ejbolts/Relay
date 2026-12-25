for d in 390x844 360x780 440x956; do for m in nosignal old; do echo "== $d $m"; timeout 60 node walk.mjs 8432 after $d $m 2>&1 | grep -v "^import\|^question\|^picker\|^undo" | cut -c1-260; done; done
echo "== discard"; timeout 60 node walk.mjs 8432 after 390x844 olddiscard 2>&1 | grep "^disc\|WAY\|Error"
for x in "390x844|Hammer Chest Press|" "390x844|Hammer Row A|two" "390x844|Hammer Row B|finish" "360x780|Hammer Incline Press|" "440x956|Hammer Decline Press|"; do IFS='|' read d n m <<< "$x"; echo "== $d $n $m"; NAME="$n" timeout 60 node walk.mjs 8432 after $d $m 2>&1 | grep -v "^import\|^question\|^picker\|^undo" | cut -c1-260; done
echo done
