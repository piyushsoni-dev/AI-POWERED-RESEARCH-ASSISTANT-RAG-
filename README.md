# AI-Powered Research Assistant

FastAPI + PostgreSQL + React research assistant with a lightweight default runtime and optional ML extras for semantic retrieval.

## What it does

- Ingests documents into PostgreSQL
- Searches the corpus through the API and UI
- Generates contextual chat answers from retrieved passages
- Ships with a one-click demo seed document in the frontend

## Docker Run

Start the stack:

```bash
docker compose up -d --build
```

Check service status:

```bash
docker compose ps
```

Health check:

```bash
curl http://localhost:8000/api/health
```

## Local Backend Run

The backend uses the lightweight default requirements in `backend/requirements.txt`.

```powershell
Set-Location "c:\Users\Piyush\dev\AI POWERED RESEARCH ASSISTANT (RAG)\backend"
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
$env:DATABASE_URL="postgresql+psycopg2://postgres:postgres@localhost:5432/research_assistant"
python -m uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

If you want the optional ML stack, install `backend/requirements-ml.txt` in a separate environment.

## Local Frontend Run

```powershell
Set-Location "c:\Users\Piyush\dev\AI POWERED RESEARCH ASSISTANT (RAG)\frontend"
npm install
npm run dev
```

Open the app at `http://localhost:5173` and use the `Load demo document` button to seed a sample document, search it, and generate a chat response.

## Demo Flow

1. Start the backend and frontend.
2. Open the UI.
3. Click `Load demo document`.
4. Review the search results and the generated chat answer.
