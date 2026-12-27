$("sadd").onclick = () => {
  const name = $("sname").value.trim(), id = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (!id) return say("Give your song a name.");
  if (!$("sinst").files[0]) return say("Pick the instrumental .ogg file.");
  const bf = $("sbf").value.trim() || "bf", dad = $("sdad").value.trim() || "dad", gf = $("sgf").value.trim() || "gf";
  const json = (folder, file, data) => ({ folder, file: new File([JSON.stringify(data, null, 2)], file) });
  const diffs = ["easy", "normal", "hard"], each = v => Object.fromEntries(diffs.map(d => [d, v]));
  const files = [
    json("data/songs/" + id, id + "-metadata.json", {
      version: "2.2.4", songName: name, artist: $("sartist").value || "Unknown", charter: "",
      playData: { difficulties: diffs, characters: { player: bf, girlfriend: gf, opponent: dad }, stage: $("sstage").value || "mainStage", noteStyle: "funkin", ratings: each(1) },
      timeChanges: [{ t: 0, b: 0, bpm: +$("sbpm").value || 100, bt: [4, 4, 4, 4] }], generatedBy: "V-Tool"
    }),
    // empty chart: the notes are placed in the game's chart editor
    json("data/songs/" + id, id + "-chart.json", {
      version: "2.0.0", scrollSpeed: each(+$("sspeed").value || 1.3), events: [{ t: 0, e: "FocusCamera", v: 1 }],
      notes: each([]), generatedBy: "V-Tool"
    })
  ];
  for (const [input, file] of [["sinst", "Inst.ogg"], ["svp", `Voices-${bf}.ogg`], ["svo", `Voices-${dad}.ogg`]])
    if ($(input).files[0]) files.push({ folder: "songs/" + id, file: new File([$(input).files[0]], file) });
  if ($("sweek").checked) files.push(json("data/levels", id + ".json", {
    version: "1.0.1", name, titleAsset: "storymenu/titles/week1", props: [], background: "#F9CF51", songs: [id], visible: true
  }));
  window.extra = window.extra.filter(x => !x.folder.endsWith("songs/" + id) && !(x.folder === "data/levels" && x.file.name === id + ".json")).concat(files);
  show("Mod builder"); say(name + " is added. Press Build when you're ready.");
};
