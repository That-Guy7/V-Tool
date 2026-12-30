(() => {
const MOVES = {
  bf: ["idle", "singLEFT", "singDOWN", "singUP", "singRIGHT", "singLEFTmiss", "singDOWNmiss", "singUPmiss", "singRIGHTmiss", "hey", "firstDeath", "deathLoop", "deathConfirm"],
  dad: ["idle", "singLEFT", "singDOWN", "singUP", "singRIGHT"],
  gf: ["danceLeft", "danceRight", "cheer", "combo50", "drop70", "hairBlow", "hairFall", "scared", "singLEFT", "singDOWN", "singUP", "singRIGHT"]
};
const VARIANTS = {
  car: { moves: ["danceLeft", "danceRight", "idle-hold", "duck"], camera: [0, -199] },
  christmas: { moves: ["danceLeft", "danceRight", "combo50", "drop70"], camera: [1, 8] },
  dark: { moves: ["danceLeft", "danceRight", "combo50", "drop70", "scared"], camera: [12, 8] }
};
// The game has its own script for these characters, and it expects its own image format.
// A mod that replaces one needs a script with the same file name.
const GAME_SCRIPTS = {
  "gf": "GirlfriendCharacter", "gf-dark": "GirlfriendDarkCharacter", "nene": "NeneBaseCharacter",
  "bf": "BoyfriendCharacter", "bf-dark": "BoyfriendDarkCharacter", "bf-christmas": "BoyfriendChristmasCharacter",
  "bf-pixel": "BFPixelCharacter", "pico-playable": "PicoPlayerBaseCharacter", "monster": "MonsterCharacter", "tankman": "TankmanCharacter"
};
// keeps what the normal GF's script did: tutorial position and not cutting off her hair animation
const GF_EXTRAS = `
  override function onAdd(event:ScriptEvent):Void
  {
    if (this.characterType == CharacterType.DAD)
    {
      var pos = currentStage.getGirlfriendPosition();
      this.originalPosition.x = pos.x - this.characterOrigin.x;
      this.originalPosition.y = pos.y - this.characterOrigin.y;
      this.resetPosition();
    }
  }

  override function dance(force:Bool):Void
  {
    if (!force && getCurrentAnimation().indexOf('hair') == 0 && !isAnimationFinished()) return;
    super.dance(force);
  }
`;
function gameScript(id, renderType) {
  const base = renderType === "multisparrow" ? "MultiSparrowCharacter" : "SparrowCharacter";
  return `import funkin.play.character.${base};
import funkin.play.character.CharacterType;

class ${GAME_SCRIPTS[id]} extends ${base}
{
  function new()
  {
    super('${id}');
  }
${id === "gf" ? GF_EXTRAS : ""}}
`;
}
let cache = {}; // keeps the choices of hidden rows
const sheets = {}, cv = $("cstage"), g = cv.getContext("2d");
let current = null;

async function addSheets(files) {
  for (const f of files) {
    const key = f.name.replace(/\.(png|xml)$/i, ""), s = sheets[key] ||= {};
    if (/\.png$/i.test(f.name)) { s.png = f; s.img = await createImageBitmap(f); }
    else {
      s.xml = await f.text();
      const d = new DOMParser().parseFromString(s.xml.replace(/^\uFEFF/, ""), "text/xml");
      s.anims = {};
      for (const n of d.querySelectorAll("SubTexture")) {
        const v = a => +(n.getAttribute(a) || 0), prefix = n.getAttribute("name").replace(/\d+$/, "");
        (s.anims[prefix] ||= []).push({ x: v("x"), y: v("y"), w: v("width"), h: v("height"), fx: v("frameX"), fy: v("frameY"), rot: n.getAttribute("rotated") === "true" });
      }
    }
  }
  rows(); say("Sheets added. Choose an animation for each move.");
}
$("csheets").onchange = async e => { await addSheets([...e.target.files]); e.target.value = ""; };

function sheetList() {
  const names = Object.keys(sheets);
  $("sheetlist").replaceChildren(...names.map(k => {
    const b = document.createElement("button"), s = sheets[k];
    const needs = !s.img ? " (needs PNG)" : !s.anims ? " (needs XML)" : "";
    b.textContent = "Remove " + k + needs;
    b.onclick = () => { delete sheets[k]; rows(); say(k + " removed."); };
    return b;
  }));
  if (!names.length) $("sheetlist").textContent = "No sheets added yet.";
}
function select(r) {
  current = r;
  for (const x of $("moves").children) x.classList.toggle("on", x === r);
  $("editing").textContent = "Now showing and editing: " + r.dataset.move;
}
$("cclear").onclick = () => {
  for (const k of Object.keys(sheets)) delete sheets[k];
  $("moves").replaceChildren(); cache = {}; rows(); $("csheets").value = ""; say("Character sheets and moves cleared.");
};
$("clast").onclick = () => window.last ? addSheets([window.last.png, window.last.xml]) : say("Export something in Video to sprites first.");

function rows() {
  for (const r of $("moves").children) cache[r.dataset.move] = [r.querySelector("select").value, r.querySelector(".dx").value, r.querySelector(".dy").value];
  const type = $("ctype").value, list = [...MOVES[type]];
  if (type === "gf") for (const [v, info] of Object.entries(VARIANTS)) if ($("v-" + v).checked) list.push(...info.moves.map(m => v + ":" + m));
  const choices = Object.entries(sheets).filter(([, s]) => s.img && s.anims).flatMap(([k, s]) => Object.keys(s.anims).map(p => [k, p]));
  $("moves").replaceChildren(...list.map(move => {
    const r = document.createElement("div"); r.className = "row"; r.dataset.move = move;
    r.innerHTML = '<button></button><select></select><label>Move right<input type="number" class="dx" value="0"></label><label>Move down<input type="number" class="dy" value="0"></label><button class="clr">Clear move</button>';
    const sel = r.querySelector("select");
    r.querySelector("button").textContent = move.includes(":") ? "gf-" + move.replace(":", " · ") : move;
    sel.add(new Option("(not used)", ""));
    for (const c of choices) sel.add(new Option(c[0] + " : " + c[1], JSON.stringify(c)));
    if (cache[move]) { sel.value = cache[move][0]; r.querySelector(".dx").value = cache[move][1]; r.querySelector(".dy").value = cache[move][2]; }
    r.onpointerdown = r.onfocusin = () => select(r);
    r.querySelector("button").onclick = () => select(r);
    r.querySelector(".clr").onclick = () => { sel.value = ""; for (const k of [".dx", ".dy"]) r.querySelector(k).value = 0; };
    return r;
  }));
  select([...$("moves").children].find(r => r.dataset.move === current?.dataset.move) || $("moves").firstChild);
  sheetList();
}
const showVars = () => $("gfvars").hidden = $("ctype").value !== "gf";
$("ctype").onchange = () => { rows(); showVars(); };
rows(); showVars();
for (const v of Object.keys(VARIANTS)) $("v-" + v).onchange = rows;
// used by Save project
window.charState = {
  get: () => ({
    type: $("ctype").value, icon: $("cicon").files[0],
    files: Object.entries(sheets).flatMap(([k, s]) => [s.png, s.xml && new File([s.xml], k + ".xml")].filter(Boolean)),
    moves: [...$("moves").children].map(r => [r.dataset.move, r.querySelector("select").value, r.querySelector(".dx").value, r.querySelector(".dy").value])
  }),
  set: async s => {
    for (const k of Object.keys(sheets)) delete sheets[k];
    $("ctype").value = s.type; $("moves").replaceChildren(); cache = {}; rows(); showVars(); await addSheets(s.files);
    for (const [move, value, dx, dy] of s.moves) {
      const r = [...$("moves").children].find(r => r.dataset.move === move); if (!r) continue;
      r.querySelector("select").value = value; r.querySelector(".dx").value = dx; r.querySelector(".dy").value = dy;
    }
    if (s.icon) { const t = new DataTransfer(); t.items.add(s.icon); $("cicon").files = t.files; }
  }
};

function paint(r, alpha, now) {
  const value = r?.querySelector("select").value;
  if (!value) return;
  const [k, p] = JSON.parse(value), s = sheets[k], list = s.anims[p], f = list[Math.floor(now / 1000 * 24) % list.length];
  g.save(); g.globalAlpha = alpha;
  const size = (+$("csize").value || 100) / 100;
  g.translate(250 + +r.querySelector(".dx").value, 100 + +r.querySelector(".dy").value); g.scale(size, size); g.translate(-f.fx, -f.fy);
  if ($("ctype").value === "bf") { g.translate((f.rot ? f.h : f.w) + 2 * f.fx, 0); g.scale(-1, 1); }
  if (f.rot) { g.translate(0, f.w); g.rotate(-Math.PI / 2); }
  g.drawImage(s.img, f.x, f.y, f.w, f.h, 0, 0, f.w, f.h); g.restore();
}
(function draw(now = 0) {
  requestAnimationFrame(draw);
  if ($("chars").hidden) return;
  g.clearRect(0, 0, cv.width, cv.height);
  if (current !== $("moves").firstChild) paint($("moves").firstChild, 0.3, 0);
  paint(current, 1, now);
})();
let last = null;
cv.onpointerdown = e => { last = [e.clientX, e.clientY]; cv.setPointerCapture(e.pointerId); };
cv.onpointerup = () => last = null;
cv.onpointermove = e => {
  if (!last || !current) return; const k = cv.width / cv.clientWidth;
  const x = current.querySelector(".dx"), y = current.querySelector(".dy");
  x.value = Math.round(+x.value + (e.clientX - last[0]) * k); y.value = Math.round(+y.value + (e.clientY - last[1]) * k);
  last = [e.clientX, e.clientY];
};

$("cadd").onclick = async () => {
  const type = $("ctype").value, name = $("cname").value.trim(), id = name.toLowerCase().replace(/[^a-z0-9-]/g, "");
  if (!id) return say("Give your character a name.");
  const chosen = [...$("moves").children].filter(r => r.querySelector("select").value);
  const sheetOf = r => JSON.parse(r.querySelector("select").value)[0];
  const moveOf = r => r.dataset.move.split(":").pop();
  const base = chosen.filter(r => !r.dataset.move.includes(":"));
  const missing = MOVES[type].slice(0, type === "gf" ? 2 : 5).filter(m => !base.some(r => moveOf(r) === m));
  if (missing.length) return say("These moves are needed: " + missing.join(", "));
  const keys = [...new Set(chosen.map(sheetOf))];
  const path = k => "characters/" + id + (keys.indexOf(k) ? "-" + keys.indexOf(k) : "");
  // builds one character file from a set of rows
  const make = (used, title, camera) => {
    const main = sheetOf(used[0]);
    const animations = used.map(r => {
      const [k, p] = JSON.parse(r.querySelector("select").value), name = moveOf(r);
      const a = { name, prefix: p, offsets: [base[0].querySelector(".dx").value - r.querySelector(".dx").value, base[0].querySelector(".dy").value - r.querySelector(".dy").value] };
      if (k !== main) a.assetPath = path(k);
      if (name === "deathLoop" || name === "idle-hold") a.looped = true;
      // if both dance sides use the same animation, each side gets half
      const [l, rt] = ["danceLeft", "danceRight"].map(m => used.find(u => moveOf(u) === m)?.querySelector("select").value);
      if (/^dance/.test(name) && l === rt) {
        const half = Math.floor(sheets[k].anims[p].length / 2);
        a.frameIndices = Array.from({ length: half }, (_, i) => i + (name === "danceRight" ? half : 0));
      }
      return a;
    });
    return { version: "1.0.0", name: title, renderType: new Set(used.map(sheetOf)).size > 1 ? "multisparrow" : "sparrow", assetPath: path(main),
      flipX: type === "bf", singTime: 8, scale: (+$("csize").value || 100) / 100, offsets: [+$("cx").value || 0, +$("cy").value || 0], cameraOffsets: camera,
      startingAnimation: type === "gf" ? "danceRight" : "idle", animations };
  };
  const files = [];
  const json = (file, data) => {
    if (GAME_SCRIPTS[file]) files.push({ folder: "scripts/characters", file: new File([gameScript(file, data.renderType)], file + ".hxc") });
    return { folder: "data/characters", file: new File([JSON.stringify(data, null, 2)], file + ".json") };
  };
  files.push(json(id, make(base, name, [0, 0])));
  if (type === "gf") {
    window.extra = window.extra.filter(x => !((x.folder === "data/characters" || x.folder === "scripts/characters") && Object.keys(VARIANTS).some(v => x.file.name.split(".")[0] === "gf-" + v)));
    for (const [v, info] of Object.entries(VARIANTS)) {
      if (!$("v-" + v).checked || id === "gf-" + v) continue;
      // a version's own row wins; an empty one uses the normal GF's move, if she has it
      const own = info.moves.map(m => chosen.find(r => r.dataset.move === v + ":" + m) || base.find(r => moveOf(r) === m)).filter(Boolean);
      files.push(json("gf-" + v, make(own, name + " (" + v + ")", info.camera)));
    }
  }
  for (const k of keys) {
    const file = path(k).split("/")[1];
    files.push({ folder: "images/characters", file: new File([sheets[k].png], file + ".png") });
    files.push({ folder: "images/characters", file: new File([sheets[k].xml.replace(/imagePath="[^"]*"/, `imagePath="${file}.png"`)], file + ".xml") });
  }
  if ($("cicon").files[0]) {
    // the game wants two 150x150 faces side by side: normal and losing
    const i = await createImageBitmap($("cicon").files[0]), k = document.createElement("canvas");
    k.width = 300; k.height = 150; const q = k.getContext("2d");
    if (i.width >= i.height * 2) q.drawImage(i, 0, 0, 300, 150); else { q.drawImage(i, 0, 0, 150, 150); q.drawImage(i, 150, 0, 150, 150); }
    const png = await new Promise(ok => k.toBlob(ok));
    files.push({ folder: "images/icons", file: new File([png], "icon-" + id + ".png") });
  }
  window.extra = window.extra.filter(x => !files.some(f => f.folder === x.folder && f.file.name === x.file.name)).concat(files);
  show("Mod builder"); say(name + " is added. Fill in the mod details and press Build.");
};
})();
