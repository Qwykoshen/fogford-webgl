"""Add local music to the long or guided version, never to source files."""
import argparse
import base64
from pathlib import Path
import subprocess
import wave

from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument("mp3", type=Path)
parser.add_argument("--signal", action="store_true")
parser.add_argument("--intro", action="store_true",
                    help="Use the first 38 seconds for a separate guided version.")
parser.add_argument("--soft-steps", action="store_true",
                    help="Render softer material-specific footsteps in a separate intro mix.")
parser.add_argument("--step-db", type=int, default=0,
                    help="Additional footstep gain in dB (-40 to 0). Leaves wind and stream unchanged.")
parser.add_argument("--player-only", action="store_true")
parser.add_argument("--full-player", action="store_true",
                    help="Embed the complete MP3 in the intro HTML. Keep the film at 38 seconds.")
args=parser.parse_args()
if args.full_player and not args.intro:
    parser.error("--full-player requires --signal --intro")
if args.intro and not args.signal:
    parser.error("--intro requires --signal")
if args.soft_steps and not args.intro:
    parser.error("--soft-steps requires --signal --intro")
if not -40 <= args.step_db <= 0 or (args.step_db and not args.soft_steps):
    parser.error("--step-db requires --soft-steps and a gain from -40 to 0 dB")
duration = 38 if args.signal else 176
basename = "signal" if args.signal else "solitude"
stage=Path(__file__).resolve().parents[2]/"output"/("fogford-signal" if args.signal else "fogford-bones")
out=stage
src=(stage/"stage.html").read_text(encoding="utf8")
if args.intro:
    edition = "soft" if args.soft_steps else "intro"
    if args.step_db:
        assert "music?.dataset.stepDb" in src, "Rebuild stage.html before changing step gain"
        edition += str(args.step_db)
    out=stage/edition
    out.mkdir(exist_ok=True)
    basename += "-" + edition
assert "const quiet=true;" in src
assert ("const signal=true;" in src)==args.signal
song = args.mp3
if args.signal and not (args.full_player and args.player_only):
    # The video always uses a sample-accurate excerpt, even for a full-song player.
    song = out/"excerpt.flac"
    subprocess.run(["ffmpeg","-v","error","-xerror","-y","-i",str(args.mp3),
                    "-ss","0" if args.intro else "136","-t",str(duration),"-map","0:a:0","-map_metadata","-1",
                    "-ar","48000","-c:a","flac","-sample_fmt","s32",str(song)],check=True)
if args.signal:
    src=src.replace("WASD 行走 · R 重播", "WASD 行走 · G 路线 · R 重播")
player_song = args.mp3 if args.full_player else song
mime = "audio/mpeg" if player_song == args.mp3 else "audio/flac"
track=base64.b64encode(player_song.read_bytes()).decode("ascii")
src=src.replace("<title>雾谷渡口", "<title>雾谷渡口 · "+("循光" if args.signal else "独行"))
mix_attr=f'data-soft data-step-db="{args.step_db}"' if args.soft_steps else ""
if args.full_player:
    assert "const fullPlayer" in src, "Rebuild stage.html for full playback"
    mix_attr += " data-full-player"
