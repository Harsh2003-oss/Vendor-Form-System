import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase'
import type { AdminRecord } from '@/types/database'

interface AuthContextValue {
  session: Session | null
  user: User | null
  admin: AdminRecord | null
  loading: boolean
  signIn: (email: string, password: string) => Promise<{ error: string | null }>
  signUp: (email: string, password: string, fullName: string) => Promise<{ error: string | null; needsConfirmation?: boolean }>
  resendConfirmation: (email: string) => Promise<{ error: string | null }>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [admin, setAdmin] = useState<AdminRecord | null>(null)
  const [loading, setLoading] = useState(true)

  async function ensureAdminProfile(user: User) {
    if (!supabase) return
    const { data, error } = await supabase
      .from('admins')
      .select('*')
      .eq('id', user.id)
      .maybeSingle()

    if (!error && data) {
      setAdmin(data as AdminRecord)
      return
    }

    // Fallback upsert if user existed before trigger was installed
    const fallbackName =
      (user.user_metadata?.full_name as string | undefined) ||
      user.email?.split('@')[0] ||
      'Admin'

    const { data: inserted } = await supabase
      .from('admins')
      .upsert(
        {
          id: user.id,
          email: user.email ?? '',
          full_name: fallbackName,
        },
        { onConflict: 'id' }
      )
      .select('*')
      .maybeSingle()

    if (inserted) {
      setAdmin(inserted as AdminRecord)
    }
  }

  useEffect(() => {
    if (!supabase) {
      setLoading(false)
      return
    }

    let mounted = true

    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return
      setSession(data.session)
      if (data.session?.user) {
        await ensureAdminProfile(data.session.user)
      }
      if (mounted) setLoading(false)
    })

    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      if (nextSession?.user) {
        ensureAdminProfile(nextSession.user)
      } else {
        setAdmin(null)
      }
    })

    return () => {
      mounted = false
      listener.subscription.unsubscribe()
    }
  }, [])

  async function signIn(email: string, password: string) {
    if (!supabase) return { error: 'Supabase is not configured.' }
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    })
    return { error: error ? error.message : null }
  }

  async function signUp(email: string, password: string, fullName: string) {
    if (!supabase) return { error: 'Supabase is not configured.' }
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          full_name: fullName.trim() || 'Admin',
        },
      },
    })
    if (error) return { error: error.message }
    return {
      error: null,
      needsConfirmation: Boolean(data.user && !data.session),
    }
  }

  async function resendConfirmation(email: string) {
    if (!supabase) return { error: 'Supabase is not configured.' }
    const cleanEmail = email.trim()
    if (!cleanEmail) return { error: 'Please enter your email address first.' }
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: cleanEmail,
    })
    return { error: error ? error.message : null }
  }

  async function signOut() {
    if (!supabase) return
    await supabase.auth.signOut()
    setAdmin(null)
    setSession(null)
  }

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        admin,
        loading,
        signIn,
        signUp,
        resendConfirmation,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}

