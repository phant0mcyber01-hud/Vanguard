# Contributing to Vanguard

Thank you for contributing to **Vanguard**!

## Development Setup

```bash
python -m venv .venv
source .venv/bin/activate  # Windows: .venv\Scripts\activate
pip install -r backend/requirements.txt
pip install -e cli

cd frontend && npm install
```

## Adding a New Security Analyzer Adapter

Vanguard's `ScannerEngine` is designed for zero-core-modification extensibility:

1. Create a new adapter class in `cli/vanguard_cli/engine/adapters/<tool>.py` inheriting from `ScannerAdapter`:
   ```python
   from pathlib import Path
   from vanguard_cli.engine.base import ScannerAdapter
   from vanguard_cli.engine.process import run_safe_process
   from vanguard_cli.normalization.normalizer import RawFinding

   class BanditAdapter(ScannerAdapter):
       name = "bandit"
       binary = "bandit"

       def run(self, target_path: Path, timeout_sec: int = 180) -> list[RawFinding]:
           out = run_safe_process([self.binary, "-r", "-f", "json", str(target_path)], timeout_sec=timeout_sec)
           return self.parse_output(out.stdout, target_path)

       def parse_output(self, raw_json: str, target_path: Path) -> list[RawFinding]:
           ...
   ```
2. **Security Requirements for Every Adapter:**
   - Always use `run_safe_process(...)` (`shell=False`).
   - Never execute scripts or hooks from the target repository.
   - Pass any potentially sensitive matches in `RawFinding.secrets_to_mask` and clean up temporary files inside `finally:` blocks.
3. Register the adapter in `create_default_registry()` (`cli/vanguard_cli/engine/coordinator.py`) and add parser + fault-isolation tests under `tests/unit/` and `tests/cli/`.

## Pre-PR Verification Checklist

```bash
pytest -c pytest.ini
npm --prefix frontend run build
```
