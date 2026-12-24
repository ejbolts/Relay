#!/bin/bash
# gif.sh name out.gif
cd /tmp/relay-review/picker/gif-$1; ffmpeg -y -v error -f concat -safe 0 -i list.txt -vf "fps=12,scale=360:-2:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle" -loop 0 $2; ls -la $2
