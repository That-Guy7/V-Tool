async function buildMod(asZip) {
  const name = $("mname").value.trim(), png = $("mpng").files[0] || window.modFiles?.png, xml = $("mxml").files[0] || window.modFiles?.xml, icon = $("micon").files[0];
  if (!name) return say("Give your mod a name.");
  if (!png !== !xml) return say("Pick both the GF PNG and XML, or neither.");
  const version = $("mver").value.trim() || "1.0.0";
  if (!/^\d+\.\d+\.\d+$/.test(version)) return say("Write the version like 1.0.0");
  const meta = JSON.stringify({
    title: name, description: $("mdesc").value,
    homepage: $("mhome").value.trim(),
    contributors: $("mauthor").value ? [{ name: $("mauthor").value }] : [],
    api_version: "0.8.0", mod_version: version, license: $("mlic").value
  }, null, 2);
  const bytes = async f => f ? Array.from(new Uint8Array(await f.arrayBuffer())) : null;
  const extra = [];
  for (const x of window.extra) extra.push([x.folder, x.file.name, await bytes(x.file)]);
  const sfx = $("msfx").files[0];
  if (sfx) {
    // a unique sound name, so two mods don't overwrite each other
    const sound = "titlesfx-" + (name.toLowerCase().replace(/[^a-z0-9]/g, "") || "mod");
    const rate = +$("msfxrate").value;
    const script = `import funkin.modding.module.Module;
import funkin.ui.title.TitleState;
import funkin.audio.FunkinSound;
import funkin.Paths;

class TitleSfxModule extends Module
{
  var onTitle:Bool = false;

  public function new()
  {
    super("${sound}");
  }

  override function onStateChangeEnd(event)
  {
    super.onStateChangeEnd(event);
    onTitle = Std.isOfType(event.targetState, TitleState);${rate ? "" : `
    if (onTitle) FunkinSound.playOnce(Paths.sound("${sound}"));`}
  }${rate ? `

  // called on every beat of the music that is playing
  override function onBeatHit(event)
  {
    super.onBeatHit(event);
    if (onTitle && event.beat % ${rate} == 0)
      FunkinSound.playOnce(Paths.sound("${sound}"));
  }` : ""}
}
`.replace("TitleSfxModule", "TitleSfx_" + sound.slice(9));
    extra.push(["sounds", sound + ".ogg", await bytes(sfx)], ["scripts", sound + ".hxc", Array.from(new TextEncoder().encode(script))]);
  }
  try {
    // the game looks for gfDanceTitle.png, so the XML has to point at that name
    const text = xml ? toTitleXml(await xml.text()).replace(/imagePath="[^"]*"/, 'imagePath="gfDanceTitle.png"') : null;
    const where = await window.__TAURI__.core.invoke("build_mod", { name, meta, png: await bytes(png), xml: text, icon: await bytes(icon), folder: $("modsdir").value.trim(), extra, asZip });
    say((asZip ? "Zip saved as " : "Mod created in ") + where);
    window.lastMod = asZip ? where.replace(/[\\/][^\\/]*$/, "") : where; $("openmod").hidden = false;
  } catch (e) { say("Could not build: " + e); }
}
$("build").onclick = () => buildMod(false);
$("buildzip").onclick = () => buildMod(true);

window.extra = [];
$("xfiles").onchange = () => {
  for (const file of $("xfiles").files) window.extra.push({ folder: $("xfolder").value, file });
  $("xfiles").value = ""; refreshBuilder();
};
$("xclear").onclick = () => { window.extra = []; refreshBuilder(); };
$("openmod").onclick = () => window.__TAURI__.core.invoke("open_folder", { path: window.lastMod }).catch(say);

// live list of the folder, plus beginner mistakes
async function refreshBuilder() {
  if ($("builder").hidden) return;
  const png = $("mpng").files[0] || window.modFiles?.png, xml = $("mxml").files[0] || window.modFiles?.xml, icon = $("micon").files[0];
  const lines = ["_polymod_meta.json  (name, author, version)"];
  if (icon) lines.push("_polymod_icon.png");
  for (const f of ["data", "images", "music", "scripts", "shared", "songs", "sounds"]) {
    lines.push(f + "/");
    if (f === "images") { if (png) lines.push("   gfDanceTitle.png"); if (xml) lines.push("   gfDanceTitle.xml"); }
    for (const x of window.extra) if (x.folder === f) lines.push("   " + x.file.name);
  }
  for (const x of window.extra) if (x.folder.includes("/")) lines.push(x.folder + "/" + x.file.name);
  if ($("msfx").files[0]) lines.push("Title sound: a file in sounds/ and a script in scripts/");
  const frames = xml ? (toTitleXml(await xml.text()).match(/name="gfDance/g) || []).length : 0;
  const checks = [[$("mname").value.trim(), "Mod has a name"]];
  if (png || xml) checks.push([png && xml, "GF PNG and XML added"], [frames >= 30, "30 gfDance frames (found " + frames + ")"]);
  if (png) { const i = await createImageBitmap(png); checks.push([i.width <= 4096 && i.height <= 4096, "Image is small enough for phones"]); }
  $("tree").textContent = lines.join("\n");
  $("checks").textContent = checks.map(c => (c[0] ? "\u2714 " : "\u2716 ") + c[1]).join("\n");
  if (icon) $("iconview").src = URL.createObjectURL(icon);
  $("iconview").hidden = !icon;
}
$("builder").addEventListener("input", refreshBuilder);
$("builder").addEventListener("change", refreshBuilder);
new MutationObserver(refreshBuilder).observe($("builder"), { attributes: true, attributeFilter: ["hidden"] });

// The title screen needs gfDance0000 to gfDance0029. Other sheets are converted to that.
function toTitleXml(text) {
  const doc = new DOMParser().parseFromString(text.replace(/^\uFEFF/, ""), "text/xml");
  const all = [...doc.querySelectorAll("SubTexture")];
  if (!all.length || all.filter(n => n.getAttribute("name").startsWith("gfDance")).length >= 30) return text;
  const groups = {};
  for (const n of all) (groups[n.getAttribute("name").replace(/\d+$/, "")] ||= []).push(n);
  const names = Object.keys(groups);
  const pick = names.find(k => /danc/i.test(k)) || names.find(k => /idle/i.test(k)) || names[0];
  const list = groups[pick].sort((a, b) => a.getAttribute("name").localeCompare(b.getAttribute("name")));
  const frames = Array.from({ length: 30 }, (_, i) => {
    // 30 or more frames: use them in order. Fewer: each side of the dance plays the whole animation
    const n = list[list.length >= 30 ? i : Math.floor((i % 15) * list.length / 15)].cloneNode();
    n.setAttribute("name", "gfDance" + String(i).padStart(4, "0"));
    return n;
  });
  doc.documentElement.replaceChildren(...frames);
  return new XMLSerializer().serializeToString(doc);
}

// a small × on each file picker, shown only when it holds a file
for (const [id, kept] of [["mpng", "png"], ["mxml", "xml"], ["msfx"], ["micon"]]) {
  const input = $(id), x = document.createElement("button");
  x.textContent = "\u00d7"; x.className = "x"; x.title = "Clear this file";
  input.after(x);
  x.onclick = e => {
    e.preventDefault();
    input.value = "";
    if (kept && window.modFiles) delete window.modFiles[kept];
    input.dispatchEvent(new Event("change", { bubbles: true }));
  };
  // also covers files added by "Put in my mod" or an opened project
  setInterval(() => x.hidden = !(input.files.length || (kept && window.modFiles?.[kept])), 300);
  x.hidden = true;
}
