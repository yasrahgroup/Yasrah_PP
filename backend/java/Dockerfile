# Build stage
FROM eclipse-temurin:17-jdk-focal AS build
WORKDIR /app

# Copy maven project files
COPY backend/java/mvnw .
COPY backend/java/pom.xml .
RUN chmod +x ./mvnw

# Skip tests for faster build, we'll test separately
RUN ./mvnw -B dependency:go-offline

# Copy source code
COPY backend/java/src ./src

# Build the application
RUN ./mvnw -B package -DskipTests

# Copy runtime artifact
FROM eclipse-temurin:17-jre-focal AS runtime
WORKDIR /app

# Create non-root user
RUN groupadd -r appuser && useradd -r -g appuser -m appuser

# Copy built artifact from build stage
COPY --from=build /app/target/yasrah-backend-*.jar app.jar

# Set ownership
RUN chown -R appuser:appuser /app

# Use non-root user
USER appuser

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
  CMD curl -f http://localhost:8000/actuator/health || exit 1

# Resource limits (set via docker run --mem --cpus or k8s resources)
# EXPOSE 8000

# Entry point
ENTRYPOINT ["java", "-XX:+UnlockExperimentalVMOptions", "-XX:+UseCGroupMemoryLimit", "-jar", "app.jar"]