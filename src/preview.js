(() => {
const c = $("stage"), g = c.getContext("2d"), audio = new Audio();
audio.loop = true;
let img = null, frames = [];
const X = 512, Y = 50.4; // where the game puts title screen GF

function parse(text) {
  const d = new DOMParser().parseFromString(text.replace(/^\uFEFF/, ""), "text/xml");
  return [...d.querySelectorAll("SubTexture")].map(n => {
    const v = a => +(n.getAttribute(a) || 0);
    return { name: n.getAttribute("name"), x: v("x"), y: v("y"), w: v("width"), h: v("height"), fx: v("frameX"), fy: v("frameY"), rot: n.getAttribute("rotated") === "true" };
  }).sort((a, b) => a.name.localeCompare(b.name));
}
const layers = { logobumpin: {} };
let props = [], camZoom = 1.1;
$("stagefiles").onchange = async e => {
  const files = [...e.target.files], json = files.find(f => f.name.endsWith(".json"));
  if (!json) return say("Select the stage JSON together with its PNGs.");
  const s = JSON.parse((await json.text()).replace(/^\uFEFF/, ""));
  camZoom = s.cameraZoom || 1; props = [];
  const missing = [];
  for (const p of [...s.props].sort((a, b) => a.zIndex - b.zIndex)) {
    const f = files.find(f => f.name === p.assetPath.split("/").pop() + ".png");
    if (!f) { missing.push(p.assetPath); continue; }
    const item = { ...p }; props.push(item); loadImage(f, i => item.img = i);
  }
  $("scene").value = "stage";
  say(missing.length ? "Missing: " + missing.join(", ") : "Stage loaded.");
};
function drawStage() {
  // zoomed out a bit from the game camera so the whole stage can be seen
  const z = camZoom * 0.6;
  for (const p of props) if (p.img) {
    const sc = p.scroll || [1, 1], k = p.scale || [1, 1];
    g.drawImage(p.img, (p.position[0] - 112 * sc[0] - 640) * z + 640, (p.position[1] - 90 * sc[1] - 360) * z + 360, p.img.width * k[0] * z, p.img.height * k[1] * z);
  }
}
let picture = null;
const enterText = new Image();
// "Press Enter to Begin": pulses from blue to cyan, roughly like the game
function drawEnter(n) {
  if ($("scene").value !== "title" || !enterText.complete || !enterText.naturalWidth) return;
  const glow = (1 - Math.cos((n % 45) / 45 * Math.PI * 2)) / 2;
  g.drawImage(enterText, 5, 5, 1480, 80, 100, 576, 1480, 80);
  g.globalAlpha = glow; g.drawImage(enterText, 5, 89, 1480, 80, 100, 576, 1480, 80); g.globalAlpha = 1;
}
const loadImage = (f, done) => { const i = new Image(); i.onload = () => done(i); i.src = URL.createObjectURL(f); };
$("bgimg").onchange = e => { if (e.target.files[0]) loadImage(e.target.files[0], i => { picture = i; $("scene").value = "image"; }); };
$("titlefiles").onchange = async e => {
  for (const f of e.target.files) {
    const [base, ext] = f.name.toLowerCase().split(".");
    const l = layers[base]; if (!l) continue;
    if (ext === "png") loadImage(f, i => l.img = i);
    else {
      const all = parse(await f.text()), idle = all.filter(x => /idle|bumpin|press enter/i.test(x.name));
      l.frames = idle.length ? idle : all;
    }
  }
  $("scene").value = "title";
  say("Logo loaded.");
};
function sprite(l, x, y, n) {
  if (!l.img || !l.frames) return;
  const f = l.frames[n % l.frames.length];
  g.save(); g.translate(x - f.fx, y - f.fy);
  if (f.rot) { g.translate(0, f.w); g.rotate(-Math.PI / 2); }
  g.drawImage(l.img, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h); g.restore();
}

$("ppng").onchange = e => { const f = e.target.files[0]; if (!f) return; window.pFiles.png = f; const i = new Image(); i.onload = () => img = i; i.src = URL.createObjectURL(f); };
$("pxml").onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  window.pFiles.xml = f; frames = parse(toTitleXml(await f.text()));
  say(frames.length + " frames loaded.");
};
let defaultUrl = "", ownUrl = "";
function useTrack() {
  const own = $("track").value === "own", url = own ? ownUrl : defaultUrl;
  $("ownmusic").hidden = !own;
  audio.pause();
  if (url) { audio.src = url; $("sync").checked = true; } else audio.removeAttribute("src");
  if (!own) $("bpm").value = 102;
  else say("Set BPM to match your song.");
}
$("track").onchange = useTrack;
$("music").onchange = e => { if (e.target.files[0]) { ownUrl = URL.createObjectURL(e.target.files[0]); useTrack(); } };
$("play").onclick = () => !audio.src ? say("Set your game folder in Settings, or choose My own music.") : audio.paused ? audio.play() : audio.pause();

// The game always plays 24 FPS with 15 frames per side, so speed is built into the frame order
function ordered() {
  const s = +$("speed").value || 1;
  if (frames.length < 30) return frames;
  return Array.from({ length: 30 }, (_, i) => {
    const side = i < 15 ? 0 : 15;
    return { ...frames[side + Math.floor((i % 15) * s) % 15], name: "gfDance" + String(i).padStart(4, "0") };
  });
}
function baked() {
  const s = Math.max(1, +$("size").value || 100) / 100, dx = +$("mx").value || 0, dy = +$("my").value || 0;
  return ordered().map(f => ({ ...f, src: f, x: Math.round(f.x * s), y: Math.round(f.y * s), w: Math.max(1, Math.round(f.w * s)), h: Math.max(1, Math.round(f.h * s)), fx: Math.round(f.fx * s) - dx, fy: Math.round(f.fy * s) - dy }));
}
function draw(now) {
  requestAnimationFrame(draw);
  if ($("preview").hidden) { audio.pause(); return; }
  g.fillStyle = "#000"; g.fillRect(0, 0, 1280, 720);
  const scene = $("scene").value, tick = Math.floor(now / 1000 * 24);
  if (scene === "image" && picture) g.drawImage(picture, 0, 0, 1280, 720);
  if (scene === "stage") drawStage();
  if (scene === "title") sprite(layers.logobumpin, -150, -100, tick); // behind GF, like the game
  if (!img || !frames.length) return drawEnter(tick);
  const list = baked();
  let i = Math.floor(now / 1000 * 24) % list.length;
  if ($("sync").checked && !audio.paused && list.length === 30) {
    // like the game: each beat restarts the dance, switching sides
    const len = 60 / (+$("bpm").value || 102), beat = Math.floor(audio.currentTime / len);
    i = (beat % 2) * 15 + Math.min(14, Math.floor((audio.currentTime - beat * len) * 24));
  }
  const o = list[i], f = o.src;
  g.save(); g.translate(X - o.fx, Y - o.fy);
  if (f.rot) { g.translate(0, o.w); g.rotate(-Math.PI / 2); }
  g.drawImage(img, f.x, f.y, f.w, f.h, 0, 0, o.w, o.h); g.restore();
  drawEnter(tick); // in front of GF
}
requestAnimationFrame(draw);

let last = null;
c.onpointerdown = e => { last = [e.clientX, e.clientY]; c.setPointerCapture(e.pointerId); };
c.onpointerup = c.onpointercancel = () => last = null;
c.onpointermove = e => {
  if (!last) return; const k = 1280 / c.clientWidth;
  $("mx").value = Math.round(+$("mx").value + (e.clientX - last[0]) * k);
  $("my").value = Math.round(+$("my").value + (e.clientY - last[1]) * k);
  last = [e.clientX, e.clientY];
};
$("psave").onclick = async () => {
  if (!img || !frames.length) return say("Pick a PNG and XML first.");
  const list = baked(), sheet = document.createElement("canvas");
  sheet.width = Math.max(...list.map(o => o.x + o.w)); sheet.height = Math.max(...list.map(o => o.y + o.h));
  if (sheet.width > 4096 || sheet.height > 4096) return say("The sheet would be over 4096 px. Use a smaller size.");
  const q = sheet.getContext("2d");
  for (const o of new Map(list.map(o => [`${o.x},${o.y}`, o])).values()) q.drawImage(img, o.src.x, o.src.y, o.src.w, o.src.h, o.x, o.y, o.w, o.h);
  const rows = list.map(o => {
    const vw = o.src.rot ? o.h : o.w, vh = o.src.rot ? o.w : o.h;
    return `  <SubTexture name="${o.name.replace(/[<>&"]/g, "")}" x="${o.x}" y="${o.y}" width="${o.w}" height="${o.h}" frameX="${o.fx}" frameY="${o.fy}" frameWidth="${Math.max(1, vw - o.fx)}" frameHeight="${Math.max(1, vh - o.fy)}"${o.src.rot ? ' rotated="true"' : ""}/>`;
  });
  const xml = `<?xml version="1.0" encoding="utf-8"?>\n<TextureAtlas imagePath="gfDanceTitle.png">\n${rows.join("\n")}\n</TextureAtlas>\n`;
  const blob = await new Promise(r => sheet.toBlob(r, "image/png"));
  window.last = { png: new File([blob], "gfDanceTitle.png"), xml: new File([xml], "gfDanceTitle.xml") };
  if (window.putOnly) return; // "Put in my mod" needs no copy on disk
  try { say("Saved to " + await window.__TAURI__.core.invoke("save_sheet", { name: "gfDanceTitle", png: Array.from(new Uint8Array(await blob.arrayBuffer())), xml })); }
  catch (e) { say("Could not save: " + e); }
};
$("premove").onclick = () => {
  img = null; frames = []; window.pFiles = {}; $("ppng").value = ""; $("pxml").value = "";
  say("PNG and XML removed.");
};
// puts the adjustments back to normal, but keeps your files
$("preset").onclick = () => {
  $("size").value = 100; $("mx").value = 0; $("my").value = 0; $("speed").value = 1;
  $("sync").checked = false; $("scene").value = "black";
  $("track").value = "default"; useTrack();
  $("sync").checked = false; say("Settings reset.");
};

// backgrounds and music come from the person's own copy of the game
async function loadGame() {
  const folder = $("gamedir").value.trim().replace(/^"|"$/g, "");
  if (!folder) return;
  const file = async (name, as = name) => {
    const bytes = await window.__TAURI__.core.invoke("game_file", { folder, name });
    return new File([new Uint8Array(bytes)], as);
  };
  const keep = $("scene").value, missing = [];
  const attempt = async (what, run) => { try { await run(); } catch { missing.push(what); } };
  await attempt("logo", async () => $("titlefiles").onchange({ target: { files: [await file("logoBumpin.png"), await file("logoBumpin.xml")] } }));
  await attempt("stage", async () => $("stagefiles").onchange({ target: { files: await Promise.all(["mainStage.json", "stageback.png", "stagefront.png", "stagecurtains.png"].map(n => file(n))) } }));
  await attempt("Press Enter text", async () => enterText.src = URL.createObjectURL(await file("title-screen-text/spritemap1.png")));
  await attempt("music", async () => { defaultUrl = URL.createObjectURL(await file("freakyMenu.ogg")); if ($("track").value === "default") audio.src = defaultUrl; });
  $("scene").value = keep;
  $("gamestate").textContent = missing.length ? "Not found: " + missing.join(", ") : "Game files loaded.";
  say("");
}
try { $("gamedir").value = localStorage.getItem("gamedir") || ""; } catch {}
$("gamedir").onchange = () => { try { localStorage.setItem("gamedir", $("gamedir").value); } catch {} loadGame(); };
loadGame();
})();