src=src.replace("<script>",f'<audio id="score" {mix_attr} preload="auto" src="data:{mime};base64,{track}"></audio><script>',1)
src=src.replace("</style>","@media(max-width:540px){footer{gap:0;padding:4px}button{font-size:12px;padding:7px 4px}}</style>")
tmp=out/"testing.html"
tmp.write_text(src,encoding="utf8")
with sync_playwright() as pw:
    browser=pw.chromium.launch(channel="msedge",args=["--enable-gpu"])
    page=browser.new_page()
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto(tmp.as_uri())
    page.wait_for_function("music.readyState>=2 && Number.isFinite(music.duration)")
    assert page.evaluate("!playing")
    if args.full_player:
        assert page.evaluate("fullPlayer && music.duration > duration + 6")
    else:
        assert page.evaluate("Math.abs(music.duration-duration)<.13")
    assert page.evaluate("duration")==duration
    if args.soft_steps:
        assert page.evaluate("music.hasAttribute('data-soft') && typeof bootEvents==='function'")
        assert page.evaluate("Number(music.dataset.stepDb)")==args.step_db
    play=page.locator("canvas" if args.full_player else "#pause")
    if args.full_player:
        assert page.locator("footer, input[type=range]").count()==0
        assert "点击启程" in page.locator("#walk-cue").inner_text()
    play.click()
    page.wait_for_function("music.currentTime>.36 && time>.31 && soundtrack.ctx.state==='running'")
    if args.full_player:
        page.wait_for_function("hint.textContent.includes('WASD')")
        page.keyboard.press("?")
        assert page.locator("#key-guide").is_visible()
        page.keyboard.press("Escape")
        assert page.locator("#key-guide").is_hidden()
    play.click()
    assert page.evaluate("music.paused && !playing && Math.abs(music.currentTime-time)<.13")
    page.keyboard.press("h")
    assert not page.evaluate("hudVisible")
    page.keyboard.press("h")
    if args.signal:
        page.keyboard.press("g")
        assert page.evaluate("!guideVisible && hudVisible")
        page.keyboard.press("g")
        assert page.evaluate("guideVisible && hudVisible")
    def toggle_sound():
        if args.full_player:
            page.keyboard.press("m")
        else:
            page.locator("#audio").click()

    toggle_sound()
    page.wait_for_function("music.muted && !enabled && soundtrack.ctx.state==='suspended'")
    page.keyboard.press("r")
    page.wait_for_function("music.currentTime>.1 && time<1 && playing && hudVisible")
    toggle_sound()
    page.wait_for_function("!music.muted && soundtrack.ctx.state==='running'")
    page.evaluate("music.currentTime=signal?17:99.9")
    page.wait_for_function("time>(signal?16:99) && edge(x,z)<-.9")
    page.evaluate("music.currentTime=duration-.25")
    if args.full_player:
        page.wait_for_function("time===duration && clock>duration+.2 && music.volume>.49")
        page.keyboard.press("Space")
        assert page.evaluate("!playing && music.paused && time===duration")
        page.evaluate("music.currentTime=(duration+music.duration)/2")
        play.click()
        page.wait_for_function("clock>(music.duration+duration)/2+.2 && stride===0 && playing")
        page.evaluate("music.currentTime=music.duration-.3")
    page.wait_for_function("!playing && time===duration")
    page.keyboard.press('r')
    pos=page.evaluate("[x,z]")
    page.keyboard.down("w")
    page.wait_for_function("([a,b])=>music.loop && free && Math.hypot(x-a,z-b)>.14",arg=pos)
    page.keyboard.up("w")
    if args.full_player:
        page.evaluate("music.currentTime=music.duration-.3")
        page.wait_for_function("free && playing && music.currentTime<2 && !music.paused")
    page.mouse.move(508,335)
    angle=page.evaluate("heading")
    page.mouse.down()
    page.mouse.move(575,340)
    page.mouse.up()
    assert abs(page.evaluate("heading")-angle)>.1
    assert page.evaluate("playing && !music.paused")
    page.mouse.wheel(0,-630)
    page.wait_for_function("zoom>.87")
    page.keyboard.press("r")
    page.wait_for_function("!music.loop && !free && time<1 && music.currentTime<1 && !orbit")
    assert not errors,errors
    print("Music and player controls OK",flush=True)
    page.goto((stage/"stage.html").as_uri()+"#capture")
    if args.soft_steps:
        events=page.evaluate("""()=>{
          let previous=0, events=[];
          for(let i=0;i<duration*60;i++){
            automatic(i/60);
            bootEvents(previous,e=>events.push({...e,t:i/60}));
            previous=travel;
          }
          return events;
        }""")
        contacts=[e for e in events if e["kind"]=="land"]
        assert len(contacts)==43 and contacts[-1]["t"] < 34
        assert all(a["side"] != b["side"] for a,b in zip(contacts,contacts[1:]))
        assert any(e["gravel"]>.8 and e["wet"]<.1 for e in contacts)
        assert all(any(e["kind"]==k and e["wet"]>.8 for e in events)
                   for k in ("entry","lift","land"))
        assert contacts[0]["gravel"]==contacts[-1]["gravel"]==0
    if not args.player_only:
        pcm=base64.b64decode(page.evaluate("([soft,db])=>filmSound(soft,false,db)",
                                           [args.soft_steps,args.step_db]))
        assert len(pcm)==duration*48000*4
        with wave.open(str(out/"valley.wav"),"wb") as wav:
            wav.setparams((2,2,48000,0,"NONE","not compressed"))
            wav.writeframes(pcm)
    browser.close()
tmp.replace(out/f"{basename}.html")
if not args.player_only:
    movie=out/"mixing.mp4"
    subprocess.run(["ffmpeg","-v","error","-xerror","-y",
        "-i",str(stage/"picture.mp4"),"-i",str(song),"-i",str(out/"valley.wav"),
        "-filter_complex",
        f"[1:a]aresample=48000,asetpts=N/SR/TB,volume={.5 if args.signal else .67},"
        f"afade=t=in:d={2.1 if args.signal else 1.3},afade=t=out:st={duration-4.2}:d=4.2[m];"
        "[2:a][m]amix=inputs=2:duration=first:normalize=0[a]",
        "-map","0:v:0","-map","[a]","-c:v","copy","-c:a","aac","-b:a","320k","-movflags",
        "+faststart",str(movie)],check=True)
    check=subprocess.run(["ffmpeg","-nostats","-v","error","-xerror","-progress","pipe:1",
         "-i",str(movie),"-f","null","-"],capture_output=True,text=True,check=True)
    assert f"frame={duration*60}" in check.stdout.splitlines() and "progress=end" in check.stdout
    movie.replace(out/f"{basename}.mp4")
