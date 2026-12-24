#!/bin/bash
# Copies the before and after pictures into the shared media folder under their agreed names.
cd /tmp/relay-review/picker
for x in "mb before" "ma after"; do set -- $x; for f in $1/*.png; do n=$(basename $f .png); st=$(echo $n | cut -d- -f2); sz=$(echo $n | grep -o '[0-9]*x[0-9]*'); ex=""; case $n in *-dark) ex="-dark";; *-t200) ex="-text200";; esac; [ $st = selected ] && st=two-chosen; cp $f /tmp/relay-review/media/picker/logger-picker-$st-$2$ex-$sz.png; done; done
