# Andaaz Se — Step-by-Step Plan (Updated)

## Milestones

| Milestone | Definition of done | Status |
|---|---|---|
| A — Transcription | Upload real video and see actual transcript in frontend | ✅ Wired (verify in browser) |
| B — Intelligence | Uploaded video transcript + visual observations produce validated recipe | ✅ Backend wired |
| C — Product | Generated recipe/timestamps/evidence/uncertainty visible and editable in frontend | 🟡 Next |

## Milestone A (done/wired)

- [x] Frontend uploads to S3 via presigned URL (`/upload`)
- [x] Frontend calls `/transcribe` after upload
- [x] Backend transcribes S3 video with Faster-Whisper (`task="translate"`, English output)
- [x] Frontend polls `/transcription/{job_id}` and renders timestamped segments
- [x] Clicking a segment seeks the video
- [x] Segment text is editable (original segments preserved separately)

### A verification checklist (manual)
- [ ] Upload `cooking_vid.mp4` in browser
- [ ] Transcript appears automatically
- [ ] Timestamps seek correctly
- [ ] Refresh preserves `jobId` view while backend process is alive

## Milestone B (backend wired in this pass)

- [x] Add `POST /generate-recipe` (FastAPI)
- [x] Accept `job_id` and optional edited `segments`
- [x] Load live transcript from in-memory transcription job (no fixture for real jobs)
- [x] Download uploaded video from S3
- [x] Extract representative frames with ffmpeg
- [x] Analyze frames with Bedrock Nova Lite
- [x] Generate structured recipe steps with evidence + uncertainty (Pydantic validated)
- [x] Return visual observations + recipe JSON to frontend

### B remaining hardening (if time)
- [ ] Persist jobs/recipes (currently in-memory)
- [ ] Better frame selection (scene changes / action peaks)
- [ ] Stronger ingredient normalization and quantity extraction
- [ ] Async background processing + status endpoint for recipe generation

## Milestone C (next implementation)

- [ ] Add "Generate Recipe" button on add-recipe page
- [ ] Call `POST /generate-recipe` with `job_id` and edited segments
- [ ] Render recipe overview + ingredient list + step cards
- [ ] Show evidence badges and uncertainty notes per step
- [ ] Show linked frame timestamp / visual observation per step
- [ ] Allow edit + regenerate

## Demo priority (hackathon)
1. Verify Milestone A in browser with real video
2. Call `/generate-recipe` on that same job and inspect JSON
3. Build minimal Milestone C UI to make evidence/uncertainty visible
