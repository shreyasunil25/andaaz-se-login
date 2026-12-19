"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import "./add-recipe.css"
import ProfileMenu from "../../components/ProfileMenu"

type Timestamp = {
  id: number
  time: number
  text: string
}

type Ingredient = {
  id: number
  name: string
  quantity: string
  unit: string
}

type TranscriptSegment = {
  start: number
  end: number
  text: string
}

function formatTime(seconds: number) {
  const value = Math.max(0, Math.floor(seconds || 0))
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, "0")}`
}

export default function AddRecipePage() {
  const router = useRouter()
  const videoRef = useRef<HTMLVideoElement>(null)

  const [videoUrl, setVideoUrl] = useState("")
  const [s3Key, setS3Key] = useState("")
  const [title, setTitle] = useState("")
  const [transcript, setTranscript] = useState("")
  const [status, setStatus] = useState("waiting")
  const [jobId, setJobId] = useState("")
  const [transcriptSegments, setTranscriptSegments] = useState<TranscriptSegment[]>([])
  const [originalTranscriptSegments, setOriginalTranscriptSegments] = useState<TranscriptSegment[]>([])
  const [transcriptError, setTranscriptError] = useState("")
  const [currentTime, setCurrentTime] = useState(0)
  const [timestamps, setTimestamps] = useState<Timestamp[]>([])
  const [timestampText, setTimestampText] = useState("")
  const [steps, setSteps] = useState<string[]>([])
  const [ingredients, setIngredients] = useState<Ingredient[]>([])
  const [saved, setSaved] = useState(false)
  const [recipeData, setRecipeData] = useState<any>(null)
  const [isGenerating, setIsGenerating] = useState(false)
  const [generateError, setGenerateError] = useState("")

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)

    setVideoUrl(params.get("videoUrl") || "")
    setS3Key(params.get("s3Key") || "")
    setTitle(params.get("title") || "")

    // Optional data supplied by the backend.
    const receivedTranscript = params.get("transcription")
    if (receivedTranscript) setTranscript(receivedTranscript)

    const receivedStatus = params.get("transcriptionStatus")
    if (receivedStatus) setStatus(receivedStatus)

    const receivedJobId = params.get("jobId") || params.get("job_id")
    if (receivedJobId) {
      setJobId(receivedJobId)
      setStatus("processing")
    }

    const receivedTimestamps = params.get("timestamps")
    if (receivedTimestamps) {
      try {
        setTimestamps(JSON.parse(receivedTimestamps))
      } catch {
        console.error("Invalid timestamp data")
      }
    }
  }, [])

  useEffect(() => {
    if (!jobId) return

    let cancelled = false
    let intervalId: ReturnType<typeof setInterval> | null = null

    const fetchTranscript = async () => {
      try {
        const res = await fetch(`http://localhost:8002/transcription/${jobId}`)
        const data = await res.json()

        if (!res.ok) {
          throw new Error(data.detail || "Could not fetch transcription.")
        }

        if (cancelled) return

        if (data.status === "completed") {
          const segments: TranscriptSegment[] = Array.isArray(data.segments) ? data.segments : []
          setTranscriptSegments(segments)
          setOriginalTranscriptSegments(segments)
          setTranscript(segments.map((s) => s.text).join("\n"))
          setStatus("completed")
          setTranscriptError("")
          if (intervalId) clearInterval(intervalId)
        } else if (data.status === "failed") {
          setStatus("failed")
          setTranscriptError("Transcription failed.")
          if (intervalId) clearInterval(intervalId)
        } else {
          setStatus("processing")
        }
      } catch (err) {
        if (cancelled) return
        setStatus("failed")
        setTranscriptError(err instanceof Error ? err.message : "Could not fetch transcription.")
        if (intervalId) clearInterval(intervalId)
      }
    }

    fetchTranscript()
    intervalId = setInterval(fetchTranscript, 3000)

    return () => {
      cancelled = true
      if (intervalId) clearInterval(intervalId)
    }
  }, [jobId])

  const addTimestamp = () => {
    const time = videoRef.current?.currentTime ?? 0

    setTimestamps(items =>
      [...items, {
        id: Date.now(),
        time,
        text: timestampText.trim() || "Add cooking instruction"
      }].sort((a, b) => a.time - b.time)
    )

    setTimestampText("")
    setSaved(false)
  }

  const updateTimestamp = (id: number, text: string) => {
    setTimestamps(items =>
      items.map(item => item.id === id ? { ...item, text } : item)
    )
    setSaved(false)
  }

  const updateTranscriptSegment = (index: number, text: string) => {
    setTranscriptSegments((items) => {
      const next = items.map((item, i) => (i === index ? { ...item, text } : item))
      setTranscript(next.map((s) => s.text).join("\n"))
      return next
    })
    setSaved(false)
  }

  const deleteTimestamp = (id: number) => {
    setTimestamps(items => items.filter(item => item.id !== id))
    setSaved(false)
  }

  const addStep = () => {
    setSteps(items => [...items, ""])
    setSaved(false)
  }

  const updateStep = (index: number, value: string) => {
    setSteps(items => items.map((item, i) => i === index ? value : item))
    setSaved(false)
  }

  const addIngredient = () => {
    setIngredients(items => [
      ...items,
      { id: Date.now(), name: "", quantity: "", unit: "" }
    ])
    setSaved(false)
  }

  const updateIngredient = (
    id: number,
    field: keyof Ingredient,
    value: string
  ) => {
    setIngredients(items =>
      items.map(item =>
        item.id === id ? { ...item, [field]: value } : item
      )
    )
    setSaved(false)
  }

  const saveRecipe = () => {
    const recipe = {
      title,
      videoUrl,
      s3Key,
      transcript,
      transcriptSegments,
      originalTranscriptSegments,
      timestamps,
      steps,
      ingredients
    }

    try {
      localStorage.setItem("andaaz-draft-recipe", JSON.stringify(recipe))
      setSaved(true)
    } catch {
      alert("Unable to save the draft in this browser.")
    }
  }

  const generateRecipe = async () => {
    if (!jobId) return

    setIsGenerating(true)
    setGenerateError("")
    setRecipeData(null)

    try {
      const res = await fetch(`http://localhost:8002/generate-recipe`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          job_id: jobId,
          segments: transcriptSegments.map((s) => ({
            start: s.start,
            end: s.end,
            text: s.text
          }))
        }),
      })

      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.detail || "Recipe generation failed.")
      }

      setRecipeData(data)
    } catch (err) {
      setGenerateError(
        err instanceof Error ? err.message : "Recipe generation failed."
      )
    } finally {
      setIsGenerating(false)
    }
  }

  return (
    <main className="recipe-editor-shell">

      {/* HEADER */}
 <header className="editor-header">
  <div className="header-left">
    <button onClick={() => router.push("/")}>
      ←
    </button>

    <h1>Andaaz - Se</h1>
  </div>

  <ProfileMenu />
</header>

      {/* RECIPE TITLE */}
      <section className="recipe-title-wrap">
        <input
          value={title}
          onChange={e => {
            setTitle(e.target.value)
            setSaved(false)
          }}
          placeholder="Add Title"
          aria-label="Recipe title"
        />
      </section>

      {/* VIDEO + TRANSCRIPTION */}
      <section className="editor-workspace">

        <div className="video-column">
          <div className="video-frame">
            {videoUrl ? (
              <video
                ref={videoRef}
                src={videoUrl}
                controls
                playsInline
                className="recipe-video"
                onTimeUpdate={e => setCurrentTime(e.currentTarget.currentTime)}
              />
            ) : (
              <div className="video-empty">
                <span className="video-empty-icon">▶</span>
                <p>Uploaded video will appear here</p>
                <span>No video URL received</span>
              </div>
            )}
          </div>

          <div className="video-caption-row">
            <span>{s3Key ? s3Key.split("/").pop() : "Recipe video"}</span>
            <span>{formatTime(currentTime)}</span>
          </div>
        </div>

        <aside className="transcription-column">

          <div className="transcription-heading">
            <h2>Transcription</h2>

            {status === "processing" && (
              <span className="loading-spinner" />
            )}

            {status === "completed" && (
              <span className="status-completed">✓ Completed</span>
            )}

            {status === "failed" && (
              <span className="status-failed">Failed</span>
            )}
          </div>

          <div className="transcript-panel">
            {transcriptSegments.length > 0 ? (
              <div className="transcript-segments">
                {transcriptSegments.map((segment, index) => (
                  <div className="transcript-segment" key={`${segment.start}-${segment.end}-${index}`}>
                    <button
                      type="button"
                      className="timestamp-time"
                      onClick={() => {
                        if (videoRef.current) videoRef.current.currentTime = segment.start
                      }}
                    >
                      {formatTime(segment.start)} - {formatTime(segment.end)}
                    </button>
                    <textarea
                      value={segment.text}
                      onChange={(e) => updateTranscriptSegment(index, e.target.value)}
                      aria-label={`Transcript segment ${index + 1}`}
                    />
                  </div>
                ))}
              </div>
            ) : transcript ? (
              <p>{transcript}</p>
            ) : (
              <p className="timestamp-empty">
                {status === "processing" && "Processing transcript..."}
                {status === "failed" && (transcriptError || "Transcription failed.")}
                {status !== "processing" && status !== "failed" && "Transcription will appear here when received from the backend."}
              </p>
            )}
          </div>

          <h3 className="timestamps-title">Timestamps</h3>

          <div className="timestamps-panel">
            {timestamps.length === 0 && (
              <p className="timestamp-empty">
                No timestamps yet. Add one using the button below.
              </p>
            )}

            {timestamps.map(item => (
              <div className="timestamp-item" key={item.id}>
                <button
                  className="timestamp-time"
                  onClick={() => {
                    if (videoRef.current) {
                      videoRef.current.currentTime = item.time
                    }
                  }}
                >
                  {formatTime(item.time)}
                </button>

                <input
                  value={item.text}
                  onChange={e => updateTimestamp(item.id, e.target.value)}
                  aria-label="Timestamp description"
                />

                <button
                  className="delete-button"
                  onClick={() => deleteTimestamp(item.id)}
                  aria-label="Delete timestamp"
                >
                  ×
                </button>
              </div>
            ))}
          </div>

          <input
            className="timestamp-entry"
            value={timestampText}
            onChange={e => setTimestampText(e.target.value)}
            placeholder="Describe cooking action..."
          />
        </aside>
      </section>

      {/* STEPS + INGREDIENTS */}
      <section className="recipe-content-grid">

        <div className="steps-section">
          <h2>Steps</h2>

          <div className="steps-list">
            {steps.map((step, index) => (
              <div className="step-row" key={index}>
                <span className="step-number">{index + 1}</span>

                <input
                  value={step}
                  onChange={e => updateStep(index, e.target.value)}
                  placeholder="Enter cooking step..."
                  aria-label={`Step ${index + 1}`}
                />

                <button
                  className="delete-button"
                  onClick={() => {
                    setSteps(items => items.filter((_, i) => i !== index))
                    setSaved(false)
                  }}
                  aria-label="Delete step"
                >
                  ×
                </button>
              </div>
            ))}
          </div>

          <button className="text-add-button" onClick={addStep}>
            + Add step
          </button>
        </div>

        <div className="ingredients-section">
          <h2>Ingredients</h2>

          <div className="ingredients-list">
            {ingredients.map(item => (
              <div className="ingredient-row" key={item.id}>
                <input
                  value={item.name}
                  onChange={e => updateIngredient(item.id, "name", e.target.value)}
                  placeholder="Ingredient"
                />

                <input
                  value={item.quantity}
                  onChange={e => updateIngredient(item.id, "quantity", e.target.value)}
                  placeholder="Quantity"
                />

                <input
                  value={item.unit}
                  onChange={e => updateIngredient(item.id, "unit", e.target.value)}
                  placeholder="Unit"
                />

                <button
                  className="delete-button"
                  onClick={() => {
                    setIngredients(items => items.filter(i => i.id !== item.id))
                    setSaved(false)
                  }}
                  aria-label="Delete ingredient"
                >
                  ×
                </button>
              </div>
            ))}
          </div>

          <button className="text-add-button" onClick={addIngredient}>
            + Add ingredient
          </button>
        </div>
      </section>

      {/* MILESTONE C: GENERATED RECIPE */}
      {recipeData && (
        <section className="generated-recipe-section">
          <h2>Generated Recipe</h2>

          <div className="recipe-overview">
            <h3>{recipeData.recipe.recipe_title || "Generated Recipe"}</h3>
            <p className="recipe-description">
              {recipeData.agent_notes || ""}
            </p>
          </div>

          <div className="recipe-details-grid">
            <div className="recipe-ingredients">
              <h3>Ingredients</h3>
              {recipeData.recipe.steps.map((step: any, i: number) => (
                <div key={i}>
                  {step.ingredients && step.ingredients.length > 0 && (
                    <p>
                      {step.ingredients
                        .map((ing: any) => ing.name)
                        .join(", ")}&nbsp;·&nbsp;Confidence: {step.evidence.confidence}
                    </p>
                  )}
                </div>
              ))}
            </div>

            <div className="recipe-steps">
              {recipeData.recipe.steps.map((step: any, i: number) => (
                <div
                  key={i}
                  className="step-card"
                  onClick={() => {
                    if (videoRef.current) {
                      const ts = step.timestamp || 0
                      videoRef.current.currentTime = ts
                    }
                  }}
                >
                  <div className="step-info">
                    <span className="step-number">{i + 1}</span>
                    <strong>{step.instruction}</strong>
                  </div>

                  <div className="step-evidence">
                    <span
                      className={`evidence-badge ${step.evidence.classification}`}
                    >
                      {step.evidence.classification}
                    </span>

                    {step.uncertainty && step.uncertainty !== "None" && (
                      <span className="uncertainty-note">
                        {step.uncertainty}
                      </span>
                    )}
                  </div>

                  <div className="step-timestamp">
                    {formatTime(step.timestamp)}s
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* FIXED FOOTER */}
      <footer className="recipe-editor-footer">
        <button
          className="add-timestamp-button"
          onClick={addTimestamp}
        >
          + Add Timestamp · {formatTime(currentTime)}
        </button>

        <div className="save-area">
          {saved && <span className="saved-message">Draft saved</span>}

          <button
            className="save-recipe-button"
            onClick={saveRecipe}
            aria-label="Save recipe"
            title="Save recipe"
          >
            ✓
          </button>
        </div>

        {jobId && !isGenerating && (
          <button
            className="generate-recipe-button"
            onClick={generateRecipe}
            disabled={transcriptSegments.length === 0}
            aria-label="Generate recipe"
          >
            {isGenerating ? "Generating…" : "Generate Recipe"}
          </button>
        )}
      </footer>

    </main>
  )
}