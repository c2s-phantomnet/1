# Multi-stage build for security and size optimization
FROM python:3.11-slim as builder

# Install build dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc \
    g++ \
    && rm -rf /var/lib/apt/lists/*

# Create virtual environment
RUN python -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"

# Copy and install Python dependencies
COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip && \
    pip install --no-cache-dir -r requirements.txt

# Production stage
FROM python:3.11-slim

# Install runtime dependencies and security updates
RUN apt-get update && apt-get install -y --no-install-recommends \
    curl \
    && rm -rf /var/lib/apt/lists/* \
    && apt-get clean

# Create non-root user for security
RUN groupadd -r phantomnet && useradd -r -g phantomnet -s /bin/false phantomnet

# Copy virtual environment from builder
COPY --from=builder /opt/venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"

# Set working directory
WORKDIR /app

# Copy application code with proper ownership
COPY --chown=phantomnet:phantomnet . .

# Create necessary directories with proper permissions
RUN mkdir -p /app/logs /app/data /certs && \
    chown -R phantomnet:phantomnet /app /certs

# Make entrypoint executable
RUN chmod +x entrypoint.sh

# Set environment variables
ENV PYTHONPATH=/app \
    PYTHONUNBUFFERED=1 \
    SSL_CERT_PATH=/certs/fullchain.pem \
    SSL_KEY_PATH=/certs/privkey.pem \
    DATABASE_URL=sqlite:////app/data/phantom_c2.db \
    LOG_FILE=/app/logs/phantom.log

# Expose port 8443 for HTTPS
EXPOSE 8443

# Add health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
    CMD curl -k -f https://localhost:8443/health || exit 1

# Switch to non-root user
USER phantomnet

# Run entrypoint script
ENTRYPOINT ["./entrypoint.sh"]

