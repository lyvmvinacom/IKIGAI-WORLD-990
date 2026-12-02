"""Build the reviewed lesson with Open JTalk, Mei and NIT ATR503 M001.

Usage: python build-devoicing-audio.py --content CONTENT_JSON --male-voice PATH
Requires pyopenjtalk-plus, numpy and ffmpeg. The content JSON is exported from
listening/devoicing/data.mjs, the single source for script and marking.
"""
import argparse
import json
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
import wave
import numpy as np
import pyopenjtalk

parser=argparse.ArgumentParser()
parser.add_argument('--content',required=True)
parser.add_argument('--male-voice',required=True)
args=parser.parse_args()
root=Path(__file__).resolve().parents[1]
out=root/'listening/devoicing/audio'
out.mkdir(parents=True,exist_ok=True)
data=json.loads(Path(args.content).read_text())
female=pyopenjtalk.HTSEngine(pyopenjtalk.DEFAULT_HTS_VOICE)
male=pyopenjtalk.HTSEngine(str(Path(args.male_voice).resolve()).encode())
SR=48000
cache={}
def speech(text,voice='F',clear=False):
    key=(text,voice,clear)
    if key in cache:return cache[key]
    labels=pyopenjtalk.extract_fullcontext(text,predict_nani=False)
    if clear:
        # Change the phone identities consistently in the quinphone contexts.
        labels=[re.sub(r'\b[IU]\b',lambda m:m[0].lower(),s.split('/')[0])+'/'+s.split('/',1)[1] for s in labels]
    engine=female if voice=='F' else male
    engine.set_speed(1.0)
    x=engine.synthesize(labels).astype(np.float64)/32768
    sr=engine.get_sampling_frequency()
    if sr!=SR:x=np.interp(np.arange(round(len(x)*SR/sr))*sr/SR,np.arange(len(x)),x)
    active=np.flatnonzero(np.abs(x)>.001)
    if len(active):x=x[max(0,active[0]-round(.04*SR)):min(len(x),active[-1]+round(.06*SR))]
    peak=float(np.max(np.abs(x)))
    if peak:x=x/peak*.8
    phonemes=[re.search(r'-(.*?)\+',s)[1] for s in labels]
    cache[key]=(x,phonemes)
    return x,phonemes
def silence(seconds):return np.zeros(round(SR*seconds))
def mp3(name,x):
    with tempfile.TemporaryDirectory() as tmp:
        wav=Path(tmp)/'source.wav'
        with wave.open(str(wav),'wb') as f:
            f.setnchannels(1);f.setsampwidth(2);f.setframerate(SR)
            f.writeframes((np.clip(x,-1,1)*32767).astype('<i2').tobytes())
        subprocess.run(['ffmpeg','-y','-loglevel','error','-i',str(wav),'-ar','24000','-ac','1','-codec:a','libmp3lame','-b:a','64k',str(out/name)],check=True)
manifest={'lesson':'ikigai-devoicing-01','sampleRate':SR,'pauses':{'afterNumber':1,'beforeDialogue':3,'afterDialogue':10},'demos':[],'questions':[]}
for i,d in enumerate(data['demos']):
    row={'word':d['word']}
    for mode in ['clear','natural']:
        x,phones=speech(d['text'],clear=mode=='clear')
        mp3(f'demo-{i}-{mode}.mp3',x)
        row[mode]=phones
    assert not any(p in ['I','U'] for p in row['clear'])
    assert any(p in ['I','U'] for p in row['natural']),row
    manifest['demos'].append(row)
all_questions=[]
for q in data['questions']:
    number,_=speech(f"{q['number']}番。")
    prompt,prompt_phones=speech(q['ttsPrompt'])
    turns=[];phones=[]
    for t in q['turns']:
        x,ph=speech(t['tts'],'F' if t['role']=='A' else 'M')
        turns.append(x);phones.append({'role':t['role'],'text':t['tts'],'phones':ph})
    dialogue=np.concatenate([part for i,t in enumerate(turns) for part in ([silence(.35),t] if i else [t])])
    prompt_start=len(number)/SR+1
    dialogue_start=prompt_start+len(prompt)/SR+3
    speech_end=dialogue_start+len(dialogue)/SR
    full=np.concatenate([number,silence(1),prompt,silence(3),dialogue,silence(10)])
    assert any(p in ['I','U'] for t in phones for p in t['phones']),q['id']
    mp3(f"q{q['number']:02}.mp3",full)
    mp3(f"q{q['number']:02}-dialogue.mp3",dialogue)
    manifest['questions'].append({'id':q['id'],'number':q['number'],'promptStart':round(prompt_start,4),'promptEnd':round(prompt_start+len(prompt)/SR,4),'dialogueStart':round(dialogue_start,4),'speechEnd':round(speech_end,4),'duration':round(len(full)/SR,4),'segments':phones})
    all_questions.append(full)
mp3('lesson-01.mp3',np.concatenate(all_questions))
(out/'manifest.json').write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+'\n')
shutil.copyfile(Path(pyopenjtalk.DEFAULT_HTS_VOICE.decode()).parent/'LICENSE_mei_normal.htsvoice',out/'LICENSE-Mei.txt')
male_license=Path(args.male_voice).parent/'COPYING'
shutil.copyfile(male_license,out/'LICENSE-NIT-ATR503.txt')
print(json.dumps({'questions':len(all_questions),'duration':sum(len(x)/SR for x in all_questions),'files':len(list(out.glob('*.mp3'))),'bytes':sum(p.stat().st_size for p in out.glob('*.mp3'))}))
