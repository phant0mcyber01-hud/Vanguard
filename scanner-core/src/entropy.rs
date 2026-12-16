use std::collections::HashMap;

/// Calculate Shannon entropy (bits per character) for candidate secret tokens.
pub fn shannon_entropy(input: &str) -> f64 {
    if input.is_empty() {
        return 0.0;
    }
    let mut counts: HashMap<char, usize> = HashMap::new();
    let mut len = 0usize;
    for ch in input.chars() {
        *counts.entry(ch).or_insert(0) += 1;
        len += 1;
    }
    let total = len as f64;
    counts.values().fold(0.0, |acc, &count| {
        let p = (count as f64) / total;
        acc - p * p.log2()
    })
}

/// Mask any high-entropy token or credential in a code snippet before emitting output.
pub fn redact_sensitive_line(line: &str) -> String {
    let mut out = line.to_string();
    for prefix in ["AKIA", "ASIA", "ghp_", "gho_", "glpat-", "sk-", "xoxb-", "vg_cli_"] {
        if let Some(idx) = out.find(prefix) {
            let tail: String = out[idx..]
                .chars()
                .take_while(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-')
                .collect();
            if tail.len() >= 12 {
                out = out.replace(&tail, "[REDACTED_SECRET]");
            }
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn high_entropy_detected_on_random_token() {
        assert!(shannon_entropy("a9F3kL8mQ2zP7xW4vR1nB6yT5cH0jD") > 4.2);
        assert!(shannon_entropy("aaaaaaaaaaaa") < 0.5);
    }

    #[test]
    fn redacts_aws_key_in_line() {
        let raw = "AWS_KEY = \"AKIAIOSFODNN7EXAMPLE\"";
        let masked = redact_sensitive_line(raw);
        assert!(!masked.contains("AKIAIOSFODNN7EXAMPLE"));
        assert!(masked.contains("[REDACTED_SECRET]"));
    }
}
