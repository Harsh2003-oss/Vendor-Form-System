import { Database, FileCode2, KeyRound, ShieldCheck } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'

export function SetupRequiredScreen() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <Card className="w-full max-w-2xl border-slate-200 shadow-lg">
        <CardHeader className="border-b border-slate-100 bg-gradient-to-r from-[#0F294A] to-[#1A3F6E] text-white rounded-t-xl">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-sky-400/20 text-sky-200">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <CardTitle className="text-lg text-white">
                Vendor Assessment Dashboard — Supabase Setup Required
              </CardTitle>
              <CardDescription className="text-sky-100/80">
                Connect your Supabase project to enable authentication, database persistence, and
                server-side scoring.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-5 p-6">
          <div className="flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
            <KeyRound className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
            <div className="text-sm">
              <p className="font-semibold text-slate-900">1. Add environment variables</p>
              <p className="mt-1 text-slate-600">
                Create a <code className="rounded bg-slate-200 px-1.5 py-0.5 text-xs">.env</code>{' '}
                file in the project root from{' '}
                <code className="rounded bg-slate-200 px-1.5 py-0.5 text-xs">.env.example</code>:
              </p>
              <pre className="mt-2 overflow-x-auto rounded-md bg-slate-900 p-3 text-xs text-sky-200">
{`VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key`}
              </pre>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
            <Database className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
            <div className="text-sm">
              <p className="font-semibold text-slate-900">2. Run the database migration</p>
              <p className="mt-1 text-slate-600">
                Execute{' '}
                <code className="rounded bg-slate-200 px-1.5 py-0.5 text-xs">
                  supabase/migrations/0001_initial_schema.sql
                </code>{' '}
                in your Supabase SQL Editor. This creates the 6 tables, Row Level Security
                policies, and server-side scoring RPC functions.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
            <FileCode2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
            <div className="text-sm">
              <p className="font-semibold text-slate-900">
                3. (Optional) Deploy Edge Functions &amp; restart dev server
              </p>
              <p className="mt-1 text-slate-600">
                Deploy <code className="rounded bg-slate-200 px-1.5 py-0.5 text-xs">get-public-form</code>{' '}
                and <code className="rounded bg-slate-200 px-1.5 py-0.5 text-xs">submit-assessment</code>{' '}
                from <code className="rounded bg-slate-200 px-1.5 py-0.5 text-xs">supabase/functions/</code>,
                then restart <code className="rounded bg-slate-200 px-1.5 py-0.5 text-xs">npm run dev</code>.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

