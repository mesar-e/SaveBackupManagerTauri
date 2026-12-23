use std::collections::{BTreeSet, HashMap};
use std::fs;
use std::path::{Path, PathBuf};

use glob::glob;

use crate::discovery::manifest::ManifestGame;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TargetOs {
    Windows,
    Linux,
    MacOs,
}

impl TargetOs {
    pub fn current() -> Self {
        #[cfg(windows)]
        {
            Self::Windows
        }
        #[cfg(target_os = "macos")]
        {
            Self::MacOs
        }
        #[cfg(all(not(windows), not(target_os = "macos")))]
        {
            Self::Linux
        }
    }
}

/// Strip Windows verbatim path prefixes (`\\?\C:\...` -> `C:\...`, `\\?\UNC\server\share` -> `\\server\share`).
pub fn strip_verbatim_str(raw: &str) -> String {
    if let Some(rest) = raw.strip_prefix(r"\\?\UNC\") {
        format!(r"\\{rest}")
    } else if let Some(rest) = raw.strip_prefix(r"\\?\") {
        rest.to_string()
    } else {
        raw.to_string()
    }
}

pub fn strip_verbatim_prefix(path: &Path) -> PathBuf {
    let raw = path.to_string_lossy();
    let cleaned = strip_verbatim_str(&raw);
    if cleaned.len() == raw.len() {
        path.to_path_buf()
    } else {
        PathBuf::from(cleaned)
    }
}

/// Pre-computed OS folder roots and Steam userdata directories, built once per scan.
#[derive(Debug, Clone)]
pub struct OsPathContext {
    pub target_os: TargetOs,
    pub placeholders: Vec<(String, String)>,
    pub env_vars: HashMap<String, String>,
    pub steam_roots: Vec<PathBuf>,
    pub steam_userdata_dirs: Vec<PathBuf>,
}

impl OsPathContext {
    pub fn from_system() -> Self {
        let target_os = TargetOs::current();
        let mut placeholders = Vec::new();
        let mut env_vars = HashMap::new();

        for (k, v) in std::env::vars() {
            env_vars.insert(k.to_ascii_uppercase(), v);
        }

        let user_dirs = directories::UserDirs::new();
        let home = user_dirs
            .as_ref()
            .map(|d| d.home_dir().to_path_buf())
            .or_else(|| std::env::var_os("HOME").map(PathBuf::from))
            .or_else(|| std::env::var_os("USERPROFILE").map(PathBuf::from));

        let os_user = std::env::var("USERNAME")
            .or_else(|_| std::env::var("USER"))
            .unwrap_or_default();
        if !os_user.is_empty() {
            placeholders.push(("<osUserName>".to_string(), os_user));
        }

        if let Some(ref home_dir) = home {
            let home_str = home_dir.to_string_lossy().into_owned();
            placeholders.push(("<home>".to_string(), home_str.clone()));
            placeholders.push(("<winUserProfile>".to_string(), home_str.clone()));

            let docs = user_dirs
                .as_ref()
                .and_then(|d| d.document_dir().map(Path::to_path_buf))
                .unwrap_or_else(|| home_dir.join("Documents"));
            placeholders.push(("<winDocuments>".to_string(), docs.to_string_lossy().into_owned()));

            #[cfg(windows)]
            {
                if let Ok(appdata) = std::env::var("APPDATA") {
                    placeholders.push(("<winAppData>".to_string(), appdata));
                }
                if let Ok(local) = std::env::var("LOCALAPPDATA") {
                    placeholders.push(("<winLocalAppData>".to_string(), local));
                }
                placeholders.push((
                    "<winLocalAppDataLow>".to_string(),
                    home_dir
                        .join("AppData")
                        .join("LocalLow")
                        .to_string_lossy()
                        .into_owned(),
                ));
                placeholders.push((
                    "<winSavedGames>".to_string(),
                    home_dir.join("Saved Games").to_string_lossy().into_owned(),
                ));
                if let Ok(pub_dir) = std::env::var("PUBLIC") {
                    placeholders.push(("<winPublic>".to_string(), pub_dir));
                }
                if let Ok(prog_data) = std::env::var("PROGRAMDATA") {
                    placeholders.push(("<winProgramData>".to_string(), prog_data));
                }
            }

            #[cfg(target_os = "linux")]
            {
                let xdg_data = std::env::var("XDG_DATA_HOME")
                    .unwrap_or_else(|_| home_dir.join(".local/share").to_string_lossy().into_owned());
                let xdg_config = std::env::var("XDG_CONFIG_HOME")
                    .unwrap_or_else(|_| home_dir.join(".config").to_string_lossy().into_owned());
                placeholders.push(("<xdgData>".to_string(), xdg_data));
                placeholders.push(("<xdgConfig>".to_string(), xdg_config));
            }

            #[cfg(target_os = "macos")]
            {
                placeholders.push((
                    "<xdgData>".to_string(),
                    home_dir
                        .join("Library/Application Support")
                        .to_string_lossy()
                        .into_owned(),
                ));
                placeholders.push((
                    "<xdgConfig>".to_string(),
                    home_dir
                        .join("Library/Preferences")
                        .to_string_lossy()
                        .into_owned(),
                ));
            }
        }

        let steam_roots = discover_steam_roots(home.as_deref());
        let steam_userdata_dirs = discover_steam_userdata_dirs(&steam_roots);

        Self {
            target_os,
            placeholders,
            env_vars,
            steam_roots,
            steam_userdata_dirs,
        }
    }

