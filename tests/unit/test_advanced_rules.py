from app.services.deep_analyzer import analyze_content_buffer


def test_advanced_python_ast_rules_detect_ssrf_ssti_jwt_xxe_zipslip_timing_and_prng():
    code = """
import jwt
import random
import requests
import tarfile
from xml.etree import ElementTree as ET
from flask import render_template_string

def audit_me(target_url, xml_body, token, expected_hmac, provided_hmac):
    claims = jwt.decode(token, options={"verify_signature": False})
    r = requests.get(target_url)
    root = ET.fromstring(xml_body)
    reset_token = str(random.randint(100000, 999999))
    if expected_hmac == provided_hmac:
        return render_template_string(claims["name"])
    with tarfile.open("a.tar") as tar:
        tar.extractall("/tmp/out")
"""
    findings, _, ast_nodes = analyze_content_buffer("api/gateway.py", code)
    rule_ids = {f.rule_id for f in findings}
    assert ast_nodes > 20
    assert "vanguard.python.ast.jwt-signature-bypass" in rule_ids
    assert "vanguard.python.ast.ssrf-dynamic-url" in rule_ids
    assert "vanguard.python.ast.xxe-xml-parser" in rule_ids
    assert "vanguard.python.ast.insecure-random-token" in rule_ids
    assert "vanguard.python.ast.timing-side-channel" in rule_ids
    assert "vanguard.python.ast.ssti-template-injection" in rule_ids
    assert "vanguard.python.ast.archive-zip-slip" in rule_ids
    # Every advanced finding carries OWASP classification & clear attack scenario
    for f in findings:
        assert f.owasp
        assert f.attack_scenario


def test_advanced_multilang_and_cloud_cicd_rules():
    js_code = """
const u = await User.findOne(req.body);
const claims = jwt.decode(req.headers.authorization);
Object.assign(config, req.body);
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
"""
    js_findings, _, _ = analyze_content_buffer("server/auth.ts", js_code)
    js_rules = {f.rule_id for f in js_findings}
    assert "vanguard.js.nosql-injection" in js_rules
    assert "vanguard.js.jwt-unverified-decode" in js_rules
    assert "vanguard.js.prototype-pollution" in js_rules
    assert "vanguard.node.tls-reject-disabled" in js_rules

    gha_yaml = """
name: CI
on: pull_request_target
permissions: write-all
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - run: echo "${{ github.event.pull_request.title }}"
"""
    gha_findings, _, _ = analyze_content_buffer(".github/workflows/ci.yml", gha_yaml)
    gha_rules = {f.rule_id for f in gha_findings}
    assert "vanguard.cicd.gha-script-injection" in gha_rules
    assert "vanguard.cicd.gha-write-all" in gha_rules

    tf_code = """
resource "aws_security_group_rule" "ssh" {
  from_port = 22
  to_port = 22
  cidr_blocks = ["0.0.0.0/0"]
}
resource "aws_s3_bucket" "data" {
  acl = "public-read"
}
resource "aws_db_instance" "main" {
  storage_encrypted = false
}
"""
    tf_findings, _, _ = analyze_content_buffer("infra/main.tf", tf_code)
    tf_rules = {f.rule_id for f in tf_findings}
    assert "AVD-AWS-0107" in tf_rules
    assert "AVD-AWS-0086" in tf_rules
    assert "AVD-AWS-0080" in tf_rules
