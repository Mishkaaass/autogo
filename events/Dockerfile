FROM python:3.14-slim@sha256:f57c4c23b985d95deea5bc5249e2f9c8a512b4cc9d5d3fd31900cbd2f5f0a604
RUN apt-get update && apt-get upgrade -y && apt-get install -y --no-install-recommends libpq5 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY requirements.txt .
RUN python -m pip install --no-cache-dir -r requirements.txt && python -m pip check && python -m venv /tmp/audit && /tmp/audit/bin/pip install --no-cache-dir pip-audit==2.10.1 && /tmp/audit/bin/pip-audit --strict -r requirements.txt && rm -rf /tmp/audit && python -m pip uninstall --yes pip
COPY contract.py worker.py ./
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
USER 1000:1000
ENTRYPOINT ["python","worker.py"]