    pub fn for_testing(
        target_os: TargetOs,
        placeholders: Vec<(String, String)>,
        steam_roots: Vec<PathBuf>,
    ) -> Self {
        let steam_userdata_dirs = discover_steam_userdata_dirs(&steam_roots);
        Self {
            target_os,
            placeholders,
            env_vars: HashMap::new(),
            steam_roots,
            steam_userdata_dirs,
        }
    }

    pub fn resolve_game_paths(&self, game: &ManifestGame) -> Vec<String> {
        let templates = match self.target_os {
            TargetOs::Windows => &game.paths_windows,
            TargetOs::Linux => &game.paths_linux,
            TargetOs::MacOs => &game.paths_macos,
        };

        let mut resolved = BTreeSet::new();
        for template in templates {
            for path in self.expand_template(template) {
                if path.exists() {
                    let canonical = fs::canonicalize(&path).unwrap_or(path);
                    let cleaned = strip_verbatim_prefix(&canonical);
                    resolved.insert(cleaned.to_string_lossy().into_owned());
                }
            }
        }

        resolved.into_iter().collect()
    }

    pub fn expand_template(&self, template: &str) -> Vec<PathBuf> {
        let mut base = template.trim().to_string();

        // Skip unresolved <base> / <root> templates since install dir index isn't scanned yet.
        if base.starts_with("<base>") || base.starts_with("<root>") {
            return Vec::new();
        }

        // Normalize wildcards
        base = base
            .replace("<storeUserId>", "*")
            .replace("<userId>", "*");

        // Expand known OS placeholders (case-sensitive Ludusavi names, plus lowercase fallback)
        for (token, value) in &self.placeholders {
            if base.contains(token) {
                base = base.replace(token, value);
            }
        }

        // Expand %ENV_VAR% syntax
        if base.contains('%') {
            base = expand_percent_env_vars(&base, &self.env_vars);
        }

        // Expand <steamUserdata> across discovered Steam userdata/<steamUserId> directories
        let candidates: Vec<String> = if base.contains("<steamUserdata>") {
            self.steam_userdata_dirs
                .iter()
                .map(|dir| base.replace("<steamUserdata>", &dir.to_string_lossy()))
                .collect()
        } else {
            vec![base]
        };

        let mut results = Vec::new();
        for candidate in candidates {
            if candidate.contains('<') && candidate.contains('>') {
                // Unresolved placeholder (e.g. from another OS)
                continue;
            }
            if candidate.contains('*') || candidate.contains('?') {
                let pattern = candidate.replace('\\', "/");
                if let Ok(matches) = glob(&pattern) {
                    for entry in matches.flatten() {
                        if entry.exists() {
                            results.push(entry);
                        }
                    }
                }
            } else {
                let path = PathBuf::from(candidate);
                if path.exists() {
                    results.push(path);
                }
            }
        }

        results
    }
}

fn expand_percent_env_vars(input: &str, env_vars: &HashMap<String, String>) -> String {
    let mut out = String::with_capacity(input.len());
    let chars: Vec<char> = input.chars().collect();
    let mut i = 0;
    while i < chars.len() {
        if chars[i] == '%' {
            if let Some(rel_end) = chars[i + 1..].iter().position(|&c| c == '%') {
                let key: String = chars[i + 1..i + 1 + rel_end].iter().collect();
                if let Some(val) = env_vars.get(&key.to_ascii_uppercase()) {
                    out.push_str(val);
                } else {
                    out.push('%');
                    out.push_str(&key);
                    out.push('%');
                }
                i += rel_end + 2;
                continue;
            }
        }
        out.push(chars[i]);
        i += 1;
    }
    out
}

