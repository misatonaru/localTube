FROM python:3.14-slim

COPY --from=ghcr.io/astral-sh/uv:0.12.3 /uv /uvx /bin/

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PROJECT_ENVIRONMENT=/app/.venv

WORKDIR /app

RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        ffmpeg \
        ca-certificates \
    && rm -rf /var/lib/apt/lists/*

ARG APP_UID=1000
ARG APP_GID=982

RUN groupadd --force --non-unique --gid ${APP_GID} app \
    && useradd --no-log-init --non-unique \
        --uid ${APP_UID} \
        --gid ${APP_GID} \
        --home-dir /home/app \
        --create-home \
        app

COPY pyproject.toml uv.lock .python-version ./

RUN uv sync --frozen --no-dev --no-install-project

COPY . .

RUN mkdir -p /app/data /app/cache \
    && chown -R app:app /app

USER app

EXPOSE 8000

CMD ["sh", "-c", "uv run alembic upgrade head && uv run uvicorn app.main:app --host 0.0.0.0 --port 8000"]