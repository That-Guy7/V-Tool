const $ = id => document.getElementById(id);
const tabs = { "Home": "home", "Video to sprites": "video", "XML + preview": "preview", "Characters": "chars", "Songs": "songs", "Mod builder": "builder", "Mod editor": "editor", "Settings": "settings" };
function show(name) {
  $("title").textContent = name;
  $("intro").textContent = intros[name];
  if ($("msg")) say("");
  for (const id of Object.values(tabs)) $(id).hidden = id !== tabs[name];
  $("text").textContent = "Open a mod and edit its files. Coming later.";
  $("tabs").querySelectorAll("button").forEach(b => b.setAttribute("aria-selected", b.textContent === name));
}
for (const name of Object.keys(tabs)) {
  const b = document.createElement("button");
  b.textContent = name; b.onclick = () => show(name); $("tabs").append(b);
}
let sayTimer;
// messages disappear by themselves
const say = t => {
  clearTimeout(sayTimer);
  $("msg").textContent = t;
  if (t) sayTimer = setTimeout(() => $("msg").textContent = "", 7000);
};
const intros = {
  "Home": "Make a mod step by step, or open a saved project.",
  "Video to sprites": "Turn a video into a sprite sheet: load it, get the frames, then export.",
  "XML + preview": "Line up your title screen GF. Load her PNG and XML, then adjust size and position.",
  "Characters": "Make a BF, opponent or GF. To replace the normal GF, name her gf.",
  "Songs": "Add a song. You place the notes afterwards in the game's chart editor.",
  "Mod builder": "Name your mod and build it, as a folder for your PC or a zip to share.",
  "Mod editor": "Look inside a V-Slice mod and change its files. Old versions are backed up.",
  "Settings": "Tell V-Tool where your FNF mods folder is."
};
window.addEventListener("unhandledrejection", e => say("Something went wrong. Check the files you picked. (" + (e.reason?.message || e.reason) + ")"));
show("Home");
const vid = $("vid");

function load(file) {
  if (!file) return;
  window.videoFile = file;
  URL.revokeObjectURL(vid.src);
  vid.src = URL.createObjectURL(file); vid.hidden = false; $("remove").hidden = false;
  $("strip").innerHTML = "";
}
vid.onloadedmetadata = () => { $("end").value = Math.min(vid.duration, 1.25).toFixed(2); say("Video loaded."); };
vid.onerror = () => say("This video can't be played here. Try an MP4 (H.264) or WebM file.");
$("file").onchange = e => load(e.target.files[0]);
const drop = $("drop");
drop.ondragover = e => { e.preventDefault(); drop.classList.add("over"); };
drop.ondragleave = () => drop.classList.remove("over");
drop.ondrop = e => { e.preventDefault(); drop.classList.remove("over"); load(e.dataTransfer.files[0]); };

// Always starts from the untouched frame, so settings can be changed afterwards
function applyBg(c) {
  const g = c.getContext("2d"), d = new ImageData(new Uint8ClampedArray(c.orig.data), c.width, c.height), p = d.data;
  const mode = $("bg").value;
  if (mode !== "keep") {
    const k = [1, 3, 5].map(i => parseInt($("color").value.substr(i, 2), 16)), t = +$("tol").value;
    for (let i = 0; i < p.length; i += 4)
      if (Math.hypot(p[i] - k[0], p[i + 1] - k[1], p[i + 2] - k[2]) <= t) p[i + 3] = 0;
  }
  g.putImageData(d, 0, 0);
  c.style.background = mode === "black" ? "#000" : "";
}
const refresh = () => [...$("strip").children].forEach(applyBg);
$("bg").onchange = $("color").onchange = $("tol").onchange = refresh;
$("grab").onclick = async () => {
  if (!vid.videoWidth) return say("Pick a video first.");
  const start = +$("start").value, end = Math.min(+$("end").value, vid.duration), fps = +$("fps").value;
  const count = Math.floor((end - start) * fps);
  if (count < 1) return say("End must be later than Start.");
  if (count > 120) return say(`That is ${count} frames. Keep it to 120 or fewer.`);
  const h = +$("height").value, w = Math.round(h * vid.videoWidth / vid.videoHeight);
  $("grab").disabled = true; vid.pause(); $("strip").innerHTML = "";
  for (let i = 0; i < count; i++) {
    await new Promise(r => { vid.onseeked = r; vid.currentTime = start + i / fps; });
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    c.getContext("2d").drawImage(vid, 0, 0, w, h);
    c.orig = c.getContext("2d").getImageData(0, 0, w, h);
    if (i === 0) $("color").value = "#" + [...c.orig.data.slice(0, 3)].map(v => v.toString(16).padStart(2, "0")).join("");
    applyBg(c);
    c.title = "Click to delete this frame"; c.onclick = () => removeFrame(c);
    $("strip").append(c); say(`Frame ${i + 1} of ${count}`);
  }
  $("grab").disabled = false;
  say(`${count} frames ready. Click a frame to delete it.`);
};

