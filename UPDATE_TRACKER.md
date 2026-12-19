# Update & Tracker

## Latest update (Milestone B backend wired)

### Completed in this pass
- Fixed frontend transcript integration gap (Milestone A wiring):
  - `frontend/src/app/page.tsx` now calls `POST /transcribe` after S3 upload and passes `jobId` to `/add-recipe`.
  - `frontend/src/app/add-recipe/page.tsx` now polls `GET /transcription/{job_id}` and renders timestamped, seekable, editable transcript segments.
- Switched Whisper transcription to English translation output:
  - `backend/main.py` uses `faster_whisper.transcribe(..., task="translate")`.
  - Requires backend restart to take effect.
- Implemented Milestone B backend pipeline:
  - Added `POST /generate-recipe` in `backend/main.py`.
  - Uses **live transcription job** transcript (or edited segments passed in request), not demo fixture.
  - Downloads uploaded video from S3, extracts representative frames with ffmpeg.
  - Analyzes frames with Amazon Bedrock Nova Lite.
  - Produces validated structured recipe JSON (Pydantic) with evidence classification + uncertainty.
  - Returns transcript, visual observations, per-step visual evidence mapping, and recipe.
- Made recipe agent live-context capable:
  - `backend/app/recipe_agent.py` supports live transcript/visual observations context for real jobs.
  - Keeps demo-fixture fallback only for local demo mode when no live context is set.

### Files changed (key)
- `frontend/src/app/page.tsx`
- `frontend/src/app/add-recipe/page.tsx`
- `frontend/src/app/add-recipe/add-recipe.css`
- `backend/main.py`
- `backend/app/recipe_agent.py`
- `README.md`
- `PROJECT_OVERVIEW.md`
- `STEP_BY_STEP.md`

### Validation
- `python3 -m py_compile backend/main.py` ✅
- `python3 -m py_compile backend/app/recipe_agent.py` ✅
- `backend` import smoke test (`recipe_agent` symbols) ✅
- `frontend` build (`npx next build`) ✅

### Known caveats
- Backend job/visual stores are in-memory (restart clears them).
- `/transcribe` is synchronous and can be slow on CPU.
- Frame analysis depends on AWS Bedrock credentials/model access; endpoint degrades to uncertainty if visual analysis fails.
- Frontend still needs Milestone C UI (generate button + recipe/evidence rendering).

### Next
1. Restart backend and verify Milestone A in browser with `cooking_vid.mp4`.
2. Call `POST /generate-recipe` for that job and confirm JSON includes evidence + uncertainty.
3. Build Milestone C UI to display generated recipe and evidence badges.
