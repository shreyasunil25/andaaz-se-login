"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"

type EvidenceBadge = "speech+vision" | "speech-only" | "vision-only" | "uncertain"

type TranscriptSegment = { time: string; text: string }

type GeneratedStep = {
  id: number
  text: string
  start: number
  end: number
  speech: boolean
  vision: boolean
  uncertainty: string | null
}

type RecipeOverview = {
  title: string
  description: string
  totalSteps: number
}

type VisualObservation = {
  ingredients: string
  cookingVessel: string
  cookingAction: string
  changes: string
  uncertainties: string
}

/* ── Milestone C: Generate Recipe UI ─────────────────────────────── */

export default function AddRecipe() {
  const router = useRouter()

  // URL params: jobId, videoUrl, s3Key, title (from upload flow)
  const { searchParams } = new URL(window.location.href)
  const jobId = searchParams.get("jobId") || ""
  const videoUrl = searchParams.get("videoUrl") || ""
  const s3Key = searchParams.get("s3Key") || ""
  const defaultTitle = searchParams.get("title") || ""

  const [stepText, setStepText] = useState("")
  const [steps, setSteps] = useState<GeneratedStep[]>([])
  const [ingredients, setIngredients] = useState<{ id: number; name: string; quantity: string }[]>([
    { id: 1, name: "Carrots", quantity: "" },
    { id: 2, name: "Dal", quantity: "" }
  ])
  const [videoPlaying, setVideoPlaying] = useState(false)
  const [transcriptVisible, setTranscriptVisible] = useState(false)
  const [transcript, setTranscript] = useState<TranscriptSegment[]>([])
  const [playbackSpeed, setPlaybackSpeed] = useState("1x")
  const [captions, setCaptions] = useState(false)

  // Milestone C state
  const [generateRecipe, setGenerateRecipe] = useState<{
    jobId: string | null
    segments: GeneratedStep[] | null
    title: string
  } | null>(null)
  const [isGenerating, setIsGenerating] = useState(false)
  const [generationError, setGenerationError] = useState<string | null>(null)
  const [recipeOverview, setRecipeOverview] = useState<RecipeOverview | null>(null)
  const [generatedSteps, setGeneratedSteps] = useState<GeneratedStep[]>([])
  const [regenerateAllowed, setRegenerateAllowed] = useState(false)

  /* ── Load transcript from URL params or backend ──────────────────── */
  useEffect(() => {
    // Try to load transcript segments if we have a jobId
    if (jobId) {
      fetch(`http://localhost:8002/transcription/${jobId}`)
        .then((r) => r.json())
        .then((data) => {
          if (data.segments && data.segments.length > 0) {
            const segs: TranscriptSegment[] = data.segments.map(
              (s: any) => ({ time: `${s.start.toFixed(1)}`, text: s.text })
            )
            setTranscript(segs)
            // Build initial steps from transcript segments
            const initialSteps: GeneratedStep[] = data.segments.map(
              (s: any, i: number) => ({
                id: i + 1,
                text: s.text,
                start: s.start,
                end: s.end,
                speech: true,
                vision: false,
                uncertainty: null,
              })
            )
            setSteps(initialSteps)
            setGeneratedSteps(initialSteps)
          }
        })
        .catch(() => setTranscript([]))
    }
  }, [jobId])

  /* ── Show / hide transcript ─────────────────────────────────────── */
  const toggleTranscript = () => setTranscriptVisible(!transcriptVisible)

  /* ── Add a manual step ─────────────────────────────────────────── */
  const addStep = () => {
    const newStep: GeneratedStep = {
      id: steps.length + generatedSteps.length + 1,
      text: stepText || "New step",
      start: 0,
      end: 0,
      speech: true,
      vision: false,
      uncertainty: null,
    }
    setSteps((prev) => [...prev, newStep])
    setStepText("")
  }

  /* ── Add ingredient ─────────────────────────────────────────────── */
  const addIngredient = () => {
    setIngredients((prev) => [...prev, { id: prev.length + 1, name: "", quantity: "" }])
  }

  /* ── Generate recipe from backend ──────────────────────────────── */
  const handleGenerateRecipe = async () => {
    if (!jobId) {
      setGenerationError("No job ID found. Please upload a video first.")
      return
    }
    setIsGenerating(true)
    setGenerationError(null)

    try {
      const response = await fetch(`http://localhost:8002/generate-recipe`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          job_id: jobId,
          // Send edited segments from UI (if any); otherwise backend uses stored transcript
          segments: generateRecipe?.segments || null,
          max_frames: 6,
        }),
      })

      const data = await response.json()
      if (!response.ok) throw new Error(data.detail || "Recipe generation failed")

      setRecipeOverview({
        title: data.recipe?.recipe_title || data.agent_notes || "Generated Recipe",
        description: "",
        totalSteps: data.recipe?.total_steps || 0,
      })
      setGeneratedSteps(data.recipe?.steps || [])

      // Upgrade UI steps with evidence badges + uncertainties from the response
      const enhancedSteps: GeneratedStep[] = (data.recipe?.steps || []).map(
        (s: any, i: number) => {
          // Find corresponding visual observation
          const visualObs = data.visual_observations
            ? Object.values(data.visual_observations)[i] || null
            : null

          let badge: EvidenceBadge = "uncertain"
          if (s.speech && s.vision) badge = "speech+vision"
          else if (s.speech && !s.vision) badge = "speech-only"
          else if (!s.speech && s.vision) badge = "vision-only"
          else badge = "uncertain"

          let uncertainty = null
          if (s.uncertainty) uncertainty = s.uncertainty
          else if (visualObs?.uncertainties) uncertainty = visualObs.uncertainties
          else if (!s.text.trim()) uncertainty = "No step text"

          return {
            id: s.id || i + 1,
            text: s.text || "",
            start: s.start || 0,
            end: s.end || 0,
            speech: !!s.speech,
            vision: !!s.vision,
            uncertainty,
            // Add badge and visual info as metadata we'll display
            _badge: badge,
            _visualObs: visualObs,
          }
        }
      )
      setGeneratedSteps(enhancedSteps)
    } catch (err) {
      setGenerationError(
        err instanceof Error ? err.message : "Recipe generation failed"
      )
      setGeneratedSteps([])
    } finally {
      setIsGenerating(false)
    }
  }

  /* ── Regenerate recipe (after transcript edits) ──────────────────── */
  const handleRegenerate = () => {
    setGenerateRecipe({
      jobId,
      segments: generatedSteps.map((s) => ({
        id: s.id,
        text: s.text,
        start: s.start,
        end: s.end,
        speech: s.speech,
        vision: s.vision,
      })),
      title: recipeOverview?.title || defaultTitle,
    })
    setGeneratedSteps([])
    setRecipeOverview(null)
    setGenerationError(null)
  }

  /* ── Toggle evidence badge for a step (click to see details) ──── */
  const toggleStepDetail = (stepId: number) => {
    // Could expand/collapse visual details per step
  }

  /* ── Format evidence badge text ─────────────────────────────────── */
  const badgeLabel = (badge: EvidenceBadge) => {
    switch (badge) {
      case "speech+vision":
        return "Speech + Vision"
      case "speech-only":
        return "Speech only"
      case "vision-only":
        return "Vision only"
      case "uncertain":
        return "Uncertain"
      default:
        return "Unknown"
    }
  }

  /* ── Render evidence badge component ─────────────────────────────── */
  const EvidenceBadge = ({ badge }: { badge: EvidenceBadge }) => {
    const labels = {
      "speech+vision": "speech + vision",
      "speech-only": "speech only",
      "vision-only": "vision only",
      uncertain: "uncertain",
    }
    const colors = {
      "speech+vision": "bg-green-100 text-green-800",
      "speech-only": "bg-blue-100 text-blue-800",
      "vision-only": "bg-purple-100 text-purple-800",
      uncertain: "bg-red-100 text-red-800",
    }
    return (
      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs ${colors[badge]}`}>
        {labels[badge]}
      </span>
    )
  }

  /* ── Render a single step with evidence badge ─────────────────────── */
  const RenderStep = ({
    step,
    index,
  }: {
    step: GeneratedStep
    index: number
  }) => {
    const badge = step._badge || "uncertain"
    const visualObs = step._visualObs

    return (
      <div
        key={step.id}
        className="p-3 border rounded dark:border-gray-600 bg-gray-50 dark:bg-gray-800 mb-2"
      >
        <div className="flex items-start gap-3">
          {/* Step number + badge */}
          <div className="flex-1 min-w-0">
            <p className="font-medium text-gray-900 dark:text-gray-100 truncate">
              {step.text}
            </p>
            <p className="text-xs text-gray-500 dark:text-gray-400 truncate">
              {step.uncertainty || "—"}
            </p>
          </div>

          {/* Evidence badge */}
          <EvidenceBadge badge={badge} />

          {/* Visual observation link (if available) */}
          {visualObs && visualObs.ingredients
            ? (
              <div className="ml-3 text-xs text-gray-600 dark:text-gray-400">
                <button
                  onClick={() => {
                    // Seek video to this step's timestamp
                    const seekSec = Math.round(step.start)
                    // Scroll/video seek logic would go here
                    console.log(`Seeking video to ${seekSec}s`)
                  }}
                  title="Seek to frame">
                  👁️
                </button>
                {visualObs.ingredients}
              </div>
            )
            : null}
        </div>
      </div>
    )
  }

  /* ── Render recipe overview ─────────────────────────────────────── */
  const RenderRecipeOverview = () => {
    if (!recipeOverview) return null
    return (
      <div className="p-4 border rounded-lg dark:border-gray-700 mb-6">
        <h2 className="text-xl font-semibold text-gray-900 dark:text-gray-100 mb-2">
          {recipeOverview.title}
        </h2>
        <p className="text-gray-600 dark:text-gray-400">
          {recipeOverview.description || "A structured recipe generated from your video."}
        </p>
        <p className="text-sm text-gray-500 dark:text-gray-400">
          {recipeOverview.totalSteps} steps{' '}
          {generatedSteps.length > 0
            ? `${generatedSteps.filter((s) => s.speech || s.vision).length} with evidence`
            : "no steps yet"}
        </p>
      </div>
    )
  }

  /* ── Main return ───────────────────────────────────────────────── */
  return (
    <div className="flex flex-col min-h-screen bg-zinc-50 dark:bg-gray-900">
      <header className="border-b border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-800">
        <div className="max-w-7xl mx-auto flex h-16 items-center justify-between px-6">
          <div className="flex items-center gap-3">
            <span className="text-xl font-bold">Andaaz-Se</span>
          </div>
          <div className="flex items-center gap-4">
            <a href="/" className="text-sm text-gray-700 dark:text-gray-300 hover:text-black">Back to Home</a>
          </div>
        </div>
      </header>

      <main className="flex-1 p-6">
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3 max-w-7xl mx-auto">

          {/* Left side: Video player + transcript */}
          <div className="space-y-6">
            <div>
              <h2 className="text-xl font-medium text-gray-900 dark:text-gray-100">
                Recipe Video
              </h2>
              <div className="border rounded-lg dark:border-gray-700 overflow-hidden h-64">
                <img
                  className="w-full h-full object-cover"
                  src={videoUrl || "/next.svg"}
                  alt="Recipe video"
                  width={640}
                  height={360}
                />
              </div>
              <div className="mt-4 flex items-center gap-2 text-sm text-gray-600">
                <button className="flex items-center gap-1 px-3 py-1 rounded border border-gray-300 dark:border-gray-600">
                  ▶ Play
                </button>
                <span>0:00</span>
              </div>
              <div className="mt-4 flex items-center gap-2">
                <button className="px-3 py-1 rounded border border-gray-300 dark:border-gray-600 text-xs">
                  {playbackSpeed}
                </button>
                <button className="px-3 py-1 rounded border border-gray-300 dark:border-gray-600 text-xs ml-2">
                  {captions ? "CC" : "CC"}
                </button>
              </div>
            </div>

            <div>
              <h2 className="text-xl font-medium text-gray-900 dark:text-gray-100">
                Live Transcription
              </h2>
              {transcriptVisible ? (
                <div className="space-y-2 max-h-40 overflow-y-auto text-xs text-gray-600 dark:text-gray-400">
                  {transcript.map((seg, i) => (
                    <div key={i} className="flex gap-2">
                      <span className="w-16 text-mono">{seg.time}</span>
                      <span>{seg.text}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-gray-400 italic">Loading transcription...</p>
              )}
            </div>

            <div className="flex justify-end">
              <button
                onClick={toggleTranscript}
                className="px-4 py-2 bg-black text-white rounded hover:bg-gray-800 dark:hover:bg-gray-200 text-sm"
              >
                {transcriptVisible ? "Hide Transcript" : "Show Transcript"}
              </button>
            </div>
          </div>

          {/* Right side: Recipe generation + details */}
          <div className="space-y-6">

            {/* ── Generate Recipe Button ───────────────────────────── */}
            {jobId ? (
              <div>
                <button
                  onClick={handleGenerateRecipe}
                  disabled={isGenerating}
                  className="w-full px-4 py-3 rounded bg-amber-600 text-white text-sm font-medium transition hover:bg-amber-500 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {isGenerating
                    ? "Generating recipe…"
                    : "Generate Recipe"}
                </button>
                {generationError && (
                  <p role="alert" className="mt-2 text-sm text-red-700">
                    {generationError}
                  </p>
                )}
              </div>
            ) : (
              <p className="text-sm text-gray-500">Upload a video to generate a recipe.</p>
            )}

            {/* ── Recipe Overview (after generation) ───────────────── */}
            {recipeOverview && (
              <RenderRecipeOverview />
            )}

            {/* ── Generated Steps with Evidence Badges ───────────────── */}
            {generatedSteps.length > 0 && (
              <div>
                <h2 className="text-sm font-medium text-gray-600 dark:text-gray-400 uppercase tracking-wider mb-3">
                  Generated Recipe Steps
                </h2>
                <div className="space-y-3 max-h-80 overflow-y-auto">
                  {generatedSteps.map((step, i) => (
                    <RenderStep step={step} index={i} key={step.id} />
                  ))}
                </div>
              </div>
            )}

            {/* ── Steps & Ingredients (manual edit) ─────────────────── */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">

              {/* Steps (70%) */}
              <div>
                <h2 className="text-sm font-medium text-gray-600 dark:text-gray-400 uppercase tracking-wider mb-3">
                  Recipe Steps
                </h2>
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {steps.map((step) => (
                    <div
                      key={step.id}
                      className="p-3 border rounded dark:border-gray-600 bg-gray-50 dark:bg-gray-800"
                    >
                      <div className="flex items-start gap-2">
                        <span className="w-2 h-2 rounded-full bg-black flex-shrink-0 mt-1"/>
                        <span className="flex-1">{step.text}</span>
                      </div>
                    </div>
                  ))}
                  <button
                    onClick={addStep}
                    className="text-xs text-gray-400 hover:underline"
                  >
                    Add step
                  </button>
                </div>
              </div>

              {/* Ingredients (30%) */}
              <div>
                <h2 className="text-sm font-medium text-gray-600 dark:text-gray-400 uppercase tracking-wider mb-3">
                  Ingredients
                </h2>
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {ingredients.map((ing) => (
                    <div
                      key={ing.id}
                      className="p-3 border rounded dark:border-gray-600 bg-gray-50 dark:bg-gray-800"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={ing.name}
                          onChange={(e) =>
                            setIngredients(
                              ingredients.map((i) =>
                                i.id === ing.id ? { ...i, name: e.target.value } : i
                              )
                            )
                          }
                          className="flex-1 border rounded py-1 px-2 focus:outline-none focus:ring-2 focus:ring-black dark:bg-gray-700 dark:text-white"
                        />
                        <span>{ing.quantity ? `${ing.quantity}` : ""}</span>
                        <svg
                          className="w-4 h-4 text-gray-400"
                          viewBox="0 0 24 24"
                          fill="currentColor"
                        >
                          <path d="M12 2c1.1 0 2 .9 2 2s-.9 2-2 2-2-.9-2-2 2-.9 2-2m0-2C8.14 2 5 5.14 5 9.5S8.14 17 12 17s7-1.9 7-5.5S15.86 2 12 2Zm.997 8.586-4.95 4.95a1 1 0 0 1-1.414 0l-2.095-2.095a1 1 0 0 1 0-1.414l4.95-4.95a1 1 0 0 1 1.414 0l2.095 2.095Z"/>
                        </svg>
                      </div>
                    </div>
                  ))}
                  <button
                    onClick={addIngredient}
                    className="text-xs text-gray-400 hover:underline"
                  >
                    Add ingredient
                  </button>
                </div>
              </div>
            </div>

            {/* Footbar: add timestamps and tick button */}
            <div className="p-4 border-t border-gray-200 dark:border-gray-700">
              <div className="flex items-center justify-between">
                <p className="text-sm text-gray-600 dark:text-gray-400">
                  Add timestamps to link video segments with recipe steps
                </p>
                <div className="flex items-center gap-2">
                  <button className="px-4 py-2 bg-black text-white rounded hover:bg-gray-800 dark:hover:bg-gray-200 text-sm">
                    Add timestamps
                  </button>
                  <button className="px-4 py-2 bg-gray-200 text-gray-700 rounded hover:bg-gray-300 dark:hover:bg-gray-600 text-sm">
                    ✓
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}