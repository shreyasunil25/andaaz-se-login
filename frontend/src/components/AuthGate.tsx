
"use client"

import { useEffect, useState } from "react"
import { usePathname, useRouter } from "next/navigation"

export default function AuthGate({
  children,
}: {
  children: React.ReactNode
}) {
  const pathname = usePathname()
  const router = useRouter()
  const [ready, setReady] = useState(false)

  useEffect(() => {
    const user = localStorage.getItem("andaaz-se-user")

    if (!user && pathname !== "/login") {
      router.replace("/login")
      return
    }

    if (user && pathname === "/login") {
      router.replace("/")
      return
    }

    setReady(true)
  }, [pathname, router])

  if (!ready) {
    return null
  }

  return <>{children}</>
}
