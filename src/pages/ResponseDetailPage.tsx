import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Award, Building2, Calendar, FileText, Mail, User } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { LoadingSpinner } from '@/components/ui/loading-spinner'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { fetchSubmissionDetail } from '@/lib/adminApi'
import { formatDate, getPerformanceBand } from '@/lib/utils'
import type { AnswerDetailRecord, SubmissionRecord } from '@/types/database'

export function ResponseDetailPage() {
  const { submissionId } = useParams<{ submissionId: string }>()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [submission, setSubmission] = useState<SubmissionRecord | null>(null)
  const [answers, setAnswers] = useState<AnswerDetailRecord[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!submissionId) return
    setLoading(true)
    fetchSubmissionDetail(submissionId)
      .then((res) => {
        setSubmission(res.submission)
        setAnswers(res.answers)
      })
      .catch((err) => {
        const msg = err instanceof Error ? err.message : 'Failed to load submission details'
        setError(msg)
        toast.error(msg)
      })
      .finally(() => setLoading(false))
  }, [submissionId])

  if (loading) {
    return <LoadingSpinner label="Loading response evaluation..." />
  }

  if (error || !submission) {
    return (
      <div className="space-y-4">
        <Button variant="outline" size="sm" onClick={() => navigate('/responses')}>
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Vendor Responses</span>
        </Button>
        <EmptyState
          icon={FileText}
          title="Response not found"
          description={error ?? 'This submission could not be loaded or may have been deleted.'}
        />
      </div>
    )
  }

  const band = getPerformanceBand(Number(submission.percentage))

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={() => navigate(-1)}>
            <ArrowLeft className="h-4 w-4" />
            <span>Back</span>
          </Button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Detailed Vendor Response
            </h1>
            <p className="text-sm text-slate-500">
              Question-wise evaluation and computed assessment score.
            </p>
          </div>
        </div>
        <Badge className={`${band.badgeClass} px-3 py-1 text-sm`} variant="outline">
          {Number(submission.percentage)}% · {band.label}
        </Badge>
      </div>

      {/* Vendor & Form Metadata */}
      <Card>
        <CardContent className="grid gap-5 p-6 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-primary">
              <Building2 className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                Vendor Name
              </p>
              <p className="mt-1 font-semibold text-slate-900">{submission.vendor_company_name}</p>
              <p className="flex items-center gap-1 text-xs text-slate-500">
                <User className="h-3 w-3" />
                {submission.vendor_contact_person}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-primary">
              <Mail className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                Vendor Email
              </p>
              <p className="mt-1 truncate font-medium text-slate-900">{submission.vendor_email}</p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-primary">
              <FileText className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                Form Title
              </p>
              <p className="mt-1 font-semibold text-slate-900">
                {submission.form?.title ?? 'Assessment Form'}
              </p>
              <p className="text-xs text-slate-500">Published Version v{submission.form_version}</p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-primary">
              <Calendar className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                Submission Date
              </p>
              <p className="mt-1 font-medium text-slate-900">
                {formatDate(submission.submitted_at)}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Question-Wise Evaluation Table */}
      <Card>
        <CardHeader>
          <CardTitle>Question-Wise Evaluation</CardTitle>
          <CardDescription>
            Each response was scored automatically against the published form version.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-16">No.</TableHead>
                <TableHead>Question</TableHead>
                <TableHead>Vendor Answer</TableHead>
                <TableHead className="text-right">Marks Obtained</TableHead>
                <TableHead className="text-right">Maximum Marks</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {answers.map((ans, index) => {
                const isQualitative = Number(ans.max_marks) === 0
                return (
                  <TableRow key={ans.id}>
                    <TableCell className="font-semibold text-primary">Q{index + 1}</TableCell>
                    <TableCell className="max-w-md font-medium text-slate-900">
                      {ans.question?.question_text ?? 'Question'}
                    </TableCell>
                    <TableCell className="max-w-sm whitespace-pre-line text-slate-700">
                      {ans.answer_text || <span className="italic text-slate-400">No answer</span>}
                    </TableCell>
                    <TableCell className="text-right font-semibold text-slate-900">
                      {isQualitative ? '—' : Number(ans.marks_obtained)}
                    </TableCell>
                    <TableCell className="text-right text-slate-600">
                      {isQualitative ? 'Qualitative' : Number(ans.max_marks)}
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Bottom Score Summary */}
      <Card className="border-sky-200 bg-gradient-to-r from-[#0F294A] to-[#1A3F6E] text-white">
        <CardContent className="grid gap-6 p-6 sm:grid-cols-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 text-sky-300">
              <Award className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-sky-200/80">
                Total Obtained Marks
              </p>
              <p className="mt-1 text-2xl font-bold">{Number(submission.total_obtained_marks)}</p>
            </div>
          </div>

          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-sky-200/80">
              Maximum Possible Marks
            </p>
            <p className="mt-1 text-2xl font-bold">{Number(submission.max_possible_marks)}</p>
          </div>

          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-sky-200/80">
              Overall Percentage
            </p>
            <p className="mt-1 text-2xl font-bold text-sky-300">
              {Number(submission.percentage)}%
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

