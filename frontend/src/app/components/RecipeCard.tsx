"use client"

import { useState } from "react"

export type Recipe = {
  id: number
  title: string
  description: string
  duration?: string
  thumbnail?: string
}

export default function RecipeCard({ recipe }: { recipe: Recipe }) {
  const [fav, setFav] = useState(false)

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm transition hover:shadow-md">
      <div className="relative aspect-[4/3] bg-black">
        {recipe.thumbnail && (
          <img src={recipe.thumbnail} alt={recipe.title} className="h-full w-full object-cover" />
        )}
        {recipe.duration && (
          <span className="absolute bottom-2 right-2 rounded-md bg-white/20 px-2 py-0.5 text-xs font-medium text-white backdrop-blur-sm">
            {recipe.duration}
          </span>
        )}
      </div>

      <div className="flex-1 border-t border-stone-200 p-4">
        <div className="flex items-center gap-2">
          <h3 className="truncate text-lg font-semibold leading-tight">{recipe.title}</h3>
          <button
            type="button"
            onClick={() => setFav((f) => !f)}
            aria-pressed={fav}
            aria-label={fav ? `Remove ${recipe.title} from favorites` : `Add ${recipe.title} to favorites`}
            className={`shrink-0 rounded p-0.5 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 ${
              fav ? "text-amber-500" : "text-stone-400 hover:text-amber-500"
            }`}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill={fav ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
              <path d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z" />
            </svg>
          </button>
        </div>
        <p className="mt-1 line-clamp-2 text-sm text-stone-500">{recipe.description}</p>
      </div>
    </article>
  )
}