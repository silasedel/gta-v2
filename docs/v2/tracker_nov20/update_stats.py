# Usage: python3 update_stats.py index.html LINES FILES COMMITS AGENTS "TIME"
import sys, re
p, t, f, c, a, ts = sys.argv[1:]
s = open(p).read()
def put(label, val):
    global s
    s = re.sub(r'(<div class="stat"><b>)[^<]*(</b><span>' + label + r')', lambda m: m.group(1) + val + m.group(2), s)
put('lines of code', f'{int(t):,}')
put('files', f'{int(f):,}')
put('commits since last night', f'{int(c):,}')
put('agents working now', f'{int(a):,}')
s = re.sub(r'Updated Nov \d+, [\d:]+ [AP]M MST', ts, s)
open(p, 'w').write(s)
