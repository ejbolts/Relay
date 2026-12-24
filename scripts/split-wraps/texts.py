import subprocess,sys
h=subprocess.check_output(['git','-C','/home/user/wt/split-wraps','rev-parse','--short','HEAD'],text=True).strip()
wrap,touch=sys.argv[1:3]  # e.g. "13" "34"
p='/tmp/relay-review/pr/split-wraps.md'; s=open(p).read()
s=s.replace("@@BARS@@","- **Weekly volume**, measured at 320 to 440 px with normal and 200% text in the three sample accounts that have a split: the bars are as long as before (142 px at 360), no name or number is cut or touches another, and more sets never draw a shorter bar.")
s=s.replace("@@DAY@@","- The first training day starts 5 px lower than before, and 17 px at 320 px wide, because the split's name and the buttons above Weekly volume are 44 px high now. At 200% text it is up to 27 px at 320 px.")
s=s.replace("it went from about 60 to 13 places with wrapped or cut text, and from 67 to 2 small targets.",f"it went from about 60 to {wrap} places with wrapped or cut text, and from 67 to {touch} small targets.")
assert '@@' not in s; open(p,'w').write(s)
p='/tmp/relay-review/r3/split-wraps.md'; s=open(p).read()
i=s.index('**What the review asked for**')
s=f"""## STATUS (24 Dec, 21:55 UTC): Weekly volume is back to the base layout, head `{h}`
Committed and pushed. The PR text is `/tmp/relay-review/pr/split-wraps.md`. Where the older sections below speak of three muscles across, this one counts.

**Weekly volume**, by the coordinator's decision: two columns, mark, name and number on one line, the bar over the full width below. `splitVolume.css` differs from the base only in the gap in that line (4 instead of 6 px), the name (a second line instead of "…") and the touch area of the "?".
| | 320 | 344 | 360 | 390 | 440 |
| --- | --- | --- | --- | --- | --- |
| Bar, base and new | 122 px | 134 | 142 | 157 | 182 |
| First day against the base | +17 px | +5 | +5 | +5 | +5 |
| The same at 200 % text | +27 px | +15 | +15 | +15 | -35 |

- Rows are 38 px high, as on the base. "Mid / Upper Back" takes two lines at 320 px only.
- The first day was 22 px lower with this card. 17 of them are won back: the name field and "Use this split" with its date stay 44 px to press but reach into the blank space around them (`routines.css`).
- `bars.mjs` (three accounts with a split, five widths, 100 and 200 %, light and dark): no name or number cut or touching, more sets never a shorter bar. A bar shows the share of the muscle's own goal, as on the base.
- `stress.mjs` puts the longest names and "100.5" into the rows: nothing touches; "Lateral neck flexors" beside "100.5" takes three lines at 320.
- Wrapping check, both accounts, six widths: {wrap} places with wrapped or cut text, {touch} touch targets under 44 px.
- **Release bullet** follows "Splits and calendar" and no longer mentions Weekly volume. No conflict with the 44 open pull requests, with D11, or after a squash merge of #702.

"""+s[i:]
open(p,'w').write(s)
