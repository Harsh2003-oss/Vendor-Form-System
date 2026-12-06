import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { AlertCircle, CheckCircle2, ShieldCheck } from 'lucide-react'
import { AssessmentFormRenderer } from '@/components/AssessmentFormRenderer'
import { Card, CardContent } from '@/components/ui/card'
import { LoadingSpinner } from '@/components/ui/loading-spinner'
import {
  fetchPublicFormByToken,
  submitVendorAssessment,
  type VendorAnswerSubmission,
} from '@/lib/publicFormApi'
import type { PublicFormPayload } from '@/types/database'

export function PublicFormPage() {
  const { token } = useParams<{ token: string }>()
  const [loading, setLoading] = useState(true)
  const [payload, setPayload] = useState<PublicFormPayload | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitted, setSubmitted] = useState(false)

  useEffect(() => {
    if (!token) {
      setLoadError('Invalid assessment link.')
      setLoading(false)
      return
    }

    setLoading(true)
    fetchPublicFormByToken(token)
      .then((data) => {
        setPayload(data)
        setLoadError(null)
      })
      .catch((err) => {
        setLoadError(
          err instanceof Error
            ? err.message
            : 'This assessment form is unavailable or no longer published.'
        )
      })
      .finally(() => setLoading(false))
  }, [token])

  async function handleVendorSubmit(formInput: {
    vendorCompanyName: string
    vendorContactPerson: string
    vendorEmail: string
    answers: VendorAnswerSubmission[]
  }) {
    if (!token) return
    setSubmitting(true)
    setSubmitError(null)
    try {
      await submitVendorAssessment({
        token,
        vendor_company_name: formInput.vendorCompanyName,
        vendor_contact_person: formInput.vendorContactPerson,
        vendor_email: formInput.vendorEmail,
        answers: formInput.answers,
      })
      setSubmitted(true)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : 'Unable to submit your response. Please try again.'
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-3xl items-center gap-3 px-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F294A] text-sky-300">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900">Vendor Assessment Portal</p>
            <p className="text-xs text-slate-500">Secure Supplier Evaluation Form</p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-8">
        {loading ? (
          <LoadingSpinner label="Loading assessment form..." />
        ) : loadError || !payload ? (
          <Card className="border-rose-200">
            <CardContent className="flex flex-col items-center py-14 text-center">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-rose-50 text-rose-600">
                <AlertCircle className="h-6 w-6" />
              </div>
              <h2 className="text-lg font-semibold text-slate-900">Assessment Form Unavailable</h2>
              <p className="mt-1.5 max-w-md text-sm text-slate-500">
                {loadError ?? 'The assessment link you opened is invalid or has been unpublished.'}
              </p>
            </CardContent>
          </Card>
        ) : submitted ? (
          <Card className="border-emerald-200 bg-white shadow-md">
            <CardContent className="flex flex-col items-center px-6 py-16 text-center">
              <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <h2 className="text-xl font-bold text-slate-900">Submission Received</h2>
              <p className="mt-2 max-w-md text-base text-slate-600">
                Your response has been submitted successfully. Thank you!
              </p>
            </CardContent>
          </Card>
        ) : (
          <AssessmentFormRenderer
            title={payload.form.title}
            description={payload.form.description}
            questions={payload.questions}
            submitting={submitting}
            submitError={submitError}
            onSubmit={handleVendorSubmit}
          />
        )}
      </main>
    </div>
  )
}

