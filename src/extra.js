window.pFiles = {};
document.querySelectorAll("[data-go]").forEach(b => b.onclick = () => show(b.dataset.go));

// undo for deleted frames
let deleted = [];
function removeFrame(c) { deleted.push({ c, next: c.nextSibling }); c.remove(); }
$("undo").onclick = () => {
  const d = deleted.pop();
  if (!d) return say("Nothing to undo.");
  $("strip").insertBefore(d.c, d.next?.parentNode ? d.next : null); applyBg(d.c);
};
for (const id of ["grab", "file", "remove"]) $(id).addEventListener("click", () => deleted = []);

// connected tabs
async function openInPreview(files) {
  $("ppng").onchange({ target: { files: [files.png] } });
  await $("pxml").onchange({ target: { files: [files.xml] } });
}
$("topreview").onclick = async () => {
  if (!window.last) return say("Export first, then open it in the preview.");
  await openInPreview(window.last); show("XML + preview");
};
$("tomod").onclick = async () => {
  window.last = null; window.putOnly = true;
  try { await $("psave").onclick(); } finally { window.putOnly = false; }
  if (!window.last) return;
  window.modFiles = window.last; $("mpng").value = $("mxml").value = "";
  show("Mod builder"); say("Your GF is added. Fill in the mod name and press Build.");
};

// help buttons
const help = {
  start: "Where in the video the animation begins, in seconds.", end: "Where it stops, in seconds.",
  fps: "Frames per second: how many pictures are taken from each second of video.",
  height: "How tall each frame is in pixels. Bigger looks sharper but makes larger files.",
  tol: "How close a colour must be to the background colour to be removed.",
  anim: "The game finds animations by this name. Title screen GF needs gfDance.",
  name: "The name of the PNG and XML files.", bpm: "Beats per minute of the music.",
  speed: "How fast she dances. Saved into the files.", mx: "Offset: moves her left (negative) or right.",
  my: "Offset: moves her up (negative) or down.", mver: "Your mod's version, like 1.0.0. Empty means 1.0.0.",
  modsdir: "The mods folder inside your FNF game folder."
};
for (const [id, text] of Object.entries(help)) {
  const q = document.createElement("button");
  q.textContent = "?"; q.className = "q"; q.title = text;
  q.onclick = e => { e.preventDefault(); alertBox(text); };
  $(id).before(q);
}
function alertBox(text) {
  const d = document.createElement("div");
  d.className = "tip"; d.textContent = text; document.body.append(d);
  setTimeout(() => d.remove(), 4000);
}

// settings are remembered
try { $("modsdir").value = localStorage.getItem("modsdir") || ""; } catch {}
$("modsdir").oninput = () => { try { localStorage.setItem("modsdir", $("modsdir").value); } catch {} };

