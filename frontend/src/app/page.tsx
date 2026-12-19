
"use client"

import { useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import ProfileMenu from "../components/ProfileMenu"

type Recipe = {
  id: number
  title: string
  description: string
  duration: string
  image: string
  favorite: boolean
}

const starterRecipes: Recipe[] = [
  {
    id: 1,
    title: "Gajar Halwa",
    description:
      "Rich, slow-cooked carrot pudding with nuts and a hint of cardamom.",
    duration: "30 min",
    image:
      "https://images.unsplash.com/photo-1601050690117-94f5f6fa8bd7?auto=format&fit=crop&w=1000&q=85",
    favorite: false,
  },
  {
    id: 2,
    title: "Upma",
    description:
      "A comforting South Indian breakfast made with roasted semolina.",
    duration: "15 min",
    image:
      "https://images.unsplash.com/photo-1626132647523-66f5bf380027?auto=format&fit=crop&w=1000&q=85",
    favorite: false,
  },
  {
    id: 3,
    title: "Poha",
    description:
      "Light, flavourful flattened rice tossed with spices and peanuts.",
    duration: "15 min",
    image:
      "https://images.unsplash.com/photo-1606491956689-2ea866880c84?auto=format&fit=crop&w=1000&q=85",
    favorite: false,
  },
]

function StarIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-[19px] w-[19px]"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m12 3 2.75 5.57 6.15.9-4.45 4.34 1.05 6.13L12 17.05l-5.5 2.89 1.05-6.13L3.1 9.47l6.15-.9L12 3Z" />
    </svg>
  )
}

