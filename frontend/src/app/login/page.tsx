
"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import styles from "./login.module.css"

export default function LoginPage() {
  const router = useRouter()

  const [mode, setMode] = useState<"login" | "signup">("login")
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [error, setError] = useState("")
  const [showPassword, setShowPassword] = useState(false)

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setError("")

    if (!email.trim() || !password.trim()) {
      setError("Please fill in all required fields.")
      return
    }

    if (mode === "signup") {
      if (!name.trim()) {
        setError("Please enter your name.")
        return
      }

      if (password.length < 6) {
        setError("Password must be at least 6 characters.")
        return
      }

      if (password !== confirmPassword) {
        setError("Passwords do not match.")
        return
      }
    }

    const user = {
      name: mode === "signup" ? name : email.split("@")[0],
      email,
      loggedIn: true,
    }

    // Frontend demo authentication only.
    localStorage.setItem("andaaz-se-user", JSON.stringify(user))

    router.push("/")
  }

  return (
    <main className={styles.page}>
      <section className={styles.visual}>
        <div className={styles.visualOverlay} />

        <div className={styles.brand}>
          <span className={styles.brandIcon}>A</span>
          <span>Andaaz-Se</span>
        </div>

        <div className={styles.visualContent}>
          <span className={styles.eyebrow}>YOUR KITCHEN, YOUR STORY</span>

          <h1>
            Every recipe
            <br />
            has a <em>story.</em>
          </h1>

          <p>
            Capture your cooking moments, turn videos into recipes,
            and keep every delicious idea in one place.
          </p>
        </div>

        <div className={styles.visualFooter}>
          Made with love, shared with andaaz.
        </div>
      </section>

      <section className={styles.formSection}>
        <div className={styles.formContainer}>
          <div className={styles.mobileBrand}>
            <span className={styles.brandIcon}>A</span>
            andaaz-se
          </div>

          <div className={styles.heading}>
            <span className={styles.eyebrow}>WELCOME TO ANDAAZ-SE</span>

            <h2>
              {mode === "login" ? "Welcome back!" : "Create your account"}
            </h2>

            <p>
              {mode === "login"
                ? "Sign in and pick up where your cooking journey left off."
                : "Join us and start saving your favourite food moments."}
            </p>
          </div>

          <div className={styles.tabs}>
            <button
              type="button"
              className={mode === "login" ? styles.activeTab : ""}
              onClick={() => {
                setMode("login")
                setError("")
              }}
            >
              Login
            </button>

            <button
              type="button"
              className={mode === "signup" ? styles.activeTab : ""}
              onClick={() => {
                setMode("signup")
                setError("")
              }}
            >
              Sign Up
            </button>
          </div>

          <form onSubmit={handleSubmit} className={styles.form}>
            {mode === "signup" && (
              <label>
                Full name
                <input
                  type="text"
                  placeholder="Enter your name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="name"
                />
              </label>
            )}

            <label>
              Email address
              <input
                type="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
              />
            </label>

            <label>
              Password
              <div className={styles.passwordField}>
                <input
                  type={showPassword ? "text" : "password"}
                  placeholder="Enter your password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={
                    mode === "login" ? "current-password" : "new-password"
                  }
                />

                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className={styles.showPassword}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </label>

            {mode === "signup" && (
              <label>
                Confirm password
                <input
                  type="password"
                  placeholder="Re-enter your password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  autoComplete="new-password"
                />
              </label>
            )}

            {error && <p className={styles.error}>{error}</p>}

            <button type="submit" className={styles.submitButton}>
              {mode === "login" ? "Login to your account" : "Create account"}
              <span>→</span>
            </button>
          </form>

          <p className={styles.switchText}>
            {mode === "login"
              ? "New to Andaaz-Se?"
              : "Already have an account?"}{" "}
            <button
              type="button"
              onClick={() => {
                setMode(mode === "login" ? "signup" : "login")
                setError("")
              }}
            >
              {mode === "login" ? "Sign up" : "Login"}
            </button>
          </p>

          <p className={styles.disclaimer}>
            By continuing, you agree to use Andaaz-Se responsibly.
          </p>
        </div>
      </section>
    </main>
  )
}
