"use client"

import { useState } from "react"

export default function UploadSection({ onSelect }: { onSelect?: (file: File) => void }) {
  const [fileName, setFileName] = useState<string | null>(null)

  return (
    <section className="flex items-center gap-5 sm:gap-8">
      <label className="relative flex h-28 w-28 shrink-0 cursor-pointer items-center justify-center rounded-2xl border border-stone-300 bg-white/60 text-stone-400 transition hover:border-amber-600 hover:text-amber-600 focus-within:ring-2 focus-within:ring-amber-600 sm:h-40 sm:w-40">
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden>
          <path d="M12 5v14M5 12h14" />
        </svg>
        <span className="sr-only">Upload your recipe</span>
        <input
          type="file"
          accept="video/*,image/*,.pdf"
          className="absolute inset-0 cursor-pointer opacity-0"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) {
              setFileName(file.name)
              onSelect?.(file)
            }
            e.target.value = ""
          }}
        />
      </label>

      <div className="min-w-0">
        <h2 className="text-lg font-semibold sm:text-xl">Upload your recipe</h2>
        <p className="mt-1 text-sm text-stone-500">
          Add a cooking video or a photo of a family recipe to your collection.
        </p>
        {fileName && <p className="mt-2 truncate text-xs text-amber-700">Added: {fileName}</p>}
      </div>
    </section>
  )
}