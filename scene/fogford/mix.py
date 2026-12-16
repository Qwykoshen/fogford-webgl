"""Render the Web Audio performance and multiplex it with the captured video."""
import argparse
import base64
from pathlib import Path
import subprocess
import wave

from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser()
parser.add_argument("--audio-only", action="store_true")
args = parser.parse_args()
out = Path(__file__).resolve().parents[2] / "output" / "fogford"
url = (out / "fogford.html").as_uri()
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel="msedge", args=["--enable-gpu"])
    page = browser.new_page()
    page.goto(url+"#capture")
    pcm = base64.b64decode(page.evaluate("filmSound()"))
    assert len(pcm) == 48000 * 4 * 40
    browser.close()
with wave.open(str(out/"weather.wav"), "wb") as wav:
    wav.setnchannels(2)
    wav.setsampwidth(2)
    wav.setframerate(48000)
    wav.writeframes(pcm)
if not args.audio_only:
    tmp = out / "mixing.mp4"
    subprocess.run(["ffmpeg","-v","error","-xerror","-y","-i",str(out/"picture.mp4"),
                    "-i",str(out/"weather.wav"),"-c:v","copy","-c:a","aac","-b:a","256k",
                    "-af","volume=6dB","-movflags","+faststart",str(tmp)],check=True)
    subprocess.run(["ffmpeg","-v","error","-xerror","-i",str(tmp),"-f","null","-"],check=True)
    tmp.replace(out / "fogford.mp4")
