
"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import styles from "./ProfileMenu.module.css"

type User = {
  name?: string
  email?: string
  loggedIn?: boolean
}

export default function ProfileMenu() {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [user, setUser] = useState<User | null>(null)

  useEffect(() => {
    const storedUser = localStorage.getItem("andaaz-se-user")

    if (storedUser) {
      try {
        setUser(JSON.parse(storedUser))
      } catch {
        localStorage.removeItem("andaaz-se-user")
      }
    }
  }, [])

  const handleLogout = () => {
    localStorage.removeItem("andaaz-se-user")
    setUser(null)
    setOpen(false)
    router.push("/login")
  }

  return (
    <div className={styles.profileWrapper}>
      <button
        type="button"
        className={styles.profileButton}
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-haspopup="true"
      >
        <span className={styles.avatar}>
          {user?.name ? user.name.charAt(0).toUpperCase() : "♙"}
        </span>


        {/* <span className={styles.arrow}>{open ? "⌃" : "⌄"}</span> */}
      </button>

      {open && (
        <>
          <button
            className={styles.backdrop}
            aria-label="Close profile menu"
            onClick={() => setOpen(false)}
          />

          <div className={styles.dropdown}>
            {user?.loggedIn ? (
              <>
                <div className={styles.userInfo}>
                  <strong>{user.name || "Andaaz-Se User"}</strong>
                  <span>{user.email}</span>
                </div>

                <div className={styles.divider} />

                <button
                  className={styles.menuItem}
                  onClick={() => {
                    setOpen(false)
                    // Toggle view mode in localStorage
                    const current = localStorage.getItem("andaaz-se-view-mode")
                    const newMode = current === "starred" ? "all" : "starred"
                    localStorage.setItem("andaaz-se-view-mode", newMode)
                    // Reload page to apply new view
                    window.location.reload()
                  }}
                >
                  <span>▤</span> My Starred Recipes
                </button>

                <div className={styles.divider} />

                <button
                  className={`${styles.menuItem} ${styles.logout}`}
                  onClick={handleLogout}
                >
                  <span>↪</span> Sign Out
                </button>
              </>
            ) : (
              <>
                <div className={styles.userInfo}>
                  <strong>Welcome to Andaaz-Se!</strong>
                  <span>Sign in to save your recipes.</span>
                </div>

                <div className={styles.divider} />

                <button
                  className={styles.menuItem}
                  onClick={() => router.push("/login")}
                >
                  <span>↪</span> Login
                </button>

                <button
                  className={styles.signupItem}
                  onClick={() => router.push("/login")}
                >
                  Create an Account →
                </button>
              </>
            )}
          </div>
        </>
      )}
    </div>
  )
}
