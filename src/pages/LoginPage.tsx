import { useState, type FormEvent } from 'react'
import { Navigate } from 'react-router-dom'
import { Lock, Mail, ShieldCheck, User } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { LoadingSpinner } from '@/components/ui/loading-spinner'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAuth } from '@/contexts/AuthContext'

export function LoginPage() {
  const { user, loading, signIn, signUp, resendConfirmation } = useAuth()
  const [tab, setTab] = useState<'login' | 'register'>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [resending, setResending] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [confirmationNotice, setConfirmationNotice] = useState<string | null>(null)

  if (loading) {
    return <LoadingSpinner fullScreen label="Checking admin session..." />
  }

  if (user) {
    return <Navigate to="/dashboard" replace />
  }

  async function handleLogin(e: FormEvent) {
    e.preventDefault()
    setErrorMessage(null)
    setConfirmationNotice(null)
    setSubmitting(true)
    const { error } = await signIn(email, password)
    setSubmitting(false)
    if (error) {
      setErrorMessage(error)
      toast.error(error)
      return
    }
    toast.success('Signed in to Admin Dashboard')
  }

  async function handleResendConfirmation() {
    setResending(true)
    const { error } = await resendConfirmation(email)
    setResending(false)
    if (error) {
      toast.error(error)
      return
    }
    toast.success('Confirmation email sent. Check your inbox (and spam folder).')
  }

  async function handleRegister(e: FormEvent) {
    e.preventDefault()
    setErrorMessage(null)
    setConfirmationNotice(null)
    if (password.length < 6) {
      setErrorMessage('Password must be at least 6 characters.')
      return
    }
    setSubmitting(true)
    const { error, needsConfirmation } = await signUp(email, password, fullName)
    setSubmitting(false)
    if (error) {
      setErrorMessage(error)
      toast.error(error)
      return
    }
    if (needsConfirmation) {
      setConfirmationNotice(
        'Your admin account was created, but Supabase requires email confirmation before signing in. Confirm via the link sent to your email or confirm the user in Supabase Dashboard → Authentication → Users.'
      )
      toast.success('Account created! Please confirm your email before signing in.')
      setTab('login')
    } else {
      toast.success('Admin account created and signed in!')
    }
  }

  const isUnconfirmedEmailError = Boolean(
    errorMessage && errorMessage.toLowerCase().includes('email not confirmed')
  )

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-slate-50 via-sky-50/40 to-slate-100 p-4">
      <div className="mb-6 flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#0F294A] text-sky-300 shadow-md">
          <ShieldCheck className="h-6 w-6" />
        </div>
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Vendor Assessment Dashboard
          </h1>
          <p className="text-xs text-slate-500">Admin Portal &amp; Assessment Management</p>
        </div>
      </div>

      <Card className="w-full max-w-md border-slate-200/90 shadow-lg">
        <CardHeader className="pb-4">
          <CardTitle className="text-lg">Admin Authentication</CardTitle>
          <CardDescription>
            Sign in to build forms, share vendor links, and review evaluation scores.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs
            value={tab}
            onValueChange={(v) => {
              setTab(v as 'login' | 'register')
              setErrorMessage(null)
            }}
          >
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="login">Sign In</TabsTrigger>
              <TabsTrigger value="register">Create Admin</TabsTrigger>
            </TabsList>

            {confirmationNotice && (
              <div className="mt-4 rounded-lg border border-sky-200 bg-sky-50 px-3.5 py-2.5 text-sm text-sky-900">
                {confirmationNotice}
              </div>
            )}

            {errorMessage && (
              <div className="mt-4 space-y-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700">
                <p className="font-medium">{errorMessage}</p>
                {isUnconfirmedEmailError && (
                  <div className="space-y-2 pt-1 text-xs text-rose-800">
                    <p>
                      Check your email for the Supabase verification link, or confirm the user in{' '}
                      <strong>Supabase Dashboard → Authentication → Users</strong> (and optionally
                      disable <strong>Confirm email</strong> under{' '}
                      <strong>Authentication → Providers → Email</strong>).
                    </p>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleResendConfirmation}
                      disabled={resending || !email.trim()}
                      className="h-8 border-rose-300 bg-white text-rose-700 hover:bg-rose-100"
                    >
                      {resending ? 'Sending...' : 'Resend Confirmation Email'}
                    </Button>
                  </div>
                )}
              </div>
            )}

            <TabsContent value="login">
              <form onSubmit={handleLogin} className="mt-4 space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="login-email">Email Address</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <Input
                      id="login-email"
                      type="email"
                      required
                      placeholder="admin@company.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="login-password">Password</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <Input
                      id="login-password"
                      type="password"
                      required
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                </div>

                <Button type="submit" className="w-full" disabled={submitting}>
                  {submitting ? 'Signing in...' : 'Sign In as Admin'}
                </Button>
              </form>
            </TabsContent>

            <TabsContent value="register">
              <form onSubmit={handleRegister} className="mt-4 space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="reg-name">Full Name</Label>
                  <div className="relative">
                    <User className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <Input
                      id="reg-name"
                      type="text"
                      required
                      placeholder="Procurement Admin"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="reg-email">Email Address</Label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <Input
                      id="reg-email"
                      type="email"
                      required
                      placeholder="admin@company.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="reg-password">Password</Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
                    <Input
                      id="reg-password"
                      type="password"
                      required
                      minLength={6}
                      placeholder="Minimum 6 characters"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="pl-9"
                    />
                  </div>
                </div>

                <Button type="submit" className="w-full" disabled={submitting}>
                  {submitting ? 'Creating account...' : 'Create Admin Account'}
                </Button>
              </form>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  )
}

