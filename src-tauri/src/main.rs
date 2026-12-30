#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use std::fs;
use tauri::Manager;

// Saves into a NEW folder in Downloads/V-Tool/Exports, so nothing is ever overwritten.
#[tauri::command]
fn save_sheet(app: tauri::AppHandle, name: String, png: Vec<u8>, xml: String) -> Result<String, String> {
    let clean: String = name.chars().filter(|c| c.is_alphanumeric() || *c == '-' || *c == '_').collect();
    if clean.is_empty() { return Err("Use letters or numbers in the name".into()); }
    let base = app.path().download_dir().map_err(|e| e.to_string())?.join("V-Tool").join("Exports");
    let mut dir = base.join(&clean);
    let mut n = 2;
    while dir.exists() { dir = base.join(format!("{clean}-{n}")); n += 1; }
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    fs::write(dir.join(format!("{clean}.png")), png).map_err(|e| e.to_string())?;
    fs::write(dir.join(format!("{clean}.xml")), xml).map_err(|e| e.to_string())?;
    Ok(dir.display().to_string())
}

// Creates a NEW mod folder in Downloads/V-Tool/Mods
#[tauri::command]
fn build_mod(app: tauri::AppHandle, name: String, meta: String, png: Option<Vec<u8>>, xml: Option<String>, icon: Option<Vec<u8>>, folder: String, extra: Vec<(String, String, Vec<u8>)>, as_zip: bool) -> Result<String, String> {
    let clean: String = name.chars().filter(|c| c.is_alphanumeric() || *c == '-' || *c == '_').collect();
    if clean.is_empty() { return Err("Use letters or numbers in the mod name".into()); }
    // a zip is first built in a temporary folder
    let temp = std::env::temp_dir().join(format!("vtool-{}", std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_err(|e| e.to_string())?.as_millis()));
    let base = if as_zip { temp.clone() } else if folder.is_empty() {
        app.path().download_dir().map_err(|e| e.to_string())?.join("V-Tool").join("Mods")
    } else {
        let p = std::path::PathBuf::from(folder.trim_matches('"'));
        if !p.is_dir() { return Err("That mods folder does not exist. Check Settings.".into()); }
        p
    };
    let mut dir = base.join(&clean);
    let mut n = 2;
    while dir.exists() { dir = base.join(format!("{clean}-{n}")); n += 1; }
    let err = |e: std::io::Error| e.to_string();
    for sub in ["data", "images", "music", "scripts", "shared", "songs", "sounds"] {
        fs::create_dir_all(dir.join(sub)).map_err(err)?;
    }
    fs::write(dir.join("_polymod_meta.json"), meta).map_err(err)?;
    if let Some(b) = png { fs::write(dir.join("images/gfDanceTitle.png"), b).map_err(err)?; }
    if let Some(t) = xml { fs::write(dir.join("images/gfDanceTitle.xml"), t).map_err(err)?; }
    if let Some(b) = icon { fs::write(dir.join("_polymod_icon.png"), b).map_err(err)?; }
    for (sub, file, bytes) in extra {
        let mut parts = sub.split('/');
        let ok = ["data", "images", "music", "scripts", "shared", "songs", "sounds"].contains(&parts.next().unwrap_or(""))
            && parts.all(|p| !p.is_empty() && p.chars().all(|c| c.is_alphanumeric() || c == '-'));
        match std::path::Path::new(&file).file_name() {
            Some(f) if ok => {
                fs::create_dir_all(dir.join(&sub)).map_err(err)?;
                fs::write(dir.join(&sub).join(f), bytes).map_err(err)?
            }
            _ => return Err(format!("Cannot add {file}")),
        }
    }
    if !as_zip { return Ok(dir.display().to_string()); }
    let zips = app.path().download_dir().map_err(|e| e.to_string())?.join("V-Tool").join("Zips");
    fs::create_dir_all(&zips).map_err(err)?;
    let mut target = zips.join(format!("{clean}.zip"));
    let mut n = 2;
    while target.exists() { target = zips.join(format!("{clean}-{n}.zip")); n += 1; }
    let mut zip = zip::ZipWriter::new(fs::File::create(&target).map_err(err)?);
    let options = zip::write::SimpleFileOptions::default();
    for sub in ["data", "images", "music", "scripts", "shared", "songs", "sounds"] {
        zip.add_directory(format!("{clean}/{sub}"), options).map_err(|e| e.to_string())?;
    }
    let mut files = Vec::new();
    walk(&dir, &dir, &mut files);
    for f in files {
        zip.start_file(format!("{clean}/{f}"), options).map_err(|e| e.to_string())?;
        std::io::Write::write_all(&mut zip, &fs::read(dir.join(&f)).map_err(err)?).map_err(err)?;
    }
    zip.finish().map_err(|e| e.to_string())?;
    let _ = fs::remove_dir_all(&temp);
    Ok(target.display().to_string())
}

#[tauri::command]
fn open_folder(path: String) -> Result<(), String> {
    if !std::path::Path::new(&path).is_dir() { return Err("Folder not found".into()); }
    std::process::Command::new("explorer").arg(path).spawn().map(|_| ()).map_err(|e| e.to_string())
}

