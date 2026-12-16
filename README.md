<div align="center">

<img src="docs/assets/vanguard-hero.svg" alt="VANGUARD STUDIO — Polyglot Desktop & Cloud DevSecOps Workbench" width="100%" />

<br />

[![Vanguard CI](https://github.com/phant0mcyber01-hud/Vanguard/actions/workflows/ci.yml/badge.svg)](https://github.com/phant0mcyber01-hud/Vanguard/actions/workflows/ci.yml)
[![Rust Core](https://img.shields.io/badge/Rust-Parallel_Core-F05032?logo=rust&logoColor=white)](scanner-core/)
[![Electron Desktop](https://img.shields.io/badge/Desktop-Electron_Studio-47848F?logo=electron&logoColor=white)](desktop/)
[![Python 3.12 + AST](https://img.shields.io/badge/Python_3.12-AST_&_FastAPI-3776AB?logo=python&logoColor=white)](backend/)
[![React + TypeScript](https://img.shields.io/badge/Workbench-React_&_TS-3178C6?logo=typescript&logoColor=white)](frontend/)
[![SARIF 2.1.0](https://img.shields.io/badge/Export-SARIF_2.1.0_&_HTML-10B981)](docs/API.md)
[![License: MIT](https://img.shields.io/badge/License-MIT-zinc.svg)](LICENSE)

**Безопасность вашего кода. Полиглот-десктоп и DevSecOps IDE нового поколения.**  
*Native Desktop Security Workbench + High-Speed Rust Parallel Core + Python Semantic AST/CVE/IaC/Entropy Engine + Semgrep / Trivy / Gitleaks Orchestration.*

[**Архитектура**](docs/ARCHITECTURE.md) · [**REST API v1**](docs/API.md) · [**CLI & Scanner Engine**](docs/CLI.md) · [**Модель безопасности**](docs/SECURITY.md)

</div>

---

## Что такое Vanguard Studio v2.0

**Vanguard Studio** — это гибридная десктопная и серверная платформа безопасности кода (**Application Security Workbench**), созданная на связке **Rust + Python + TypeScript/Electron**:

1. **Нативное десктоп-приложение (`desktop/` — Electron Studio):** безрамочное окно с системными диалогами выбора локальных папок, встроенным супервизором локального движка, командной палитрой `Ctrl+K` и нижней телеметрической панелью IDE.
2. **Многопоточное ядро на Rust (`scanner-core/` — `vanguard-core`):** параллельный обход репозиториев на `rayon` + `ignore` (учёт `.gitignore`), DFA-регулярные выражения, расчёт информационной энтропии Шеннона $H(X)$ и локальное редактирование секретов.
3. **Встроенный глубокий анализатор AST / CVE / IaC (`backend/app/services/deep_analyzer.py`):** работает **из коробки без внешних зависимостей** — разбирает синтаксическое дерево Python (`ast.NodeVisitor`), проверяет JS/TS/Go/C/C++, сверяет зависимости (`requirements.txt`, `package.json`) с базой CVE, проверяет `Dockerfile`/K8s манифесты и редактирует секреты прямо внутри превью кода. При наличии `semgrep`, `trivy`, `gitleaks` — оркестрирует их параллельно с изоляцией отказов (`PARTIAL`).
4. **IDE Инспектор кода и Live Песочница с авто-патчами:** просмотр реальных файлов проекта с построчной подсветкой `CWE-*`, встроенными дифф-патчами исправления и интерактивной песочницей кода с применением патча в 1 клик.

---

## Галерея Vanguard Studio v2.0

### 1. IDE Сканер локального диска и построчный инспектор уязвимостей + патчей
<img src="docs/assets/preview-workspace-ide.png" alt="Vanguard Desktop Workspace IDE & Inline Code Vulnerability Inspector" width="100%" />

### 2. Центр безопасности (Radial Posture Index & Сводная телеметрия)
<img src="docs/assets/preview-dashboard.png" alt="Vanguard Studio Command Center" width="100%" />

### 3. Live Песочница полиглот-анализа (AST · CVE · Авто-патчи) и Linear-поток триажа
<table>
  <tr>
    <td width="50%">
      <img src="docs/assets/preview-sandbox.png" alt="Real-time Polyglot Security Sandbox with 1-click Auto-Patch" width="100%" />
    </td>
    <td width="50%">
      <img src="docs/assets/preview-findings.png" alt="Linear-style Segmented Findings Stream" width="100%" />
    </td>
  </tr>
</table>

### 4. Векторная бренд-сборка и симулятор Zero-Source-Upload конвейера
<img src="docs/assets/preview-landing.png" alt="Vanguard Animated Vector Blueprint Landing" width="100%" />

---

## Полиглот-архитектура

<div align="center">
  <img src="docs/assets/vanguard-architecture.svg" alt="Vanguard System Architecture" width="100%" />
</div>

| Слой | Язык / Стек | Роль в системе |
|---|---|---|
| **`scanner-core/`** | **Rust 2021** (`rayon`, `ignore`, `regex`, `sha2`) | Сверхбыстрый многопоточный обход файлов, DFA-правила SAST/IaC и расчёт энтропии Шеннона |
| **`desktop/`** | **Electron + Node IPC** (`main.cjs`, `preload.cjs`) | Нативное безрамочное десктоп-окно, OS-диалоги выбора папок/сохранения отчётов, автозапуск демона |
| **`backend/`** | **Python 3.12 + FastAPI + SQLAlchemy 2 + Alembic** | Семантический `ast.NodeVisitor`, база CVE/IaC, PostgreSQL/SQLite, JWT + Scoped CLI токены, SARIF/HTML/JSON |
| **`cli/`** | **Python Typer + Rich** (`vanguard` / `repoguard`) | Изолированный запуск `vanguard-core`, `semgrep`, `trivy`, `gitleaks` (`shell=False`) для терминала и CI/CD |
| **`frontend/`** | **React 18 + TypeScript 5 + Vite + Tailwind** | Десктопный IDE Workbench (`RU / EN`), инспектор кода с патчами, Live-песочница и триаж находок |

---

## Запуск приложения

### Вариант А — Нативное Десктоп-приложение (Windows / macOS / Linux)

На Windows достаточно запустить [`start-desktop.bat`](start-desktop.bat) или выполнить:

```bash
# 1. Подготовка Python-ядра (один раз)
python -m venv .venv
.venv\Scripts\activate      # Linux/macOS: source .venv/bin/activate
pip install -r backend/requirements.txt
pip install -e cli

# 2. Сборка UI и запуск нативного окна Electron (автоматически поднимет локальный движок)
npm --prefix frontend install && npm --prefix frontend run build
npm --prefix desktop install && npm --prefix desktop start
```

### Вариант Б — Сборка нативного Rust-ядра (`vanguard-core`)

```bash
cd scanner-core
cargo test
cargo build --release
./target/release/vanguard-core scan ../demo-project
```

### Вариант В — Серверный стек Docker Compose (PostgreSQL 16 + Redis 7 + Celery + Nginx)

```bash
cp .env.example .env
docker compose up --build -d
# Консоль: http://localhost:3000 | Swagger API: http://localhost:8000/docs
```

---

## Тестирование

```bash
# Python Unit + Integration + Desktop Workspace + Security + CLI (21 тест)
pytest -c pytest.ini

# Rust Core Unit Tests (энтропия Шеннона и маскирование секретов)
cd scanner-core && cargo test
```

## Лицензия

Распространяется под лицензией [MIT](LICENSE).