export default function Home() {
  const router = useRouter()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [recipes, setRecipes] = useState<Recipe[]>(() => {
    // Restore favorite status from localStorage, fallback to starterRecipes
    const stored = localStorage.getItem("andaaz-se-favorites")
    if (stored) {
      const parsed = JSON.parse(stored)
      // Merge stored favorites with starterRecipes, preserving IDs
      return starterRecipes.map((r) => ({
        ...r,
        favorite: parsed[r.id] !== undefined ? parsed[r.id] : r.favorite,
      }))
    }
    return starterRecipes
  })
  const [viewMode, setViewMode] = useState<"all" | "starred">("all")
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState("")

  // Read saved view preference after mounting.
  useEffect(() => {
    const savedMode = localStorage.getItem("andaaz-se-view-mode")

    if (savedMode === "all" || savedMode === "starred") {
      setViewMode(savedMode)
    }
  }, [])

  // Save view preference.
  useEffect(() => {
    localStorage.setItem("andaaz-se-view-mode", viewMode)
  }, [viewMode])

  // Persist favorite status to localStorage whenever recipes change.
  useEffect(() => {
    const toStore = recipes.reduce((acc, r) => {
      acc[r.id] = r.favorite
      return acc
    }, {} as Record<number, boolean>)
    localStorage.setItem("andaaz-se-favorites", JSON.stringify(toStore))
  }, [recipes])

  const toggleFavorite = (id: number) => {
    setRecipes((current) =>
      current.map((recipe) =>
        recipe.id === id
          ? { ...recipe, favorite: !recipe.favorite }
          : recipe
      )
    )
  }

  const displayedRecipes =
    viewMode === "starred"
      ? recipes.filter((recipe) => recipe.favorite)
      : recipes

  const handleRecipeUpload = async (file?: File) => {
    if (!file) return

    if (!file.type.startsWith("video/")) {
      setUploadError("Please select a video file.")
      return
    }

    setUploading(true)
    setUploadError("")

    try {
      // 1. Request AWS presigned URL.
      const response = await fetch("http://localhost:8000/upload", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          filename: file.name,
          content_type: file.type || "video/mp4",
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || "Could not prepare upload.")
      }

      if (!data.presigned_url || !data.s3_key) {
        throw new Error("Invalid upload response from backend.")
      }

      // 2. Upload video directly to AWS S3.
      const uploadResponse = await fetch(data.presigned_url, {
        method: "PUT",
        headers: {
          "Content-Type": file.type || "video/mp4",
        },
        body: file,
      })

      if (!uploadResponse.ok) {
        throw new Error("AWS video upload failed.")
      }

      // 3. Start transcription.
      const transcribeResponse = await fetch(
        "http://localhost:8000/transcribe",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            s3_key: data.s3_key,
          }),
        }
      )

      const transcribeData = await transcribeResponse.json()

      if (!transcribeResponse.ok) {
        throw new Error(
          transcribeData.detail || "Transcription failed."
        )
      }

      if (!transcribeData.job_id) {
        throw new Error("Backend did not return a transcription job ID.")
      }

      // 4. Create local video preview.
      const videoUrl = URL.createObjectURL(file)

      // 5. Navigate to recipe editor.
      const params = new URLSearchParams({
        videoUrl,
        s3Key: data.s3_key,
        title: file.name
          .replace(/\.[^.]+$/, "")
          .replace(/[-_]/g, " "),
        jobId: transcribeData.job_id,
      })

      router.push(`/add-recipe?${params.toString()}`)
    } catch (error) {
      setUploadError(
        error instanceof Error
          ? error.message
          : "Video upload failed."
      )
    } finally {
      setUploading(false)
    }
  }

  return (
    <main className="dashboard-shell">
      <header className="topbar">
        <a className="brand" href="/" aria-label="Andaaz-Se home">
          Andaaz - Se
        </a>

        <ProfileMenu />
      </header>

      <section className="upload-section" aria-labelledby="upload-heading">
        <button
          className="upload-tile"
          type="button"
          disabled={uploading}
          onClick={() => fileInputRef.current?.click()}
          aria-label="Choose a recipe video to upload"
        >
          <span className="plus-icon">
            {uploading ? "..." : "+"}
          </span>
        </button>

        <input
          ref={fileInputRef}
          className="visually-hidden"
          type="file"
          accept="video/*,.mp4,.mov,.avi,.webm"
          disabled={uploading}
          onChange={(event) => {
            handleRecipeUpload(event.target.files?.[0])
            event.currentTarget.value = ""
          }}
        />

        <div className="upload-copy">
          <h1 id="upload-heading">Upload your recipe</h1>

          <p>
            Upload the recipe to your collection and keep your
            favourite dishes in one place.
          </p>

          {uploading && (
            <p className="upload-status">
              Uploading video and transcribing audio... Please wait.
            </p>
          )}

          {uploadError && (
            <p className="upload-error" role="alert">
              {uploadError}
            </p>
          )}
        </div>
      </section>

      <section className="recipes-section" aria-labelledby="recipes-heading">
        <div className="recipes-header">
          <h2 id="recipes-heading" className="section-heading">
            Your Recipes
          </h2>
        </div>

        <div className="recipe-grid">
          {displayedRecipes.length > 0 ? (
            displayedRecipes.map((recipe) => (
              <article className="recipe-card" key={recipe.id}>
                <div className="recipe-thumbnail">
                  <img
                    src={recipe.image}
                    alt={recipe.title}
                    loading="lazy"
                    onError={(event) => {
                      event.currentTarget.style.opacity = "0"
                    }}
                  />

                  <span className="duration-badge">
                    {recipe.duration}
                  </span>
                </div>

                <div className="recipe-details">
                  <div className="recipe-title-row">
                    <h3>{recipe.title}</h3>

                    <button
                      type="button"
                      className={`favorite-button ${
                        recipe.favorite ? "is-favorite" : ""
                      }`}
                      onClick={() => toggleFavorite(recipe.id)}
                      aria-label={
                        recipe.favorite
                          ? `Remove ${recipe.title} from favourites`
                          : `Add ${recipe.title} to favourites`
                      }
                      aria-pressed={recipe.favorite}
                    >
                      <StarIcon filled={recipe.favorite} />
                    </button>
                  </div>

                  <p className="recipe-description">
                    {recipe.description}
                  </p>
                </div>
              </article>
            ))
          ) : (
            <p className="empty-recipes">
              {viewMode === "starred"
                ? "You haven't starred any recipes yet."
                : "No recipes available yet."}
            </p>
          )}
        </div>
      </section>
    </main>
  )
}
