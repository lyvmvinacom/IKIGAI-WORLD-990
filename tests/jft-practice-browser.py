import threading, http.server, functools, pathlib, base64, struct, zlib
from playwright.sync_api import sync_playwright, expect
root=pathlib.Path(__file__).resolve().parents[1]
def image(width,height):
    def chunk(kind,data):
        return struct.pack('!I',len(data))+kind+data+struct.pack('!I',zlib.crc32(kind+data)&0xffffffff)
    data=(b'\x00'+bytes([100,180,200])*width)*height
    png=b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('!2I5B',width,height,8,2,0,0,0))+chunk(b'IDAT',zlib.compress(data))+chunk(b'IEND',b'')
    return 'data:image/png;base64,'+base64.b64encode(png).decode()
picture,poster=image(600,400),image(360,600)
fixture=root/'jft-practice-browser-fixture.html'
fixture.write_text("""<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><link rel="stylesheet" href="jft-a2/world.css"><style>body{margin:0}#game{position:absolute;inset:0}#host{flex:1;min-height:0;overflow:auto;container:jft / inline-size}[hidden]{display:none!important}@media(orientation:portrait){#game{inset:auto;left:50%;top:50%;width:100vh;height:100vw;transform:translate(-50%,-50%) rotate(90deg)}}</style><div id=game><section class="world-jft-panel"><header class="world-jft-bar"><strong>IKIGAI WORLD · PHÒNG JFT A2</strong><button id=back>← Về phòng JFT</button></header><div id=host></div></section></div><script type=module>
import {mountJftPractice} from './jft-a2/app.js';
import {demo} from './jft-a2/demo.js';
demo.questions[0].figure='PICTURE';
demo.questions[6].figure='POSTER';
const controller=new AbortController();
document.getElementById('back').onclick=()=>controller.abort();
await mountJftPractice(document.getElementById('host'),{signal:controller.signal});
</script>""".replace('PICTURE',picture).replace('POSTER',poster))
server=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(http.server.SimpleHTTPRequestHandler,directory=str(root)))
threading.Thread(target=server.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{server.server_port}/{fixture.name}'
def check(browser,name,width,height):
    context=browser.new_context(viewport={'width':width,'height':height})
    page=context.new_page()
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto(url)
    page.locator('#hero-start').click()
    page.locator('#practice-mode').click()
    expect(page.locator('main.practice')).to_be_visible()
    compact=name!='desktop'
    if compact:
        expect(page.locator('.practice-compact')).to_be_visible()
        print('practice geometry',name,page.locator('main').evaluate('(e)=>({main:[e.clientHeight,e.scrollHeight],body:[e.querySelector(".practice-question-body").clientHeight,e.querySelector(".practice-question-body").scrollHeight],image:e.querySelector(".figure img").getBoundingClientRect().toJSON()})'),flush=True)
        page.screenshot(path=f'/tmp/jft-browser-practice-{name}-initial.png')
        assert page.locator('#palette').get_attribute('open') is None
        assert page.locator('.world-jft-bar').evaluate('(e)=>e.offsetHeight') <= 28
        assert page.locator('main').evaluate('(e)=>e.scrollHeight<=e.clientHeight+2'), 'practice main must fit the canvas'
        assert page.locator('.practice-question-body').evaluate('(e)=>e.scrollHeight<=e.clientHeight+2'), 'picture question and choices should fit together'
        assert page.locator('.figure').evaluate('(e)=>e.offsetLeft') < page.locator('.practice-picture-details').evaluate('(e)=>e.offsetLeft')
        assert page.locator('.choice').first.evaluate('(e)=>e.offsetHeight') <= 44
        assert page.locator('.q-bottom').evaluate('(e)=>e.offsetTop+e.offsetHeight<=e.parentElement.clientHeight+1'), 'navigation must stay inside question'
        page.screenshot(path=f'/tmp/jft-browser-practice-{name}-picture.png')
    else:
        expect(page.locator('.practice-question-body')).to_have_count(0)
        expect(page.locator('.jft-practice-compact')).to_have_count(0)
    # Wide pictures fill the available left frame, without cropping or distortion.
    if compact:
        assert page.locator('.figure').evaluate('(e)=>Math.abs(e.clientHeight-e.parentElement.clientHeight)<=6')
        assert page.locator('.figure img').evaluate('(e)=>e.clientHeight>140&&getComputedStyle(e).objectFit==="contain"')
    page.locator('[data-figure]').click()
    expect(page.locator('.practice-image-viewer')).to_be_visible()
    assert not page.locator('#dialog').evaluate('(e)=>e.open'), 'practice zoom must stay out of the native top layer'
    assert page.locator('#main').evaluate('(e)=>e.inert')
    assert page.locator('.practice-image-viewer').evaluate('(e)=>Math.abs(e.offsetWidth-e.getRootNode().host.clientWidth)<=1&&Math.abs(e.offsetHeight-e.getRootNode().host.clientHeight)<=1')
    # A rotated game must rotate both the overlay and its image, keeping their axes aligned.
    assert page.locator('.zoom-image').evaluate('(e)=>{const a=e.getBoundingClientRect(),h=e.getRootNode().host.getBoundingClientRect();return (a.width>a.height)===(h.width>h.height)}')
    assert page.locator('.zoom-image').evaluate('(e)=>{const s=e.parentElement;return Math.abs(e.clientWidth-s.clientWidth)<=1&&Math.abs(e.clientHeight-s.clientHeight)<=1&&getComputedStyle(e).objectFit==="contain"}')
    page.screenshot(path=f'/tmp/jft-browser-practice-{name}-zoom.png')
    page.keyboard.press('Escape')
    expect(page.locator('.practice-image-viewer')).to_have_count(0)
    assert not page.locator('#main').evaluate('(e)=>e.inert')
    assert page.locator('[data-figure]').evaluate('(e)=>e.getRootNode().activeElement===e')
    if compact:
        page.set_viewport_size({'width':1280,'height':800})
        expect(page.locator('.practice-question-body')).to_have_count(0)
        assert page.locator('.figure').evaluate('(e)=>e.previousElementSibling.matches(".prompt,.instruction")&&e.nextElementSibling.matches(".choices")')
        page.set_viewport_size({'width':width,'height':height})
        expect(page.locator('.practice-picture-details')).to_have_count(1)
    page.locator('[data-answer="0"]').click()
    page.locator('#next').click()
    page.locator('#previous').click()
    expect(page.locator('[data-answer="0"]')).to_have_attribute('aria-pressed','true')
    def jump(index):
        page.locator('#palette').evaluate('(e)=>e.open=true')
        page.locator(f'[data-jump="{index}"]').click()
    jump(4)
    print('listening geometry',name,page.locator('.practice-question-body').evaluate('(e)=>[e.clientHeight,e.scrollHeight]') if compact else [],flush=True)
    expect(page.locator('#play')).to_be_visible()
    if compact:
        assert page.locator('#palette').get_attribute('open') is None
        assert page.locator('.practice-question-body').evaluate('(e)=>e.scrollHeight<=e.clientHeight+2'), 'listening controls and choices should fit'
    jump(6)
    print('poster geometry',name,page.locator('.practice-question-body').evaluate('(e)=>[e.clientHeight,e.scrollHeight]') if compact else [],flush=True)
    page.screenshot(path=f'/tmp/jft-browser-practice-{name}-poster-check.png')
    expect(page.locator('[data-figure]')).to_be_visible()
    if compact:
        assert page.locator('.practice-question-body').evaluate('(e)=>e.scrollHeight<=e.clientHeight+2'), 'poster and choices should fit'
        page.screenshot(path=f'/tmp/jft-browser-practice-{name}-poster.png')
    page.locator('[data-figure]').click()
    expect(page.locator('.zoom-image')).to_be_visible()
    page.locator('#dismiss').click()
    jump(7)
    expect(page.locator('#q-heading')).to_contain_text('Câu 8')
    if compact:
        assert page.locator('.practice-question-body').evaluate('(e)=>e.scrollWidth<=e.clientWidth+2'), 'reading must not overflow horizontally'
        page.set_viewport_size({'width':1280,'height':800})
        expect(page.locator('.practice-compact')).to_have_count(0)
        expect(page.locator('.practice-question-body')).to_have_count(0)
        assert page.locator('.world-jft-bar').evaluate('(e)=>e.offsetHeight') > 28
        page.set_viewport_size({'width':width,'height':height})
        expect(page.locator('.practice-compact')).to_be_visible()
        expect(page.locator('.practice-question-body')).to_have_count(1)
    jump(0)
    expect(page.locator('[data-answer="0"]')).to_have_attribute('aria-pressed','true')
    page.locator('#leave').click()
    expect(page.locator('.practice-compact')).to_have_count(0)
    expect(page.locator('.jft-practice-compact')).to_have_count(0)
    assert page.locator('.world-jft-bar').evaluate('(e)=>e.offsetHeight') > 28
    page.locator('#hero-start').click()
    expect(page.locator('#q-heading')).to_contain_text('Câu 1')
    page.locator('[data-figure]').click()
    page.locator('#back').click()
    expect(page.locator('#main')).to_have_count(0)
    expect(page.locator('.jft-practice-image-open')).to_have_count(0)
    expect(page.locator('.jft-practice-compact')).to_have_count(0)
    assert not errors,errors
    print(f'PASS practice {name}: compact controls, picture/listening/poster fit, fixed navigation, zoom, answers, resize, cleanup',flush=True)
    context.close()
try:
    with sync_playwright() as p:
        for engine,name,w,h in [(p.chromium,'desktop',1280,800),(p.webkit,'landscape',844,390),(p.webkit,'rotated',390,844),(p.webkit,'short',667,320)]:
            browser=engine.launch()
            check(browser,name,w,h)
            browser.close()
finally:
    server.shutdown()
    fixture.unlink(missing_ok=True)
