.PHONY: dev-backend dev-web dev-mobile test-backend test-web test-mobile build docker-up docker-down

dev-backend:
	cd backend/java && ./mvnw spring-boot:run

dev-web:
	pnpm run dev:web

dev-mobile:
	pnpm run dev:mobile

test-backend:
	cd backend/java && ./mvnw test -B

test-web:
	pnpm run test:web

test-mobile:
	pnpm run test:mobile

build:
	cd backend/java && ./mvnw package -DskipTests -B
	pnpm run build:packages
	pnpm run build:web

docker-up:
	docker compose up --build -d

docker-down:
	docker compose down
