from pathlib import Path
import json,hashlib
p=Path(__file__).resolve().parent
sha=lambda x:hashlib.sha256((p/x).read_bytes()).hexdigest()
critical=['index.html','app.js','backing.js','chords.js','ear.js','sw.js','beatronome.bundle.css','fix-v0176.css','typography-v0179.css','fix-v01710.css','fix-v022.css','fix-v024.css','fix-v025.css','fix-v029.css','fix-v030.css','fix-v031.css','fix-v032.css','fix-v034.css']
summary='# Beatronome v0.34 — 실행 소스 체크섬\n\n' + '\n'.join(f'- `{f}`: `{sha(f)}`' for f in critical) +'\n\n릴리스 전체 파일 해시는 루트 `BUILD_FINGERPRINTS.json`을 확인하세요.\n'
(p/'PROJECT_HISTORY'/'SOURCE_FINGERPRINTS.md').write_text(summary)
files=sorted(x.relative_to(p).as_posix() for x in p.rglob('*') if x.is_file() and x.name not in ('BUILD_FINGERPRINTS.json','REBUILD_FINGERPRINTS.py') and '__pycache__' not in x.parts and '.git' not in x.parts)
data={'project':'Beatronome','version':'0.34','generatedAt':'2027-01-02','sha256':{s:sha(s) for s in files}}
(p/'BUILD_FINGERPRINTS.json').write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
print('Fingerprinted',len(files),'files')