fn discover_steam_roots(home: Option<&Path>) -> Vec<PathBuf> {
    let mut roots = BTreeSet::new();

    #[cfg(windows)]
    {
        use winreg::enums::HKEY_CURRENT_USER;
        use winreg::RegKey;
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        if let Ok(steam_key) = hkcu.open_subkey("Software\\Valve\\Steam") {
            if let Ok(steam_path) = steam_key.get_value::<String, _>("SteamPath") {
                let p = PathBuf::from(steam_path);
                if p.exists() {
                    roots.insert(p);
                }
            }
        }
        for fallback in [r"C:\Program Files (x86)\Steam", r"C:\Program Files\Steam"] {
            let p = PathBuf::from(fallback);
            if p.exists() {
                roots.insert(p);
            }
        }
    }

    #[cfg(target_os = "linux")]
    if let Some(home_dir) = home {
        for rel in [
            ".local/share/Steam",
            ".steam/steam",
            ".var/app/com.valvesoftware.Steam/.local/share/Steam",
        ] {
            let p = home_dir.join(rel);
            if p.exists() {
                roots.insert(p);
            }
        }
    }

    #[cfg(target_os = "macos")]
    if let Some(home_dir) = home {
        let p = home_dir.join("Library/Application Support/Steam");
        if p.exists() {
            roots.insert(p);
        }
    }

    let _ = home;
    roots.into_iter().collect()
}

fn discover_steam_userdata_dirs(steam_roots: &[PathBuf]) -> Vec<PathBuf> {
    let mut dirs = BTreeSet::new();
    for root in steam_roots {
        let userdata = root.join("userdata");
        if !userdata.is_dir() {
            continue;
        }
        if let Ok(entries) = fs::read_dir(&userdata) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.is_dir() {
                    let is_numeric = path
                        .file_name()
                        .and_then(|s| s.to_str())
                        .map(|s| !s.is_empty() && s.chars().all(|c| c.is_ascii_digit()))
                        .unwrap_or(false);
                    if is_numeric {
                        dirs.insert(path);
                    }
                }
            }
        }
    }
    dirs.into_iter().collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::TempDir;

    #[test]
    fn expands_placeholders_steam_userdata_and_wildcards() {
        let tmp = TempDir::new().unwrap();
        let docs = tmp.path().join("Documents");
        let xdg_data = tmp.path().join("xdg_data");
        let home = tmp.path().join("home");
        let steam_root = tmp.path().join("Steam");
        let gow_save = docs.join("God of War/156081620");
        let steam_save = steam_root.join("userdata/7656119/1245620/remote");
        let xdg_save = xdg_data.join("Hades/Saves");
        let home_save = home.join(".game/saves");

        fs::create_dir_all(&gow_save).unwrap();
        fs::create_dir_all(&steam_save).unwrap();
        fs::create_dir_all(&xdg_save).unwrap();
        fs::create_dir_all(&home_save).unwrap();

        let ctx = OsPathContext::for_testing(
            TargetOs::Windows,
            vec![
                ("<winDocuments>".into(), docs.to_string_lossy().into_owned()),
                ("<xdgData>".into(), xdg_data.to_string_lossy().into_owned()),
                ("<home>".into(), home.to_string_lossy().into_owned()),
            ],
            vec![steam_root],
        );

        let expanded_gow = ctx.expand_template("<winDocuments>/God of War/<storeUserId>");
        assert_eq!(expanded_gow.len(), 1);
        assert!(expanded_gow[0].ends_with("156081620"));

        let expanded_steam = ctx.expand_template("<steamUserdata>/1245620/remote");
        assert_eq!(expanded_steam.len(), 1);
        assert!(expanded_steam[0].ends_with("1245620/remote"));

        let expanded_xdg = ctx.expand_template("<xdgData>/Hades/Saves");
        assert_eq!(expanded_xdg.len(), 1);

        let expanded_home = ctx.expand_template("<home>/.game/saves");
        assert_eq!(expanded_home.len(), 1);
    }

    #[test]
    fn strips_windows_verbatim_prefixes() {
        assert_eq!(strip_verbatim_str(r"\\?\C:\Users\Player\Saves"), r"C:\Users\Player\Saves");
        assert_eq!(
            strip_verbatim_str(r"\\?\UNC\server\share\saves"),
            r"\\server\share\saves"
        );
        assert_eq!(strip_verbatim_str(r"C:\Normal\Path"), r"C:\Normal\Path");
        assert_eq!(strip_verbatim_str("/home/user/saves"), "/home/user/saves");
        assert_eq!(
            strip_verbatim_prefix(Path::new(r"\\?\C:\foo")),
            PathBuf::from(r"C:\foo")
        );
    }
}