// Editor commands only work inside a folder that is a mod
fn inside(root: &str, rel: &str) -> Result<std::path::PathBuf, String> {
    let root = std::path::PathBuf::from(root);
    if !root.join("_polymod_meta.json").is_file() { return Err("That folder is not a V-Slice mod (no _polymod_meta.json)".into()); }
    if !std::path::Path::new(rel).components().all(|c| matches!(c, std::path::Component::Normal(_))) { return Err("Bad file path".into()); }
    Ok(root.join(rel))
}

fn walk(dir: &std::path::Path, base: &std::path::Path, out: &mut Vec<String>) {
    for e in fs::read_dir(dir).into_iter().flatten().flatten() {
        let Ok(kind) = e.file_type() else { continue };
        if kind.is_dir() { walk(&e.path(), base, out) }
        else if let Ok(p) = e.path().strip_prefix(base) { out.push(p.to_string_lossy().replace('\\', "/")) }
    }
}

#[tauri::command]
fn mod_files(root: String) -> Result<Vec<String>, String> {
    let dir = inside(&root, "")?;
    let mut out = Vec::new();
    walk(&dir, &dir, &mut out);
    out.sort();
    Ok(out)
}

#[tauri::command]
fn list_mods(app: tauri::AppHandle, folder: String) -> Result<Vec<String>, String> {
    let base = if folder.is_empty() { app.path().download_dir().map_err(|e| e.to_string())?.join("V-Tool").join("Mods") }
        else { std::path::PathBuf::from(folder.trim_matches('"')) };
    Ok(fs::read_dir(base).map_err(|e| e.to_string())?.flatten().filter(|e| e.path().join("_polymod_meta.json").is_file())
        .map(|e| e.path().display().to_string()).collect())
}

#[tauri::command]
fn read_mod(root: String, rel: String) -> Result<Vec<u8>, String> {
    fs::read(inside(&root, &rel)?).map_err(|e| e.to_string())
}

// The old version is copied to Downloads/V-Tool/Backups first
#[tauri::command]
fn write_mod(app: tauri::AppHandle, root: String, rel: String, bytes: Vec<u8>) -> Result<(), String> {
    let path = inside(&root, &rel)?;
    let err = |e: std::io::Error| e.to_string();
    if path.is_file() {
        let time = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map_err(|e| e.to_string())?.as_millis();
        let name = std::path::Path::new(&root).file_name().ok_or("Bad mod folder")?;
        let back = app.path().download_dir().map_err(|e| e.to_string())?.join("V-Tool").join("Backups").join(name).join(time.to_string()).join(&rel);
        fs::create_dir_all(back.parent().ok_or("Bad path")?).map_err(err)?;
        fs::copy(&path, back).map_err(err)?;
    }
    fs::create_dir_all(path.parent().ok_or("Bad path")?).map_err(err)?;
    fs::write(path, bytes).map_err(err)
}

// Renames the title screen files to *.off and back, so nothing is deleted
#[tauri::command]
fn toggle_title(root: String) -> Result<String, String> {
    let dir = inside(&root, "")?;
    let mut files = Vec::new();
    walk(&dir, &dir, &mut files);
    files.retain(|f| f.starts_with("images/gfDanceTitle.") || f.starts_with("scripts/titlesfx-"));
    if files.is_empty() { return Err("This mod has no title screen files".into()); }
    let turn_on = files.iter().all(|f| f.ends_with(".off"));
    for f in files {
        let to = if turn_on { f.trim_end_matches(".off").to_string() }
            else if f.ends_with(".off") { continue } else { format!("{f}.off") };
        if dir.join(&to).exists() { return Err(format!("{to} already exists")); }
        fs::rename(dir.join(&f), dir.join(&to)).map_err(|e| e.to_string())?;
    }
    Ok(if turn_on { "ON" } else { "OFF" }.into())
}

// Saves a project file in Downloads/V-Tool/Projects without overwriting
#[tauri::command]
fn export_project(app: tauri::AppHandle, name: String, data: String) -> Result<String, String> {
    let mut clean: String = name.chars().filter(|c| c.is_alphanumeric() || *c == '-' || *c == '_' || *c == ' ').collect();
    clean = clean.trim().to_string();
    if clean.is_empty() { clean = "project".into(); }
    let base = app.path().download_dir().map_err(|e| e.to_string())?.join("V-Tool").join("Projects");
    fs::create_dir_all(&base).map_err(|e| e.to_string())?;
    let mut target = base.join(format!("{clean}.vtool"));
    let mut n = 2;
    while target.exists() { target = base.join(format!("{clean}-{n}.vtool")); n += 1; }
    fs::write(&target, data).map_err(|e| e.to_string())?;
    Ok(target.display().to_string())
}

// Reads one of the preview files from the person's own FNF folder
#[tauri::command]
fn game_file(folder: String, name: String) -> Result<Vec<u8>, String> {
    let assets = std::path::PathBuf::from(folder).join("assets");
    if !assets.is_dir() { return Err("No assets folder there".into()); }
    let mut all = Vec::new();
    walk(&assets, &assets, &mut all);
    all.retain(|f| f == &name || f.ends_with(&format!("/{name}")));
    all.sort_by_key(|f| f.len());
    let found = all.first().ok_or("File not found")?;
    fs::read(assets.join(found)).map_err(|e| e.to_string())
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![game_file, export_project, save_sheet, build_mod, open_folder, mod_files, list_mods, read_mod, write_mod, toggle_title])
        .run(tauri::generate_context!())
        .expect("could not start the app");
}
