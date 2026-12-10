.PHONY: dev-backend dev-web dev-mobile test-backend test-web test-mobile build docker-up docker-down

dev-backend:
	cd backend/java && ./mvnw spring-boot:run

dev-web:
	npm run dev:web

dev-mobile:
	npm run dev:mobile

test-backend:
	cd backend/java && ./mvnw test -B

test-web:
	npm run test:web

test-mobile:
	npm run test:mobile

build:
	cd backend/java && ./mvnw package -DskipTests -B
	npm run build:packages
	npm run build:web

docker-up:
	docker compose up --build -d

docker-down:
	docker compose down
