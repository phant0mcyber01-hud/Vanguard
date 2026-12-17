<div align="center">

<img src="docs/assets/vanguard-hero.svg" alt="VANGUARD STUDIO — Application Security & Repository Audit Workbench" width="100%" />

<br />

[![Vanguard CI](https://github.com/phant0mcyber01-hud/Vanguard/actions/workflows/ci.yml/badge.svg)](https://github.com/phant0mcyber01-hud/Vanguard/actions/workflows/ci.yml)
[![Rust Core](https://img.shields.io/badge/Rust-Parallel_Core-F05032?logo=rust&logoColor=white)](scanner-core/)
[![Electron Desktop](https://img.shields.io/badge/Desktop-Electron_Studio-47848F?logo=electron&logoColor=white)](desktop/)
[![Python 3.12 + AST](https://img.shields.io/badge/Python_3.12-AST_&_FastAPI-3776AB?logo=python&logoColor=white)](backend/)
[![React + TypeScript](https://img.shields.io/badge/Workbench-React_&_TS-3178C6?logo=typescript&logoColor=white)](frontend/)
[![SARIF 2.1.0](https://img.shields.io/badge/Export-HTML_·_SARIF_2.1.0_·_JSON-10B981)](docs/API.md)
[![License: MIT](https://img.shields.io/badge/License-MIT-zinc.svg)](LICENSE)

**Десктопная и серверная среда аудита безопасности исходного кода, локальных проектов и GitHub / Git-репозиториев.**

[**Архитектура**](docs/ARCHITECTURE.md) · [**REST API v1**](docs/API.md) · [**CLI & Scanner Engine**](docs/CLI.md) · [**Модель безопасности**](docs/SECURITY.md)

</div>

---

## О проекте

**Vanguard Studio** — платформа автоматизированного анализа безопасности программных проектов (**Application Security Workbench**), выполненная в эстетике редактора **VS Code**.

Пользовательский интерфейс намеренно очищен от лишнего технического шума, демо-заглушек и внутренних деталей движка, чтобы разработчик или инженер по безопасности сразу понимал рабочий процесс:
1. **Выбор цели аудита** — любая локальная папка на диске или удалённый репозиторий **GitHub / GitLab / Bitbucket / Codeberg** по HTTPS-ссылке (включая приватные репозитории по одноразовому токену доступа).
2. **Инспекция кода в стиле VS Code** — дерево файлов, вкладки открытых файлов, хлебные крошки, нижняя сводная панель проблем, построчная подсветка уязвимостей `CWE-*` и запись готового исправления в файл в один клик.
3. **Аналитика и понятные отчёты** — графики динамики проверок, диаграмма структуры рисков, статус устранения проблем, пошаговый план исправлений по приоритетам и выгрузка в печатный **HTML**, **SARIF 2.1.0** и **JSON**.

---

## Внутренняя архитектура и технологический стек

Вся техническая начинка, конвейеры нормализации и механизмы защиты сосредоточены внутри модульной архитектуры проекта:

<div align="center">
  <img src="docs/assets/vanguard-architecture.svg" alt="Vanguard System Architecture" width="100%" />
</div>

| Модуль | Стек и языки | Назначение |
|---|---|---|
| **`desktop/`** | **Electron 33 + Node IPC + ResEdit** | Нативное безрамочное окно Windows/macOS/Linux, системный трей, диалоги проводника ОС, автозапуск локального сервиса, вшитая многослойная PE-иконка `.ico` и сборка NSIS/Portable `.exe` |
| **`scanner-core/`** | **Rust 2021** (`rayon`, `ignore`, `regex`, `sha2`) | Многопоточный обход дерева исходников с учётом `.gitignore`, скомпилированные DFA-правила SAST/IaC и детектор энтропии Шеннона $H(X)$ |
| **`backend/`** | **Python 3.12 + FastAPI + SQLAlchemy 2.0 + Alembic** | Семантический анализатор `ast.NodeVisitor`, проверка CVE зависимостей (`requirements.txt`, `package.json`), аудит `Dockerfile`/IaC, безопасное клонирование Git-репозиториев, REST API v1, JWT + Scoped CLI-токены |
| **`cli/`** | **Python Typer + Rich** (`vanguard` / `repoguard`) | Консольный клиент и оркестратор адаптеров **Semgrep** (SAST), **Trivy** (SCA & Misconfig) и **Gitleaks** (Secrets) с изоляцией сбоев (`COMPLETED` / `PARTIAL` / `FAILED`) |
| **`frontend/`** | **React 18 + TypeScript 5 + Vite 6 + Tailwind CSS** | Интерфейс в стиле VS Code, шрифтовая система `IBM Plex Sans` + `JetBrains Mono` (с поддержкой кириллицы), code-splitting (`React.lazy`) и векторные SVG-графики без тяжёлых сторонних библиотек |

### Ключевые механизмы безопасности

- **Локальное маскирование секретов (Zero Raw Secret Persistence):** найденные ключи AWS, GitHub, приватные ключи, JWT и пароли БД редактируются (`[REDACTED_*]`) до сохранения в БД, логирования, отображения в редакторе кода и расчёта хеша находки.
- **Детерминированный SHA-256 Fingerprint без секретов:** рассчитывается по нормализованным метаданным (`tool | rule_id | file_path | line_start`), что позволяет точно сравнивать коммиты (`Diff`: новые, исправленные, сохраняющиеся проблемы).
- **Безопасный запуск процессов и клонирование Git (`shell=False`):** все внешние инструменты и `git clone --depth 1` вызываются строго списком аргументов без shell-интерпретации; при клонировании внешних репозиториев принудительно отключаются Git-хуки (`core.hooksPath`), симлинки (`core.symlinks=false`), локальный `file://` протокол и блокируются приватные/локальные IP-адреса (защита от SSRF и RCE).
- **Строгая изоляция пользователей и парольная политика:** пароли хешируются с помощью `bcrypt`, поддерживается отзыв сессий (`RevokedToken`), проверка сложности паролей, смена пароля и отдельные SHA-256 токены для CLI (`vg_cli_...`) с ограниченными `scopes`.

---

## Сборка и запуск

### 1. Запуск или сборка нативного Windows Desktop (`.exe`)

Быстрый запуск в режиме рабочего стола:
```bat
start-desktop.bat
```

Полная сборка установщика **`Vanguard Studio Setup 2.0.0.exe`** (NSIS) и **`Vanguard Studio 2.0.0.exe`** (Portable):
```bash
# 1. Python-окружение
python -m venv .venv
.venv\Scripts\activate
pip install -r backend/requirements.txt
pip install -e cli

# 2. Оптимизированная сборка фронтенда
npm --prefix frontend install
npm --prefix frontend run build

# 3. Установка Electron и сборка установщика Windows (.exe с вшитой иконкой Vanguard)
npm --prefix desktop install
node desktop/node_modules/electron/install.js
npm --prefix desktop run dist
```
Готовые исполняемые файлы появятся в `desktop/dist/`.

### 2. Сборка многопоточного ядра на Rust (`vanguard-core`)

```bash
cd scanner-core
cargo test
cargo build --release
```

### 3. Серверное развёртывание через Docker Compose (PostgreSQL 16 + Redis 7 + Celery)

```bash
cp .env.example .env
docker compose up --build -d
```

---

## Автоматизированные тесты

```bash
# Полный набор Python-тестов (Unit, Integration, Git/SSRF, Desktop Patching, Security Isolation, CLI)
.venv\Scripts\pytest.exe -c pytest.ini tests

# Тесты Rust-ядра
cd scanner-core && cargo test
```

## Лицензия

Проект распространяется под лицензией [MIT](LICENSE).
