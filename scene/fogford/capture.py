"""Capture Fogford in Edge. Run mix.py after --movie to add the scene audio."""
import argparse
import base64
import subprocess
from pathlib import Path

from playwright.sync_api import sync_playwright

out = Path(__file__).resolve().parents[2] / "output" / "fogford"
parser = argparse.ArgumentParser()
parser.add_argument("--movie", action="store_true")
parser.add_argument("--fps", type=int, choices=(30, 60), default=30)
args = parser.parse_args()
url = (out / "fogford.html").as_uri()
errors = []
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="msedge", args=["--enable-gpu"])
    page = browser.new_page(viewport={"width":1920, "height":1080})
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(url+"#capture")
    if errors:
        raise RuntimeError(errors)
    print(page.evaluate("""() => {
      const ext = gl.getExtension("WEBGL_debug_renderer_info");
      return [ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL),basalt.count,porter.count]
    }"""), flush=True)

    def frame(t, fmt="jpeg"):
        raw = page.evaluate("""([t,fmt])=>{
          seek(t);return screenCanvas.toDataURL('image/'+fmt,.97).split(',')[1]
        }""", [t,fmt])
        return base64.b64decode(raw)

    for t in (0,4,8,13,18,20,24,30,39):
        (out / f"gorge-{t}.png").write_bytes(frame(t,"png"))
    # Detail views from the same renderer and fully articulated model.
    for name, side in [("front", 2.55), ("pack", -.47)]:
        data = page.evaluate("""(side)=>{
          seek(38.5);
          const a=face+side, dir=[sin(a),cos(a)], dist=2.5;
          render([x+dist*dir[0],height(x,z)+1.28,z+dist*dir[1]],a,.155,2.25);
          return screenCanvas.toDataURL().split(',')[1]
        }""",side)
        (out / f"{name}.png").write_bytes(base64.b64decode(data))
    subprocess.run(["ffmpeg","-v","error","-y","-i",str(out/"front.png"),
                    "-i",str(out/"pack.png"),"-filter_complex",
                    "[0]crop=840:1080:460:0[a];[1]crop=840:1080:460:0[b];[a][b]hstack",
                    "-frames:v","1",str(out/"portrait.png")],check=True)
    assert page.evaluate("""()=>{
      const [x,z]=course(18);
      return edge(...course(8))>1 && level(z)-height(x,z)>.18 && edge(...course(38))>1;
    }""")
    # Check the complete follow shot against terrain and approximate boulders.
    assert page.evaluate("""()=>{
      for(let i=0;i<=400;i++){
        automatic(i/10);
        const [cx,cy,cz]=camera()[0];
        for(let j=1;j<=30;j++){
          const t=j/30, X=mix(x,cx,t), Z=mix(z,cz,t), Y=mix(height(x,z),cy,t);
          if(height(X,Z)>Y+.06)return false;
          for(const b of hazards){
            if(b.y+b.h>Y+.06 && Math.hypot(X-b.x,Z-b.z)<b.r+.2)return false;
          }
        }
      }
      return true;
    }""")
    if args.movie:
        temp = out / "encoding.mp4"
        with subprocess.Popen([
            "ffmpeg","-y","-v","error","-f","image2pipe","-framerate",str(args.fps),
            "-i","pipe:0","-vf","scale=out_color_matrix=bt709:out_range=tv,format=yuv420p",
            "-color_range","tv",
            "-c:v","libx264","-crf","16","-preset","fast","-colorspace","bt709",
            "-color_primaries","bt709","-color_trc","bt709","-movflags","+faststart",str(temp)
        ],stdin=subprocess.PIPE) as proc:
            for i in range(round(40*args.fps)):
                proc.stdin.write(frame(i/args.fps))
                if i%120==0:
                    print(i,flush=True)
            proc.stdin.close()
            if proc.wait():
                raise RuntimeError("encoding failed")
        temp.replace(out/"picture.mp4")
    assert page.evaluate("gl.getError()")==0
    page.goto("about:blank")
    page.goto(url)
    page.locator("#pause").click()
    assert not page.evaluate("playing")
    page.locator("#audio").click()
    page.wait_for_function("enabled && soundtrack.ctx.state === 'running'")
    px = page.evaluate("[x,z]")
    page.keyboard.down("w")
    page.wait_for_function("([a,b])=>free && Math.hypot(x-a,z-b)>.1",arg=px)
    page.keyboard.up("w")
    page.mouse.move(540,400)
    page.mouse.down()
    initial = page.evaluate("heading")
    page.mouse.move(640,400)
    page.mouse.up()
    assert abs(page.evaluate("heading")-initial)>.2
    page.mouse.wheel(0,-400)
    page.wait_for_function("zoom>1.2")
    page.keyboard.press("r")
    assert page.evaluate("playing && !free && !orbit && time<1")
    page.locator("#audio").click()
    page.wait_for_function("!enabled && soundtrack.ctx.state==='suspended'")
    assert not errors, errors
    print("Controls OK")
    browser.close()
