//! This device's address on the local network, so the web UI can look for AI
//! servers (Redstart, Ollama, LM Studio) on the other computers around it,
//! and looking up a server name's addresses (a webview can't), so the UI can
//! tell whether Redstart Nest's HTTPS name is the machine that answered.

use std::net::{IpAddr, ToSocketAddrs, UdpSocket};

/// The IPv4 address this device uses to reach other machines, or None when it has no network.
/// "Connecting" a UDP socket only picks a route; nothing is sent.
#[tauri::command]
pub fn local_ipv4() -> Option<String> {
    let socket = UdpSocket::bind("0.0.0.0:0").ok()?;
    socket.connect("192.0.2.1:9").ok()?;
    match socket.local_addr().ok()?.ip() {
        IpAddr::V4(ip) if !ip.is_loopback() && !ip.is_unspecified() => Some(ip.to_string()),
        _ => None,
    }
}

/// A host name worth looking up: letters, digits, dots and hyphens only, as DNS allows.
fn is_host_name(name: &str) -> bool {
    !name.is_empty() && name.len() <= 253 && name.chars().all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '-')
}

/// The IPv4 addresses a name resolves to.
fn resolve(name: &str) -> Vec<String> {
    if !is_host_name(name) {
        return Vec::new();
    }
    let Ok(addrs) = (name, 443).to_socket_addrs() else {
        return Vec::new();
    };
    let mut ips: Vec<String> = addrs.filter(|a| a.is_ipv4()).map(|a| a.ip().to_string()).collect();
    ips.dedup();
    ips
}

/// The IPv4 addresses a host name resolves to (empty when it doesn't), looked up off the main thread.
#[tauri::command]
pub async fn resolve_ipv4(name: String) -> Vec<String> {
    tauri::async_runtime::spawn_blocking(move || resolve(&name)).await.unwrap_or_default()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn looks_up_only_host_names() {
        assert!(is_host_name("k7f3q2.nest.redstartdevelopment.com"));
        assert!(!is_host_name(""));
        assert!(!is_host_name("evil.com/path"));
        assert!(!is_host_name("a b"));
        assert!(resolve("not a host").is_empty());
    }

    #[test]
    fn resolves_an_address_to_itself() {
        assert_eq!(resolve("127.0.0.1"), vec!["127.0.0.1".to_string()]);
    }
}
