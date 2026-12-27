(() => {
const call = (cmd, args) => window.__TAURI__.core.invoke(cmd, args);
let root = "", file = "", saved = "", warned = "";
const box = $("etext");
for (const f of ["images", "images/characters", "images/icons", "sounds", "music", "scripts", "data", "data/characters", "shared"]) $("efolder").add(new Option(f, f));

const about = f =>
  f === "_polymod_meta.json" ? "The mod's ID card: its name, author and version. The game needs it." :
  f.endsWith("-chart.json") ? "The notes, camera events and scroll speed of a song." :
  f.endsWith("-metadata.json") ? "A song's name, BPM, characters and stage." :
  f.startsWith("data/characters/") ? "A character: which images it uses, its animations and offsets." :
  f.startsWith("data/levels/") ? "A week in Story Mode and the songs in it." :
  f.endsWith(".xml") ? "Says where each animation frame is inside the PNG with the same name." :
  f.endsWith(".hxc") ? "A script: code that adds new behaviour to the game." :
  f.endsWith(".png") ? "A picture or sprite sheet." : f.endsWith(".ogg") ? "A sound or song." : "";

const unsaved = () => !box.hidden && box.value !== saved;
// the first click warns, the second one goes ahead
function sure(key, message) {
  if (warned === key) { warned = ""; return true; }
  warned = key; say(message); return false;
}

$("eclear").onclick = () => {
  if (unsaved() && !sure("clear", "You have unsaved changes. Click Clear again to drop them.")) return;
  root = file = saved = warned = ""; box.value = $("epath").value = "";
  $("efiles").replaceChildren(); $("emods").replaceChildren(); $("emods").hidden = true;
  box.hidden = $("eimg").hidden = $("eaudio").hidden = $("esave").hidden = true;
  $("eimg").removeAttribute("src"); $("eaudio").pause(); $("eaudio").removeAttribute("src");
  $("ename").textContent = "No file open"; $("eabout").textContent = ""; say("Editor cleared.");
};
$("etitle").onclick = async () => {
  if (!root) return say("Open a mod first.");
  try {
    const state = await call("toggle_title", { root });
    await refresh(); say("Title screen part of this mod is now " + state + ". Restart the game.");
  } catch (e) { say(String(e)); }
};
async function refresh() {
  const files = await call("mod_files", { root });
  $("efiles").replaceChildren(...files.map(f => {
    const b = document.createElement("button"); b.textContent = f; b.onclick = () => openFile(f); return b;
  }));
}
async function openMod(path) {
  if (unsaved() && !sure("mod" + path, "You have unsaved changes. Click again to drop them.")) return;
  try {
    root = path.trim().replace(/^"|"$/g, ""); await refresh(); $("epath").value = root;
    box.hidden = $("eimg").hidden = $("eaudio").hidden = $("esave").hidden = true; box.value = saved = "";
    $("ename").textContent = "No file open"; $("eabout").textContent = ""; say("Mod opened.");
  } catch (e) { root = ""; $("efiles").replaceChildren(); say(String(e)); }
}
$("eopen").onclick = () => openMod($("epath").value);
$("elist").onclick = async () => {
  try {
    const clean = v => v.trim().replace(/^"|"$/g, "");
    // try the path typed here first, then the folder from Settings
    let mods = [];
    if (clean($("epath").value)) mods = await call("list_mods", { folder: clean($("epath").value) }).catch(() => []);
    if (!mods.length) mods = await call("list_mods", { folder: clean($("modsdir").value) });
    $("emods").replaceChildren(...mods.map(m => {
      const b = document.createElement("button"); b.textContent = m.split(/[\\/]/).pop(); b.onclick = () => openMod(m); return b;
    }));
    $("emods").hidden = !mods.length; say(mods.length ? "Pick a mod." : "No mods found there.");
  } catch (e) { say(String(e)); }
};
async function openFile(f) {
  if (unsaved() && !sure(f, "You have unsaved changes. Click again to drop them.")) return;
  try {
    const data = new Uint8Array(await call("read_mod", { root, rel: f }));
    const image = /\.png$/i.test(f), sound = /\.(ogg|mp3|wav)$/i.test(f), text = /\.(json|xml|hxc|hx|txt|md)$/i.test(f);
    file = f; $("ename").textContent = f; $("eabout").textContent = about(f);
    box.hidden = $("esave").hidden = !text; $("eimg").hidden = !image; $("eaudio").hidden = !sound;
    if (text) { box.value = new TextDecoder().decode(data); saved = box.value; }
    else { box.value = saved = ""; const url = URL.createObjectURL(new Blob([data])); if (image) $("eimg").src = url; if (sound) $("eaudio").src = url; }
  } catch (e) { say(String(e)); }
}
function problem() {
  if (file.endsWith(".json")) try { JSON.parse(box.value.replace(/^\uFEFF/, "")); } catch (e) { return e.message; }
  if (file.endsWith(".xml") && new DOMParser().parseFromString(box.value.replace(/^\uFEFF/, ""), "text/xml").querySelector("parsererror")) return "the XML is broken";
  return "";
}
$("esave").onclick = async () => {
  const bad = problem();
  if (bad && !sure("save" + box.value, "Mistake found: " + bad + ". Press Save again to save anyway.")) return;
  try {
    await call("write_mod", { root, rel: file, bytes: Array.from(new TextEncoder().encode(box.value)) });
    saved = box.value; say("Saved. The old version is in Downloads\\V-Tool\\Backups.");
  } catch (e) { say(String(e)); }
};
$("eadd").onchange = async () => {
  const f = $("eadd").files[0]; $("eadd").value = "";
  if (!f) return;
  if (!root) return say("Open a mod first.");
  try {
    await call("write_mod", { root, rel: $("efolder").value + "/" + f.name, bytes: Array.from(new Uint8Array(await f.arrayBuffer())) });
    await refresh(); say(f.name + " added.");
  } catch (e) { say(String(e)); }
};
})();
