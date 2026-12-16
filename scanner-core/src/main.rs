mod entropy;
mod rules;

use clap::{Parser, Subcommand};
use ignore::WalkBuilder;
use rayon::prelude::*;
use regex::Regex;
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::Instant;

use crate::entropy::{redact_sensitive_line, shannon_entropy};
use crate::rules::load_rules;

#[derive(Parser)]
#[command(name = "vanguard-core", version = "2.0.0", about = "Vanguard Native Rust Parallel Security Scanner")]
struct Cli {
    #[command(subcommand)]
    command: Commands,
}

#[derive(Subcommand)]
enum Commands {
    /// Scan a local directory using parallel work-stealing threads
    Scan {
        /// Target repository directory
        path: PathBuf,
    },
}

#[derive(Serialize, Clone)]
struct CoreFinding {
    fingerprint: String,
    tool: String,
    rule_id: String,
    cwe: String,
    category: String,
    title: String,
    description: String,
    severity: String,
    raw_severity: String,
    file_path: String,
    line_start: usize,
    line_end: usize,
    code_snippet: String,
    recommendation: String,
}

#[derive(Serialize)]
struct CoreScanReport {
    engine: &'static str,
    version: &'static str,
    files_scanned: usize,
    lines_scanned: usize,
    duration_ms: u128,
    findings: Vec<CoreFinding>,
}

fn compute_fingerprint(tool: &str, rule_id: &str, rel_path: &str, line: usize, title: &str) -> String {
    let canonical = format!(
        "v1|{}|{}|{}|{}|{}",
        tool.to_lowercase(),
        rule_id.to_lowercase(),
        rel_path.replace('\\', "/"),
        line,
        title.to_lowercase()
    );
    let mut hasher = Sha256::new();
    hasher.update(canonical.as_bytes());
    hex::encode(hasher.finalize())
}

fn extension_key(path: &Path) -> String {
    if let Some(name) = path.file_name().and_then(|n| n.to_str()) {
        if name.eq_ignore_ascii_case("Dockerfile") {
            return "dockerfile".to_string();
        }
    }
    path.extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase()
}

fn scan_single_file(path: &Path, root: &Path, secret_assign_re: &Regex) -> (usize, Vec<CoreFinding>) {
    let metadata = match fs::metadata(path) {
        Ok(m) if m.is_file() && m.len() <= 2 * 1024 * 1024 => m,
        _ => return (0, Vec::new()),
    };
    let _ = metadata;
    let content = match fs::read_to_string(path) {
        Ok(c) => c,
        Err(_) => return (0, Vec::new()),
    };

    let rel_path = path
        .strip_prefix(root)
        .unwrap_or(path)
        .to_string_lossy()
        .replace('\\', "/");
    let ext = extension_key(path);
    let rules = load_rules();
    let lines: Vec<&str> = content.lines().collect();
    let mut findings = Vec::new();

    for (idx, &line) in lines.iter().enumerate() {
        let line_no = idx + 1;
        for rule in rules {
            let matches_ext = rule.extensions.contains(&"*") || rule.extensions.contains(&ext.as_str());
            if !matches_ext {
                continue;
            }
            if rule.pattern.is_match(line) {
                let fp = compute_fingerprint("vanguard-core", rule.id, &rel_path, line_no, rule.title);
                findings.push(CoreFinding {
                    fingerprint: fp,
                    tool: "vanguard-core".to_string(),
                    rule_id: rule.id.to_string(),
                    cwe: rule.cwe.to_string(),
                    category: rule.category.to_string(),
                    title: rule.title.to_string(),
                    description: rule.description.to_string(),
                    severity: rule.severity.to_string(),
                    raw_severity: rule.severity.to_string(),
                    file_path: rel_path.clone(),
                    line_start: line_no,
                    line_end: line_no,
                    code_snippet: redact_sensitive_line(line.trim()),
                    recommendation: rule.recommendation.to_string(),
                });
            }
        }

        // High-entropy secret assignment check
        if let Some(caps) = secret_assign_re.captures(line) {
            if let Some(val) = caps.get(2) {
                let candidate = val.as_str();
                if candidate.len() >= 20 && shannon_entropy(candidate) >= 4.25 {
                    let title = "High-entropy hardcoded secret credential";
                    let rule_id = "vanguard.rust-core.high-entropy-secret";
                    let fp = compute_fingerprint("vanguard-core", rule_id, &rel_path, line_no, title);
                    findings.push(CoreFinding {
                        fingerprint: fp,
                        tool: "vanguard-core".to_string(),
                        rule_id: rule_id.to_string(),
                        cwe: "CWE-798".to_string(),
                        category: "secret".to_string(),
                        title: title.to_string(),
                        description: "Detected high-Shannon-entropy secret literal assigned in source file. Value redacted locally.".to_string(),
                        severity: "HIGH".to_string(),
                        raw_severity: "HIGH".to_string(),
                        file_path: rel_path.clone(),
                        line_start: line_no,
                        line_end: line_no,
                        code_snippet: "[REDACTED_HIGH_ENTROPY_ASSIGNMENT]".to_string(),
                        recommendation: "Move secret credentials to environment variables or a dedicated secret vault.".to_string(),
                    });
                }
            }
        }
    }

    (lines.len(), findings)
}

fn main() {
    let cli = Cli::parse();
    match cli.command {
        Commands::Scan { path } => {
            let started = Instant::now();
            let root = fs::canonicalize(&path).unwrap_or(path);
            let mut files = Vec::new();

            for entry in WalkBuilder::new(&root).hidden(false).git_ignore(true).build().flatten() {
                let p = entry.path();
                if p.is_file() && !p.components().any(|c| {
                    let s = c.as_os_str().to_string_lossy();
                    s == ".git" || s == "node_modules" || s == ".venv" || s == "target" || s == "dist"
                }) {
                    files.push(p.to_path_buf());
                }
            }

            let secret_assign_re = Regex::new(
                r#"(?i)(secret|token|api_key|apikey|password|passwd)\s*[:=]\s*['"]([A-Za-z0-9+/=_-]{20,})['"]"#,
            )
            .unwrap();

            let results: Vec<(usize, Vec<CoreFinding>)> = files
                .par_iter()
                .map(|file| scan_single_file(file, &root, &secret_assign_re))
                .collect();

            let mut total_lines = 0usize;
            let mut all_findings = Vec::new();
            for (line_cnt, mut f) in results {
                total_lines += line_cnt;
                all_findings.append(&mut f);
            }

            let report = CoreScanReport {
                engine: "vanguard-core-rust",
                version: "2.0.0",
                files_scanned: files.len(),
                lines_scanned: total_lines,
                duration_ms: started.elapsed().as_millis(),
                findings: all_findings,
            };

            println!("{}", serde_json::to_string_pretty(&report).unwrap());
        }
    }
}
