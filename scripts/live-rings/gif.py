import json,subprocess,sys
tag,out=sys.argv[1:3]; d=f'/tmp/relay-review/live-rings/rec-{tag}'
t=json.load(open(d+'/times.json'))
with open(d+'/list.txt','w') as f:
    for i in range(len(t)):
        f.write(f"file '{d}/{i+1:04d}.jpg'\nduration {(t[i+1]-t[i]) if i+1<len(t) else 0.1:.3f}\n")
subprocess.run(['ffmpeg','-v','error','-y','-f','concat','-safe','0','-i',d+'/list.txt','-vf','fps=15,scale=360:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle','-loop','0',out],check=True)