// Smallest box that holds the visible pixels of every frame, so they stay lined up
function bounds(frames) {
  const W = frames[0].width, H = frames[0].height;
  let l = W, t = H, r = 0, b = 0;
  for (const c of frames) {
    const p = c.getContext("2d").getImageData(0, 0, W, H).data;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++)
      if (p[(y * W + x) * 4 + 3] > 8) { l = Math.min(l, x); r = Math.max(r, x + 1); t = Math.min(t, y); b = Math.max(b, y + 1); }
  }
  return r > l ? { x: l, y: t, w: r - l, h: b - t } : { x: 0, y: 0, w: W, h: H };
}
$("export").onclick = async () => {
  const frames = [...$("strip").children];
  if (!frames.length) return say("Get some frames first.");
  const anim = $("anim").value.replace(/[^\w -]/g, "") || "idle";
  const name = $("name").value.replace(/[^\w-]/g, "") || "character";
  const box = $("trim").checked ? bounds(frames) : { x: 0, y: 0, w: frames[0].width, h: frames[0].height };
  const pad = 2, cell = box.w + pad, row = box.h + pad;
  const cols = Math.max(1, Math.min(frames.length, Math.floor(4096 / cell)));
  const sheet = document.createElement("canvas");
  sheet.width = cols * cell; sheet.height = Math.ceil(frames.length / cols) * row;
  if (sheet.width > 4096 || sheet.height > 4096)
    return say("The sheet would be bigger than 4096 px, which can fail on phones. Lower the frame height or use fewer frames.");
  const g = sheet.getContext("2d");
  const lines = frames.map((c, i) => {
    const x = (i % cols) * cell, y = Math.floor(i / cols) * row;
    g.drawImage(c, box.x, box.y, box.w, box.h, x, y, box.w, box.h);
    return `  <SubTexture name="${anim}${String(i).padStart(4, "0")}" x="${x}" y="${y}" width="${box.w}" height="${box.h}"/>`;
  });
  const xml = `<?xml version="1.0" encoding="utf-8"?>\n<TextureAtlas imagePath="${name}.png">\n${lines.join("\n")}\n</TextureAtlas>\n`;
  // black goes behind the frames only now, so trimming still works
  if ($("bg").value === "black") { g.globalCompositeOperation = "destination-over"; g.fillStyle = "#000"; g.fillRect(0, 0, sheet.width, sheet.height); }
  const blob = await new Promise(r => sheet.toBlob(r, "image/png"));
  const png = Array.from(new Uint8Array(await blob.arrayBuffer()));
  window.last = { png: new File([blob], name + ".png"), xml: new File([xml], name + ".xml") };
  try { say("Saved to " + await window.__TAURI__.core.invoke("save_sheet", { name, png, xml })); }
  catch (e) { say("Could not save: " + e); }
};

$("remove").onclick = () => {
  if ($("grab").disabled) return say("Wait until the frames are done.");
  URL.revokeObjectURL(vid.src);
  vid.removeAttribute("src"); vid.load();
  vid.hidden = true; $("remove").hidden = true;
  $("file").value = ""; $("strip").innerHTML = "";
  say("Video removed.");
};
