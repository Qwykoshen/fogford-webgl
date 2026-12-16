"""Capture the full slow walk through WebCodecs, without real-time frame drops."""
import argparse
import base64
from pathlib import Path
import subprocess
import time

from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument("--signal", action="store_true")
parser.add_argument("--movie", action="store_true")
parser.add_argument("--probe", action="store_true")
args = parser.parse_args()
OUT = Path(__file__).resolve().parents[2] / "output" / ("fogford-signal" if args.signal else "fogford-bones")
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="msedge", args=["--enable-gpu"])
    page = browser.new_page(viewport={"width": 1920, "height": 1080})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto((OUT/"stage.html").as_uri()+"#capture")
    assert not errors, errors
    assert page.evaluate("""()=>{
      if(!quiet || duration!==(signal?38:176) || edge(...course(signal?17:100))>-.95)return false;
      // Sample every 200 ms between the boot contact plane and the lens.
      for(let i=0;i<=duration*5;i++){
        automatic(i/5);
        const [cx,cy,cz]=camera()[0];
        const y=height(x,z),r=hypot(cx-x,cz-z);
        const near=hazards.filter(b=>hypot(x-b.x,z-b.z)<r+b.r+.2);
        for(let j=1;j<=30;j++){
          const t=j/30,X=mix(x,cx,t),Z=mix(z,cz,t),Y=mix(y,cy,t)+.06;
          if(height(X,Z)>Y)return false;
          if(near.some(b=>b.y+b.h>Y&&hypot(X-b.x,Z-b.z)<b.r+.2))return false;
        }
      }
      return true;
    }""")
    frames=page.evaluate("duration*60")
    shots=(0,4,7,10,14,17,21,24,28,31,35) if args.signal else (4,12,20,30,49,65,80,92,101,114,133,150,161,172)
    for t in shots:
        data=page.evaluate("""t=>{
            seek(t);return screenCanvas.toDataURL('image/jpeg',.98).split(',')[1]
        }""", t)
        (OUT/f"shot-{t:03d}.jpg").write_bytes(base64.b64decode(data))
    assert page.evaluate("gl.getError()")==0
    if args.movie or args.probe:
        page.evaluate("""async()=>{
          const cfg={codec:"avc1.64002a",avc:{format:"annexb"},width:1920,height:1080,
            framerate:60,bitrate:34000000,hardwareAcceleration:"prefer-hardware",latencyMode:"realtime"};
          if(!(await VideoEncoder.isConfigSupported(cfg)).supported)throw Error("H.264 encoder unavailable");
          let blocks=[],error,last=-1;
          const enc=new VideoEncoder({output(chunk){
            if(chunk.timestamp<=last)error="non-monotonic video";
            last=chunk.timestamp;
            const buf=new Uint8Array(chunk.byteLength);chunk.copyTo(buf);blocks.push(buf);
          },error(e){error=String(e)}});
          enc.configure(cfg);
          window.captureBatch=async (n)=>{
            blocks=[];
            for(let i=n;i<n+120;i++){
              if(error)throw Error(error);
              seek(i/60);
              const frame=new VideoFrame(screenCanvas,{timestamp:Math.round(i*1e6/60)});
              enc.encode(frame,{keyFrame:i===n});frame.close();
              if(enc.encodeQueueSize>=6)await new Promise(r=>enc.addEventListener('dequeue',r,{once:true}));
            }
            await enc.flush();
            if(error||blocks.length!==120)throw Error(error||'missing frame');
            return new Promise(r=>{
              const reader=new FileReader();
              reader.onload=()=>r(reader.result.split(',')[1]);
              reader.readAsDataURL(new Blob(blocks));
            })
          };
        }""")
        starts=range(0,frames,120) if args.movie else [720,840]
        target=OUT/("picture.mp4" if args.movie else "preview.mp4")
        tmp=target.with_suffix(".partial.mp4")
        start=time.monotonic()
        with subprocess.Popen(["ffmpeg","-v","error","-y","-f","h264","-r","60","-i","pipe:0",
                               "-c:v","copy",str(tmp)],stdin=subprocess.PIPE) as proc:
            for n in starts:
                data=page.evaluate("n=>captureBatch(n)",n)
                proc.stdin.write(base64.b64decode(data))
                if n%600==0 or args.probe:
                    print(n+120,round(time.monotonic()-start,2),flush=True)
            proc.stdin.close()
            if proc.wait():
                raise RuntimeError("Video mux failed")
        assert page.evaluate("gl.getError()")==0 and not errors, errors
        tmp.replace(target)
    browser.close()
