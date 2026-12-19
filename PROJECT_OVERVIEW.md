# Andaaz Se - Project Overview (Updated)

## Project
**Andaaz Se** converts informal cooking videos into structured, evidence-aware recipe drafts.

Core idea: reconcile **speech evidence** (transcript) with **visual evidence** (video frames) and preserve uncertainty instead of guessing.

## Current architecture (implemented/prototyped)

```text
User -> Next.js frontend
  -> FastAPI /upload (presigned URL)
  -> Browser uploads video directly to S3
  -> FastAPI /transcribe (downloads from S3, ffmpeg audio extract, Faster-Whisper)
  -> Frontend polls /transcription/{job_id} and shows timestamped transcript

  -> FastAPI /generate-recipe (Milestone B)
       -> load live transcript for job (or edited segments)
       -> download same S3 video
       -> extract representative frames (ffmpeg)
       -> analyze frames with Amazon Bedrock Nova Lite
       -> generate structured recipe steps with evidence + uncertainty
       -> return validated Pydantic JSON
```

## AWS / tech used

- **Amazon S3**: video storage (presigned upload + backend download)
- **Amazon Bedrock Nova Lite**: frame-level visual cooking observations
- **Strands Agents + Pydantic**: recipe structuring / evidence-aware output schema
- **Faster-Whisper (local)**: speech-to-text transcription (English translation via `task="translate"`)
- **FastAPI + Next.js**: backend API and frontend UI

## Milestone status

### Milestone A — Transcription (mostly done)
- [x] S3 upload
- [x] Whisper transcription endpoint + job polling endpoint
- [x] Frontend displays timestamped transcript segments
- [x] Segment click seeks video
- [x] Transcript segments editable in UI (original copy preserved in state/draft)
- [ ] Browser E2E verification on a fresh run (recommended)

### Milestone B — Intelligence (backend wired)
- [x] `POST /generate-recipe` endpoint added
- [x] Uses live transcription job transcript (no demo fixture for live job)
- [x] Accepts edited segments from frontend (optional)
- [x] Extracts representative frames from uploaded S3 video
- [x] Sends frames to Bedrock Nova Lite for visual observations
- [x] Produces structured recipe JSON with evidence classification + uncertainty
- [x] Best-effort fallback when visual analysis fails (returns recipe with uncertainty)

### Milestone C — Product UI (next)
- [ ] "Generate recipe" button in frontend
- [ ] Render recipe overview / ingredients / steps
- [ ] Show evidence badges (speech+vision / speech-only / visual-only / uncertain)
- [ ] Show visual observations and missing/uncertain fields clearly
- [ ] Regenerate from edited transcript

## Evidence model (core differentiator)

Each step carries evidence metadata:
- `speech`: transcript supports the step
- `vision`: visual observation supports the step
- `classification`: `speech_supported | speech_only | vision_only | uncertain`
- `uncertainty`: explicit note when evidence is missing/conflicting

This is intentional: the system should not invent missing quantities/details to look complete.
