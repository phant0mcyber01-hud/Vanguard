.PHONY: up down test build-web seed

up:
	docker compose up --build -d

down:
	docker compose down

test:
	pytest -c pytest.ini

build-web:
	npm --prefix frontend run build

seed:
	python scripts/seed_demo.py
