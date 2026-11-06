FROM python:3.12-slim AS base

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_LINK_MODE=copy \
    UV_PROJECT_ENVIRONMENT=/app/.venv \
    PATH="/app/.venv/bin:${PATH}"

# Install uv
COPY --from=ghcr.io/astral-sh/uv:0.5.18 /uv /uvx /usr/local/bin/

WORKDIR /app

# Install deps first (better layer caching)
COPY pyproject.toml uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project

# Copy application code
COPY app ./app
COPY alembic ./alembic
COPY alembic.ini ./
# The projects table starts empty on a fresh volume and the SQL tool is only
# as good as its rows, so the seed script ships with the image and is run once
# after the first deploy.
COPY scripts ./scripts

# Install the project itself
RUN uv sync --frozen --no-dev

# Created so the image runs with no volume attached too; in production this is
# a mount point — a Fly volume, or an Azure Files share on Container Apps.
RUN mkdir -p /data

ENV DATABASE_URL=sqlite+aiosqlite:////data/mason.db

EXPOSE 8000

# Run migrations, then start the server
# PORT is honoured so the same image runs anywhere that picks the port for you
# (Container Apps, App Service, Cloud Run). 8000 when nothing says otherwise.
CMD ["sh", "-c", "alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --forwarded-allow-ips=*"]
