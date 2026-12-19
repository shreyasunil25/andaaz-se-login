"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"

export default function UploadVideo() {
  const router = useRouter()
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [presignedUrl, setPresignedUrl] = useState<string | null>(null)
  const [s3Key, setS3Key] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setSelectedFile(file)
    setPresignedUrl(null)
    setS3Key(null)
    setError(null)
    setUploading(true)

    try {
      const response = await fetch("http://localhost:8002/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: file.name, content_type: file.type || "video/mp4" }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.detail || "Upload endpoint failed")
      setPresignedUrl(data.presigned_url)
      setS3Key(data.s3_key)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to get presigned URL")
    } finally {
      setUploading(false)
    }
  }

  const handleUpload = async () => {
    if (!presignedUrl || !s3Key || !selectedFile) return
    setUploading(true)
    setError(null)

    try {
      const uploadResponse = await fetch(presignedUrl, {
        method: "PUT",
        headers: { "Content-Type": selectedFile.type || "video/mp4" },
        body: selectedFile,
      })
      if (!uploadResponse.ok) throw new Error("S3 upload failed")

      // The object URL previews the selected file in this browser session.
      // The S3 key is passed separately for backend transcription integration.
      const localPreviewUrl = URL.createObjectURL(selectedFile)
      const params = new URLSearchParams({ s3Key, videoUrl: localPreviewUrl })
      router.push(`/add-recipe?${params.toString()}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Video upload to S3 failed")
    } finally {
      setUploading(false)
    }
  }

  return (
    <section className="mx-auto w-full max-w-xl rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
      <h2 className="mb-2 text-xl font-semibold text-stone-800">Upload cooking video</h2>
      <p className="mb-5 text-sm text-stone-500">Choose a cooking video. Once it is uploaded to AWS, you will move to the recipe editor.</p>

      <input
        type="file"
        accept="video/*,.mp4,.mov,.avi"
        onChange={handleFileChange}
        className="block w-full text-sm text-stone-600 file:mr-4 file:rounded-full file:border-0 file:bg-stone-100 file:px-4 file:py-2 file:font-medium file:text-stone-700 hover:file:bg-stone-200"
      />

      {selectedFile && <p className="mt-3 break-all text-xs text-stone-500">Selected: {selectedFile.name}</p>}
      {s3Key && <p className="mt-2 break-all text-xs text-stone-500">AWS object: {s3Key}</p>}
      {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {presignedUrl && !error && (
        <button onClick={handleUpload} disabled={uploading} className="mt-5 rounded-full bg-stone-900 px-5 py-3 text-sm font-medium text-white transition hover:bg-stone-700 disabled:cursor-not-allowed disabled:opacity-50">
          {uploading ? "Uploading to AWS…" : "Upload video and continue"}
        </button>
      )}
      {uploading && !presignedUrl && <p className="mt-4 text-sm text-stone-500">Preparing secure upload…</p>}
    </section>
  )
}
