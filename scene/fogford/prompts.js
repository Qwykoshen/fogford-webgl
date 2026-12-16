// Live-only game hints. The film records only the WebGL canvas.
const hint = document.createElement("div"),
  keyGuide = document.createElement("aside");
const moveKeys = "<kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>";
let currentCue,
  muteUntil = 0;

function initHints() {
  ui.remove();
  hint.id = "walk-cue";
  hint.className = keyGuide.className = "field-hud";
  hint.setAttribute("aria-live", "polite");
  keyGuide.id = "key-guide";
  keyGuide.hidden = true;
  keyGuide.setAttribute("aria-label", "操作说明");
  keyGuide.innerHTML = [
    [moveKeys, "自由行走"],
    ["拖动 / 滚轮", "环视 / 缩放"],
    ["单击 / 空格", "暂停或继续"],
    ["<kbd>R</kbd>", "重播跟拍"],
    ["<kbd>M</kbd>", "声音开关"],
    ["<kbd>G</kbd>", "路线开关"],
    ["<kbd>H</kbd>", "界面开关"],
    ["<kbd>?</kbd>", "收起说明"],
  ]
    .map(([keys, label]) => "<div><b>" + keys + "</b>" + label + "</div>")
    .join("");
  document.body.append(hint, keyGuide);
  screenCanvas.tabIndex = 0;
  screenCanvas.setAttribute("role", "button");
  screenCanvas.setAttribute("aria-label", "单击或按空格播放或暂停。WASD 行走，按问号查看操作。");
  screenCanvas.onkeydown = (e) => {
    if (e.key === "Enter" && !e.repeat) pause.click();
  };
}
function showMuteHint() {
  muteUntil = performance.now() + 1550;
}
function updateHints(eye, yaw, pitch, lensScale) {
  const move = moveKeys + " 自由行走";
  let message = "";
  if (keyGuide.hidden && hudVisible) {
    if (performance.now() < muteUntil) message = "<kbd>M</kbd> " + (enabled ? "声音已开" : "已静音");
    else if (!playing) {
      const action = music.ended ? "点击重播" : !time && !free ? "点击启程" : "点击继续";
      message = '<kbd class="round">▷</kbd> ' + action;
    } else if (!free) {
      if ((clock > 0.55 && clock < 5.1) || (clock > 38 && clock < 42.5)) message = move;
      if (clock > 5.75 && clock < 8.8) message = '<kbd class="round">?</kbd> 操作说明';
    }
  }
  if (message !== currentCue) {
    if (message) hint.innerHTML = message;
    hint.style.opacity = message ? "1" : "0";
    hint.setAttribute("aria-hidden", String(!message));
    currentCue = message;
  }
  if (!message) return;
  // Project the standing surface just below the boots. Keep the prompt
  // legible and on screen even when the camera is very close.
  const axis = sin(yaw) * (x - eye[0]) + cos(yaw) * (z - eye[2]);
  const dy = max(height(x, z), level(z)) - eye[1];
  const depth = max(0.1, -sin(pitch) * dy - cos(pitch) * axis);
  const down = 0.5 - (0.5 * lensScale * (dy * cos(pitch) - axis * sin(pitch))) / depth;
  const y = clamp((down + 0.021) * innerHeight, 26, innerHeight - 42);
  hint.style.transform = "translate(-50%," + y.toFixed(1) + "px)";
}
