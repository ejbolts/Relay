for n in 1 2 3; do for d in /home/user/Relay/mobile /home/user/wt/back-off/mobile; do
  cd $d; echo "== $n $d"; taskset -c 2,3 npx jest -w 1 src/features/workout/swapMachine.test.tsx -t 'swaps onto the machine chosen in Browse all' 2>&1 | grep -E "✓|✕|^Tests|TypeError|\([0-9.]+ s\)|ms\)"
done; done
