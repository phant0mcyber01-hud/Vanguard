"""
INTENTIONALLY VULNERABLE DEMO APPLICATION FOR VANGUARD SCANNER TESTING.
Do NOT deploy this file. All credentials below are synthetic dummy placeholders.
"""
import sqlite3
import subprocess


def get_user_by_name(username: str):
    conn = sqlite3.connect(":memory:")
    cursor = conn.cursor()
    # Deliberate SQL injection pattern for Semgrep SAST demo
    query = f"SELECT id, email FROM users WHERE username = '{username}'"
    return cursor.execute(query).fetchall()


def run_diagnostics(host: str):
    # Deliberate shell=True command injection pattern for Semgrep SAST demo
    return subprocess.check_output(f"ping -c 1 {host}", shell=True)


def evaluate_expression(expr: str):
    # Deliberate dynamic eval() pattern for Semgrep SAST demo
    return eval(expr)
