//! Which file an Android update downloads: the release APK of a version, as
//! the release workflow names it. Only plain version numbers are accepted, so
//! the URL can only ever point at this repository's release files.

/// Where releases' files are downloaded from.
const RELEASES: &str = "https://github.com/ImDeadWeight/Dungeonbooks/releases/download";

/// True for a plain release version ("0.3.4").
fn is_version(v: &str) -> bool {
    let parts: Vec<&str> = v.split('.').collect();
    parts.len() == 3 && parts.iter().all(|p| !p.is_empty() && p.len() <= 6 && p.bytes().all(|b| b.is_ascii_digit()))
}

/// The release APK of a version.
pub fn apk_url(version: &str) -> Result<String, String> {
    if !is_version(version) {
        return Err(format!("{version:?} isn't a release version"));
    }
    Ok(format!("{RELEASES}/v{version}/Dungeon.Books_{version}_universal.apk"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn builds_release_urls_only_for_versions() {
        assert_eq!(
            apk_url("0.3.4").unwrap(),
            "https://github.com/ImDeadWeight/Dungeonbooks/releases/download/v0.3.4/Dungeon.Books_0.3.4_universal.apk"
        );
        for bad in ["", "0.3", "0.3.4-beta", "../x/1.2.3", "1.2.3/../../evil", "1..2", "a.b.c", "1.2.3.4"] {
            assert!(apk_url(bad).is_err(), "{bad}");
        }
    }
}
