<div align="center">

<img src="docs/assets/vanguard-hero.svg" alt="VANGUARD — Automated DevSecOps & Code Security Platform" width="100%" />

<br />

[![Vanguard CI](https://github.com/phant0mcyber01-hud/Vanguard/actions/workflows/ci.yml/badge.svg)](https://github.com/phant0mcyber01-hud/Vanguard/actions/workflows/ci.yml)
[![Python 3.12](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React + TypeScript](https://img.shields.io/badge/React_18-TypeScript_5-3178C6?logo=typescript&logoColor=white)](https://react.dev/)
[![PostgreSQL 16](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org/)
[![SARIF 2.1.0](https://img.shields.io/badge/Report-SARIF_2.1.0-F05032)](https://docs.oasis-open.org/sarif/sarif/v2.1.0/sarif-v2.1.0.html)
[![License: MIT](https://img.shields.io/badge/License-MIT-zinc.svg)](LICENSE)

**Безопасность вашего кода. Автоматизированный DevSecOps-аудит.**  
*Zero-Source-Upload orchestration for Semgrep (SAST), Trivy (SCA & IaC), and Gitleaks (Secret Detection).*

[**Архитектура**](docs/ARCHITECTURE.md) · [**REST API v1**](docs/API.md) · [**CLI & Scanner Engine**](docs/CLI.md) · [**Модель безопасности**](docs/SECURITY.md)

</div>

---

## О платформе / Overview

**Vanguard** объединяет независимые инструменты анализа исходного кода (**Semgrep**), зависимостей и конфигураций (**Trivy**), а также поиска утечек секретов (**Gitleaks**) в единую DevSecOps-инфраструктуру управления безопасностью приложений.

- **Zero Source Upload:** исходный код проекта **никогда не передаётся на сервер**. Локальный CLI выполняет проверки на машине разработчика или в CI-раннере.
- **Двухуровневое маскирование секретов:** найденные ключи (`AKIA...`, `ghp_...`, JWT, приватные PEM-ключи, пароли БД) редактируются локально до сериализации и повторно проверяются сервером перед сохранением в PostgreSQL.
- **Изоляция сбоев (`COMPLETED` / `PARTIAL` / `FAILED`):** ошибка или отсутствие одного анализатора не останавливает остальные инструменты; все внешние процессы запускаются строго с `shell=False` и контролем таймаутов.
- **Детерминированный Fingerprint Diff:** стабильный SHA-256 отпечаток (без участия секретных значений) позволяет точно сравнивать любые два сканирования (`New`, `Persisting`, `Resolved`) и наследовать статус триажа между коммитами.

---

## Интерфейс Security Operations Console

### 1. Интерактивный вход, векторная анимация бренда и симулятор конвейера
<img src="docs/assets/preview-landing.png" alt="Vanguard Landing & Animated Brand Blueprint" width="100%" />

### 2. Центр безопасности (Dashboard Telemetry & KPI Deltas)
<img src="docs/assets/preview-dashboard.png" alt="Vanguard Security Operations Dashboard" width="100%" />

### 3. Поток уязвимостей (Linear Grouped Stream & Триаж с историей статусов)
<table>
  <tr>
    <td width="50%">
      <img src="docs/assets/preview-findings.png" alt="Linear-style Grouped Findings Stream" width="100%" />
    </td>
    <td width="50%">
      <img src="docs/assets/preview-drawer.png" alt="Finding Detail Drawer & Audit Trail" width="100%" />
    </td>
  </tr>
</table>

---

## Архитектура системы

<div align="center">
  <img src="docs/assets/vanguard-architecture.svg" alt="Vanguard System Architecture" width="100%" />
</div>

### Поддерживаемые анализаторы

| Анализатор | Категория | Назначение | Обработка ошибок и безопасности |
|---|---|---|---|
| **Semgrep** | `SAST` | Поиск небезопасных конструкций кода, инъекций, обходов авторизации | Таймаут, парсинг правил/строк/рекомендаций, сохранение `raw_severity` |
| **Trivy** | `SCA & IaC` | Уязвимости пакетов (`CVE-*`) и ошибки конфигураций (`Dockerfile`, K8s, IaC) | Разбор `Vulnerabilities` и `Misconfigurations`, версии фиксов |
| **Gitleaks** | `Secrets` | Обнаружение захардкоженных ключей и секретов в файлах и Git-истории | Авто-флаг `--redact`, очистка `Secret`/`Match`, удаление temp-файлов в `finally` |

---

## Быстрый старт (Docker Compose)

Запуск полного продакшен-стека (**PostgreSQL 16 + Redis 7 + FastAPI Backend + Celery Worker + Nginx React Console**):

```bash
git clone https://github.com/phant0mcyber01-hud/Vanguard.git
cd Vanguard
cp .env.example .env
docker compose up --build -d
```

- **Web Security Console:** `http://localhost:3000` *(доступен мгновенный вход в демо-стенд кнопкой **«Запустить демо-консоль»**)*
- **REST API & OpenAPI Docs:** `http://localhost:8000/docs`

---

## Локальный запуск для разработки

### 1. Backend и база данных

```bash
python -m venv .venv
# Windows PowerShell:
.venv\Scripts\Activate.ps1
# Linux / macOS:
source .venv/bin/activate

pip install -r backend/requirements.txt
pip install -e cli

# Применение миграций Alembic и наполнение демо-стенда
cd backend
alembic upgrade head
python ../scripts/seed_demo.py

# Запуск API-сервера
uvicorn app.main:app --reload --port 8000
```

### 2. Веб-консоль (`frontend/`)

```bash
cd frontend
npm install
npm run dev
```

Откройте `http://localhost:5173` (поддерживается переключение языка **`RU / EN`**, командная палитра **`Ctrl+K`** и интерактивный **CLI-симулятор сканирования**).

---

## Использование CLI (`vanguard` / `repoguard`)

```bash
# 1. Авторизация и получение ограниченного по scope токена vg_cli_...
vanguard login --url http://localhost:8000 --email demo@vanguard.security

# 2. Проверка установленных локально анализаторов (Semgrep, Trivy, Gitleaks)
vanguard check-tools

# 3. Локальное сканирование проекта с маскированием секретов и отправкой в API
vanguard scan ./demo-project

# 4. Автономное сканирование без отправки на сервер с выгрузкой JSON и SARIF 2.1.0
vanguard scan ./demo-project --no-upload --output-json report.json --output-sarif report.sarif.json

# 5. Просмотр проектов, статуса сканирования и экспорт серверного отчёта
vanguard projects
vanguard status
vanguard report <scan_id> --format sarif --output vanguard.sarif.json
```

---

## Основные Endpoints REST API (`/api/v1`)

| Метод | Endpoint | Назначение |
|---|---|---|
| `POST` | `/api/v1/auth/register` | Регистрация пользователя (`bcrypt`) |
| `POST` | `/api/v1/auth/login` | Авторизация (`web` -> JWT, `cli` -> ограниченный токен `vg_cli_...`) |
| `POST` | `/api/v1/auth/logout` | Немедленный отзыв текущей сессии (`revoked_tokens` / `cli_tokens`) |
| `POST` | `/api/v1/auth/cli-tokens` | Выпуск и управление отдельными токенами для CLI |
| `GET / POST` | `/api/v1/projects` | Список проектов (пагинация, поиск) и создание проекта |
| `GET / PATCH / DELETE` | `/api/v1/projects/{id}` | Карточка проекта, обновление метаданных и каскадное удаление |
| `POST` | `/api/v1/projects/{id}/scans` | Инициализация нового сканирования |
| `POST` | `/api/v1/scans/{id}/results` | Идемпотентная загрузка нормализованных результатов (`Idempotency-Key`) |
| `GET` | `/api/v1/scans/{id}` | Статус сканирования, сводка по уровням важности и состояния анализаторов |
| `GET` | `/api/v1/scans/{id}/compare?with={id2}` | Сравнение двух сканирований (`new`, `persisting`, `resolved`, `severity_delta`) |
| `GET` | `/api/v1/projects/{id}/findings` | Фильтрация находок по `severity`, `tool`, `status` и поиску по файлу/названию |
| `PATCH` | `/api/v1/findings/{id}` | Изменение статуса находки с записью в `finding_status_history` |
| `GET` | `/api/v1/scans/{id}/report?format=json\|sarif` | Экспорт полного отчёта в формате **JSON** или **SARIF 2.1.0** |

---

## Тестирование

```bash
pytest -c pytest.ini
```

Автоматизированный тестовый набор (`tests/`) покрывает все 4 обязательных контура:
- **`tests/unit/`** — парсеры Semgrep, Trivy, Gitleaks, обработка невалидного JSON, маппинг `raw_severity -> severity`, локальное маскирование секретов, детерминированный `fingerprint`, регистрация новых адаптеров.
- **`tests/integration/`** — полный жизненный цикл проектов/сканов/находок в БД, идемпотентность записи и защита `409 Conflict`, история статусов, сравнение двух сканирований, экспорт JSON и SARIF 2.1.0.
- **`tests/security/`** — полная межпользовательская изоляция (защита от IDOR), отзыв JWT при `logout`, проверка ограниченных scopes у CLI-токенов, серверное редактирование секретов и очистка логов.
- **`tests/cli/`** — работа `ScannerEngine` при успешном, частичном (`PARTIAL`) и аварийном (`FAILED`) завершении анализаторов, проверка строгого запуска `shell=False`.

---

## Структура репозитория

```text
vanguard/
├── .github/workflows/ci.yml   # GitHub Actions CI (Alembic + Pytest + TypeScript/Vite Build)
├── backend/                   # FastAPI REST API, SQLAlchemy 2.0, Alembic, Celery/Redis
├── cli/                       # Vanguard CLI, Scanner Engine, Adapters, Masker, Normalizer
├── frontend/                  # Security Operations Web Console (React + TS + Vite + Tailwind)
├── demo-project/              # Учебный уязвимый проект для демонстрации SAST / SCA / IaC / Secrets
├── docs/                      # Полная документация + векторные схемы и скриншоты
├── scripts/seed_demo.py       # Идемпотентная инициализация демо-стенда
├── tests/                     # Unit, Integration, Security и CLI тесты
└── docker-compose.yml         # Полная контейнерная инфраструктура
```

## Лицензия

Распространяется под лицензией [MIT](LICENSE).
