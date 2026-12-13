#!/usr/bin/env python3
"""Baut aus den Kurzfassungen (*.txt) die mitgelieferten Fragensätze tower/sets/<id>.json.
Kurzformat:  =id|Titel   #Stufe   Frage|richtig|falsch|...   ?Tipp   #=id/n Titel (Stufe n aus anderem Satz)"""
import re,json,glob,os,sys
here=os.path.dirname(os.path.abspath(__file__));out=os.path.join(here,'..','tower','sets');os.makedirs(out,exist_ok=True)
sets={};order=[];cur=None;err=[]
for f in sorted(glob.glob(os.path.join(here,'*.txt'))):
    for n,raw in enumerate(open(f,encoding='utf-8').read().split('\n'),1):
        t=raw.strip();w=f'{os.path.basename(f)}:{n}'
        if not t:continue
        m=re.match(r'^=([a-z0-9]+)\|([^|]+)$',t)
        if m:cur={'id':m.group(1),'titel':m.group(2),'levels':[]};sets[cur['id']]=cur;order.append(cur['id']);continue
        if t.startswith('#='):
            ref,title=t[2:].split(' ',1);cur['levels'].append({'ref':ref,'t':title});continue
        if t.startswith('#'):
            b=t[1:].startswith('Endgegner');cur['levels'].append({'t':re.sub(r'^Endgegner:?\s*','',t[1:]),'boss':1 if b else 0,'q':[]});continue
        if t.startswith('?'):cur['levels'][-1]['q'][-1]['h']=t[1:].strip();continue
        p=[x.strip() for x in t.split('|')]
        if len(p)<3 or len(p)>7:err.append(f'{w}: {len(p)-1} Antworten');continue
        if len(set(p[1:]))<len(p)-1:err.append(f'{w}: doppelte Antwort')
        if len(p[0])>160:err.append(f'{w}: Frage zu lang')
        for a in p[1:]:
            if len(a)>60:err.append(f'{w}: Antwort zu lang ({len(a)}): {a}')
        cur['levels'][-1]['q'].append({'q':p[0],'a':p[1:],'h':''})
for s in sets.values():
    for i,l in enumerate(s['levels']):
        if 'ref' in l:
            sid,k=l['ref'].split('/');src=sets[sid]['levels'][int(k)-1];s['levels'][i]={'t':l['t'],'boss':0,'q':src['q']}
    if len(s['levels'])>5:err.append(s['id']+': mehr als 5 Stufen')
    for l in s['levels']:
        if len(l['q'])<10:err.append(f"{s['id']} / {l['t']}: nur {len(l['q'])} Fragen")
        if len(l['t'])>40:err.append(f"{s['id']}: Stufentitel zu lang: {l['t']}")
        qs=[q['q'] for q in l['q']]
        for q in set(qs):
            if qs.count(q)>1:err.append(f"{s['id']} / {l['t']}: Frage doppelt: {q}")
if err:print('\n'.join(err));sys.exit(1)
for f in glob.glob(os.path.join(out,'*.json')):os.remove(f)
tot=0
for sid in order:
    s=sets[sid]
    s['src']='\n\n'.join('# '+('Endgegner: ' if l['boss'] else '')+l['t']+'\n\n'+'\n\n'.join(q['q']+'\n* '+q['a'][0]+'\n'+'\n'.join('- '+a for a in q['a'][1:])+('\n? '+q['h'] if q['h'] else '') for q in l['q']) for l in s['levels'])
    json.dump(s,open(os.path.join(out,sid+'.json'),'w',encoding='utf-8'),ensure_ascii=False)
    n=sum(len(l['q']) for l in s['levels']);tot+=n
    print(f"{sid:11} {s['titel']:50} "+' · '.join(f"{l['t']} ({len(l['q'])})" for l in s['levels']))
print(len(order),'Sätze,',tot,'Fragen')
