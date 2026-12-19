# Andaaz Se

Andaaz Se turns an informal cooking video into a structured, evidence-aware recipe draft.

It combines:
- **What the cook says** (Whisper transcription, timestamped)
- **What the video shows** (frame extraction + Amazon Bedrock Nova Lite vision)
- **Evidence reconciliation** (Strands agent + deterministic evidence classification)

The goal is not just “AI recipe generation”, but a recipe that is traceable to transcript/video evidence and explicit about uncertainty.

## Current status (Milestone B backend wired)

| Milestone | Status | Notes |
|---|---|---|
| A — Transcription | ✅ Wired (needs browser E2E confirmation) | Upload → S3 presigned URL → Whisper transcription → frontend polls and displays timestamped segments |
| B — Intelligence | ✅ Backend wired | `POST /generate-recipe` uses live job transcript + extracted S3 video frames + Bedrock Nova Lite + Strands/Pydantic recipe generation |
| C — Product UI | 🟡 Partial | Transcript UI exists; generated recipe/evidence/uncertainty UI still needs to be rendered in frontend |

## What works now

- **S3 upload** via FastAPI presigned URL (`POST /upload`) and browser direct PUT.
- **Automatic transcription** via local Faster-Whisper (`POST /transcribe`) with job polling (`GET /transcription/{job_id}`).
- **English transcript output**: Whisper runs with `task="translate"` (detected source language is returned as metadata). Restart backend to apply this change.
- **Frontend transcript view**: timestamped segments, seek-on-click, editable segment text (original segments preserved in draft state).
- **Recipe generation API (Milestone B)**: `POST /generate-recipe` builds a structured recipe from the live transcription job (not demo fixture), including evidence labels and uncertainty.

## API (backend)

- `POST /upload` — returns presigned S3 upload URL + `s3_key`
- `POST /transcribe` — body `{ "s3_key": "videos/..." }`; transcribes S3 video audio and returns `job_id` + segments
- `GET /transcription/{job_id}` — returns transcript status/segments/language/s3_key
- `POST /generate-recipe` — body `{ "job_id": "...", "segments"?: [...], "max_frames"?: 6 }`
  - uses live job transcript (or edited segments passed in)
  - extracts representative frames from the S3 video
  - analyzes frames with Amazon Bedrock Nova Lite
  - returns validated structured recipe JSON with evidence/uncertainty + visual observations

## Local run

### Backend
```bash
cd backend
uvicorn main:app --host 0.0.0.0 --port 8000
```

### Frontend
```bash
cd frontend
npm install
npm run dev -- --hostname 127.0.0.1 --port 3001
```

Open `http://127.0.0.1:3001`.

## Notes / caveats

- Transcription and recipe jobs are stored **in-memory** (lost on backend restart).
- `/transcribe` is currently synchronous (can take a while on CPU).
- Bedrock/S3 calls require valid AWS credentials and region/model access.
- Visual evidence is best-effort: if frame analysis fails, recipe generation still returns with uncertainty.
- This is a hackathon prototype; the core differentiator is evidence-grounded, uncertainty-preserving recipe reconstruction.