// save and open one project (kept inside the app)
const db = () => new Promise((ok, no) => {
  const r = indexedDB.open("vtool", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("p");
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
const fields = () => [...document.querySelectorAll("main input:not([type=file]), main select")].filter(e => e.id && e.id !== "modsdir" && e.id !== "gamedir");
async function saveProject() {
  const name = $("pname").value.trim();
  if (!name) return alertBox("Type a project name first.");
  const project = {
    values: fields().map(e => [e.id, e.type === "checkbox" ? e.checked : e.value]),
    video: $("vid").hidden ? null : window.videoFile,
    frames: [...$("strip").children].map(c => c.orig),
    preview: window.pFiles, mod: window.modFiles, extra: window.extra,
    chars: window.charState.get(), files: ["mpng", "mxml", "micon", "sinst", "svp", "svo", "msfx"].map(id => [id, $(id).files[0]])
  };
  try {
    const t = (await db()).transaction("p", "readwrite");
    t.objectStore("p").put(project, name);
    t.oncomplete = () => { alertBox(name + " saved."); listProjects(); }; t.onerror = () => alertBox("Could not save the project.");
  } catch { alertBox("Could not save the project."); }
}
async function openProject(name) {
  const d = await db();
  const s = await new Promise(ok => { const r = d.transaction("p").objectStore("p").get(name); r.onsuccess = () => ok(r.result); });
  if (!s) return alertBox("Project not found.");
  if (s.video) await new Promise(ok => { $("vid").addEventListener("loadedmetadata", ok, { once: true }); $("vid").addEventListener("error", ok, { once: true }); load(s.video); });
  for (const [id, v] of s.values) if ($(id)) $(id)[$(id).type === "checkbox" ? "checked" : "value"] = v;
  $("strip").innerHTML = ""; deleted = [];
  for (const data of s.frames) {
    const c = document.createElement("canvas"); c.width = data.width; c.height = data.height; c.orig = data;
    c.onclick = () => removeFrame(c); $("strip").append(c); applyBg(c);
  }
  if (s.preview.png && s.preview.xml) await openInPreview(s.preview);
  if (s.chars) await window.charState.set(s.chars);
  window.modFiles = s.mod; window.extra = s.extra || [];
  for (const [id, f] of s.files) if (f) { const t = new DataTransfer(); t.items.add(f); $(id).files = t.files; }
  $("pname").value = name; alertBox(name + " opened.");
}
let armed = "";
async function listProjects() {
  const d = await db();
  const names = await new Promise(ok => { const r = d.transaction("p").objectStore("p").getAllKeys(); r.onsuccess = () => ok(r.result); });
  $("plist").replaceChildren(...names.map(name => {
    const row = document.createElement("div"), label = document.createElement("b"), open = document.createElement("button"), del = document.createElement("button");
    row.className = "project"; label.textContent = name; open.textContent = "Open"; del.textContent = "Delete";
    open.onclick = () => openProject(name);
    del.onclick = () => {
      // second click confirms
      if (armed !== name) { armed = name; del.textContent = "Click again to delete"; return; }
      const t = d.transaction("p", "readwrite"); t.objectStore("p").delete(name);
      t.oncomplete = () => { armed = ""; alertBox(name + " deleted."); listProjects(); };
    };
    const exp = document.createElement("button");
    exp.textContent = "Export"; exp.onclick = () => exportProject(name);
    row.append(label, open, exp, del); return row;
  }));
  if (!names.length) $("plist").textContent = "No saved projects yet.";
}
$("psv").onclick = saveProject;
listProjects();

// right-click only where copy and paste are useful: text boxes and the message box
document.addEventListener("contextmenu", e => {
  if (!e.target.closest('textarea, #msg, input:not([type]), input[type=number]')) e.preventDefault();
});

// project files: pictures, sounds and frames are stored as text so they fit in one file
const toUrl = blob => new Promise(ok => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); });
const fromUrl = async url => (await fetch(url)).blob();
async function pack(v) {
  if (v instanceof Blob) return { $file: v.name, type: v.type, url: await toUrl(v) };
  if (v instanceof ImageData) return { $image: [v.width, v.height], url: await toUrl(new Blob([v.data])) };
  if (Array.isArray(v)) return Promise.all(v.map(pack));
  if (v && typeof v === "object") return Object.fromEntries(await Promise.all(Object.entries(v).map(async ([k, x]) => [k, await pack(x)])));
  return v;
}
async function unpack(v) {
  if (v?.$image) return new ImageData(new Uint8ClampedArray(await (await fromUrl(v.url)).arrayBuffer()), ...v.$image);
  if (v && "$file" in Object(v)) return new File([await fromUrl(v.url)], v.$file, { type: v.type });
  if (Array.isArray(v)) return Promise.all(v.map(unpack));
  if (v && typeof v === "object") return Object.fromEntries(await Promise.all(Object.entries(v).map(async ([k, x]) => [k, await unpack(x)])));
  return v;
}
const request = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
async function exportProject(name) {
  try {
    say("Exporting " + name + "...");
    const project = await request((await db()).transaction("p").objectStore("p").get(name));
    const data = JSON.stringify({ name, project: await pack(project) });
    say("Exported to " + await window.__TAURI__.core.invoke("export_project", { name, data }));
  } catch (e) { say("Could not export: " + e); }
}
$("pimport").onchange = async () => {
  const files = [...$("pimport").files]; $("pimport").value = "";
  for (const f of files) try {
    const { name, project } = JSON.parse(await f.text()), ready = await unpack(project), d = await db();
    const taken = await request(d.transaction("p").objectStore("p").getAllKeys());
    let free = name, n = 2;
    while (taken.includes(free)) free = name + " " + n++;
    await request(d.transaction("p", "readwrite").objectStore("p").put(ready, free));
    say(free + " imported."); await listProjects();
  } catch (e) { say("Could not import " + f.name + ". Is it a V-Tool project file?"); }
};
