"""Exhaustive check of both rounds' rules (SPOILERS)."""
from collections import deque
def bfs(start, moves, win):
    q=deque([start]); d={start:0}; wins=[]
    while q:
        s=q.popleft()
        if win(s): wins.append(d[s]); continue
        for t in moves(s):
            if t not in d: d[t]=d[s]+1; q.append(t)
    return (min(wins) if wins else None), len(d)
# round 1: pasted marks, cut root, paste, water, rig, wet, pulled
def r1(root=3, ban=(), known=None):
    def moves(s):
        P,cut,p,w,rig,wet,won=s
        if p and 'paste' not in ban:
            for m in range(5):
                if m not in P and (known is None or m in known): yield (P|{m},cut,p-1,w,rig,wet,won)
        if root in P and not cut: yield (P,True,p,w,rig,wet,won)
        if 'thread' not in ban:
            for r in ('none','floor','hook'):
                if r!=rig and not(r=='hook' and (wet or 'sack' in ban)): yield (P,cut,p,w,r,wet,won)
        if w and 'water' not in ban and not wet:
            yield (P,cut,p,w-1,rig,True,won or (rig=='hook' and cut))
        if rig=='floor' and 'heat' not in ban: yield (P,cut,p,w,rig,wet,won or cut)
    return bfs((frozenset(),False,2,2,'none',False,False),moves,lambda s:s[-1])
# round 2: starved, moss, frozen, lumps, clay, pulse, won
def r2(ban=(), vein=None):
    def moves(s):
        st,m,fr,l,c,p,won=s
        if m and 'moss' not in ban:
            for v in range(3):
                if vein is None or v==vein: yield (st or v==1,0,fr,l,c,p,won)
        if l and 'lumps' not in ban: yield (st,m,fr or st,l-1,c,p,won)
        if c and 'clay' not in ban: yield (st,m,fr,l,0,p,won or (st and fr))
        if p and 'pulse' not in ban: yield (st,m,fr,l,c,0,won or (st and fr))
    return bfs((False,1,False,2,1,1,False),moves,lambda s:s[-1])
assert r1()[0]>=3 and r2()[0]>=3
assert r1(ban=('heat',))[0] and r1(ban=('sack',))[0]            # two different pulls
assert r1(ban=('paste',))[0] is None and r1(ban=('thread',))[0] is None
assert r1(known=(0,1,2,4))[0] is None                            # wrong marks never work
assert r2(ban=('pulse',))[0] and r2(ban=('clay',))[0]            # two different shatters
for b in (('moss',),('lumps',),('clay','pulse')): assert r2(ban=b)[0] is None
assert r2(vein=0)[0] is None and r2(vein=2)[0] is None
from itertools import combinations
blind=sum(3 in c for c in combinations(range(5),2))/10
print('round1',r1(),'round2',r2(),'| odds of guessing past the computer: r1',blind,'r2',round(1/3,2)); print('ALL CHECKS PASS')
