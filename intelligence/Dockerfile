FROM python:3.13-slim
WORKDIR /app
RUN addgroup --system clientsphere && adduser --system --ingroup clientsphere clientsphere
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY app ./app
COPY prompts ./prompts
COPY sample_data ./sample_data
RUN chown -R clientsphere:clientsphere /app
USER clientsphere
EXPOSE 8000
HEALTHCHECK --interval=15s --timeout=5s --retries=3 CMD python -c "import urllib.request; urllib.request.urlopen('http://localhost:8000/health')"
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
