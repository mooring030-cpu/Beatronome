"""v0.20 practice tab UI/UX check (Chromium, stubbed YouTube API, real local WAV).

MY FILE: no blank gap under the file name, compact recent-files line, VOLUME card
(music -/+/mute/slider + click row) placed right after the play controls.
YouTube: LOOP drawer stays above the player (earlier user request), starts closed on
phones when no loop is set and open on wide layouts, remembers the user's choice;
loop time fields have one border. Click rows in both cards and the Sound tab stay in
sync. Layout at 320/390/768/1366 px: no overflow, >=34 px targets.
"""
import math, struct, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright
import QA_V019_YT_VOLUME as YT

ROOT = Path(__file__).resolve().parent

def wav(seconds=6):
    p = Path(tempfile.mkdtemp()) / 'Practice Song.wav'; n = 22050 * seconds
    with open(p, 'wb') as f:
        f.write(b'RIFF' + struct.pack('<I', 36 + n * 2) + b'WAVEfmt ' + struct.pack('<IHHIIHH', 16, 1, 1, 22050, 44100, 2, 16) + b'data' + struct.pack('<I', n * 2))
        f.write(b''.join(struct.pack('<h', int(8000 * math.sin(i / 7))) for i in range(n)))
    return p

def ev(pg, js): return pg.evaluate(js)

def open_local(pg, path):
    ev(pg, "document.getElementById('backingSourceTabs').querySelector('[data-source=local]').click()")
    pg.set_input_files('#backingFile', str(path)); pg.wait_for_timeout(900)

def main():
    song = wav(); passed = 0
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True, args=['--no-sandbox', '--disable-dev-shm-usage'])
        for width in (320, 390, 768, 1366):
            ctx, pg, errs = YT.open_youtube(b, width)
            # YouTube pane
            assert ev(pg, "document.getElementById('youtubeLoopDrawer').compareDocumentPosition(document.getElementById('youtubePlayerWrap'))&4"), 'LOOP above player'
            is_open = ev(pg, "document.getElementById('youtubeLoopDrawer').open")
            assert is_open == (width >= 660), ('LOOP drawer default', width, is_open)
            bw = ev(pg, "getComputedStyle(document.getElementById('youtubeLoopStartSeconds')).borderTopWidth")
            assert bw == '0px', ('loop input double border', bw)
            pg.locator('#backingTrackCard').screenshot(path=str(ROOT / f'QA_v020_PRACTICE_YT_{width}.png'))
            # MY FILE pane
            open_local(pg, song)
            copy_h = ev(pg, "document.querySelector('.backing-file-copy').getBoundingClientRect().height")
            assert copy_h < 90, ('blank gap under file name', width, copy_h)
            rec_h = ev(pg, "document.getElementById('backingRecent').getBoundingClientRect().height")
            assert 0 < rec_h <= 44, ('recent files compact line', width, rec_h)
            order = ev(pg, """(()=>{const t=document.querySelector('.local-combined-toolbar'),v=document.getElementById('localVolumeCard'),s=document.querySelector('.backing-sync-control');
                return !!(t.compareDocumentPosition(v)&4)&&!!(v.compareDocumentPosition(s)&4);})()""")
            assert order, 'VOLUME card right after play controls'
            rows = ev(pg, "[...document.querySelectorAll('#localVolumeCard .yt-vol-row')].map(r=>r.scrollWidth<=r.clientWidth+1)")
            assert all(rows), ('volume row overflow', width)
            sizes = ev(pg, "['backingVolumeMinus','backingVolumePlus','backingMuteToggle','localClickVolumeMinus','localClickVolumePlus'].map(id=>{const r=document.getElementById(id).getBoundingClientRect();return Math.min(r.width,r.height)})")
            assert min(sizes) >= 34, ('touch targets', width, sizes)
            slider = ev(pg, "document.getElementById('backingVolume').getBoundingClientRect().width")
            assert slider >= 120, ('music slider width', width, slider)
            assert ev(pg, 'document.documentElement.scrollWidth<=innerWidth'), ('page overflow', width)
            assert not errs, errs
            pg.locator('#backingTrackCard').screenshot(path=str(ROOT / f'QA_v020_PRACTICE_LOCAL_{width}.png'))
            ctx.close(); passed += 1
        # Behaviour at phone width.
        ctx, pg, errs = YT.open_youtube(b, 390)
        store = "JSON.parse(localStorage.getItem('beatronome-backing-v1'))"
        pg.click('#youtubeLoopDrawer > summary')
        assert ev(pg, f"{store}.youtube.loopDrawerOpen") is True, 'drawer choice remembered'
        open_local(pg, song)
        v0 = ev(pg, f"{store}.volume")
        pg.click('#backingVolumePlus'); assert ev(pg, f"{store}.volume") == min(100, v0 + 5)
        pg.click('#backingVolumeMinus'); pg.click('#backingVolumeMinus'); assert ev(pg, f"{store}.volume") == min(100, v0 + 5) - 10
        pg.click('#backingMuteToggle')
        assert ev(pg, f"{store}.localMuted") is True and ev(pg, "document.getElementById('backingVolumeValue').textContent") == '음소거'
        ev(pg, "(()=>{const r=document.getElementById('backingVolume');r.value='30';r.dispatchEvent(new Event('input',{bubbles:true}));})()")
        assert ev(pg, f"{store}.volume") == 30 and ev(pg, f"{store}.localMuted") is False, 'slider sets level and un-mutes'
        passed += 1
        # Click level: MY FILE row -> API -> YouTube row + Sound tab.
        pg.click('#localClickVolumePlus'); c = ev(pg, 'window.BeatronomeAPI.getClickVolume()')
        assert ev(pg, "document.getElementById('youtubeClickVolume').value") == str(c)
        assert ev(pg, "document.getElementById('volume').value") == str(c)
        assert ev(pg, "document.getElementById('localClickVolumeOut').textContent") == f'{c}%'
        ev(pg, "(()=>{const r=document.getElementById('volume');r.value='55';r.dispatchEvent(new Event('input',{bubbles:true}));})()")
        assert ev(pg, "document.getElementById('localClickVolumeOut').textContent") == '55%'
        assert not errs, errs
        ctx.close(); passed += 1
        b.close()
    print(f'QA_V020_PRACTICE_UI: {passed}/{passed} PASS (4 widths MY FILE+YouTube layout, MY FILE volume/mute, click rows sync)')

if __name__ == '__main__':
    main()
