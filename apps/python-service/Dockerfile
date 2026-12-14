FROM python:3.12-slim
WORKDIR /app
COPY apps/python-service/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY apps/python-service/app ./app
EXPOSE 8000
HEALTHCHECK --interval=15s --timeout=5s --retries=3 CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health')" || exit 1
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
