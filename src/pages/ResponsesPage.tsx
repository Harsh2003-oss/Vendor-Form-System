import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Eye,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { Input } from '@/components/ui/input'
import { LoadingSpinner } from '@/components/ui/loading-spinner'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { deleteSubmission, fetchDashboardOverview } from '@/lib/adminApi'
import { formatDate, getPerformanceBand } from '@/lib/utils'
import type { FormRecord, SubmissionRecord } from '@/types/database'

const PAGE_SIZE = 10

export function ResponsesPage() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [forms, setForms] = useState<FormRecord[]>([])
  const [submissions, setSubmissions] = useState<SubmissionRecord[]>([])

  const [search, setSearch] = useState('')
  const [formFilter, setFormFilter] = useState('all')
  const [bandFilter, setBandFilter] = useState('all')
  const [page, setPage] = useState(1)

  const [deleteTarget, setDeleteTarget] = useState<SubmissionRecord | null>(null)
  const [deleting, setDeleting] = useState(false)

  async function loadResponses() {
    setLoading(true)
    try {
      const data = await fetchDashboardOverview()
      setForms(data.forms)
      setSubmissions(data.submissions)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load vendor responses')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadResponses()
  }, [])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return submissions.filter((s) => {
      if (formFilter !== 'all' && s.form_id !== formFilter) return false
      if (bandFilter !== 'all') {
        const band = getPerformanceBand(Number(s.percentage)).label.toLowerCase()
        if (band !== bandFilter) return false
      }
      if (!q) return true
      return (
        s.vendor_company_name.toLowerCase().includes(q) ||
        s.vendor_contact_person.toLowerCase().includes(q) ||
        s.vendor_email.toLowerCase().includes(q) ||
        (s.form?.title ?? '').toLowerCase().includes(q)
      )
    })
  }, [submissions, search, formFilter, bandFilter])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  async function confirmDelete() {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await deleteSubmission(deleteTarget.id)
      setSubmissions((prev) => prev.filter((s) => s.id !== deleteTarget.id))
      toast.success('Vendor response deleted')
      setDeleteTarget(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete response')
    } finally {
      setDeleting(false)
    }
  }

  if (loading) {
    return <LoadingSpinner label="Loading vendor responses..." />
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Vendor Responses</h1>
          <p className="text-sm text-slate-500">
            Review submitted vendor assessments, total marks, and question-level breakdowns.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={loadResponses}>
          <RefreshCw className="h-4 w-4" />
          <span>Refresh</span>
        </Button>
      </div>

      <Card>
        <CardHeader className="gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <CardTitle>All Submissions ({filtered.length})</CardTitle>
            <CardDescription>Click View Response to inspect question-by-question marks.</CardDescription>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="relative w-full sm:w-56">
              <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search vendor or email..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(1)
                }}
                className="pl-9"
              />
            </div>

            <Select
              value={formFilter}
              onValueChange={(val) => {
                setFormFilter(val)
                setPage(1)
              }}
            >
              <SelectTrigger className="w-full sm:w-44">
                <SelectValue placeholder="All Forms" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Forms</SelectItem>
                {forms.map((f) => (
                  <SelectItem key={f.id} value={f.id}>
                    {f.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={bandFilter}
              onValueChange={(val) => {
                setBandFilter(val)
                setPage(1)
              }}
            >
              <SelectTrigger className="w-full sm:w-40">
                <SelectValue placeholder="All Scores" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Scores</SelectItem>
                <SelectItem value="excellent">Excellent (80%+)</SelectItem>
                <SelectItem value="good">Good (60–79%)</SelectItem>
                <SelectItem value="average">Average (40–59%)</SelectItem>
                <SelectItem value="poor">Poor (&lt;40%)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>

        <CardContent>
          {filtered.length === 0 ? (
            <EmptyState
              icon={ClipboardCheck}
              title="No responses found"
              description={
                submissions.length === 0
                  ? 'Once vendors complete your shared assessment links, their responses and scores will appear here.'
                  : 'No vendor submissions match your current search or filter criteria.'
              }
            />
          ) : (
            <>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Vendor Name</TableHead>
                    <TableHead>Vendor Email</TableHead>
                    <TableHead>Form Name</TableHead>
                    <TableHead className="text-right">Total Marks</TableHead>
                    <TableHead className="text-right">Maximum Marks</TableHead>
                    <TableHead className="text-right">Percentage</TableHead>
                    <TableHead>Submission Date</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginated.map((sub) => {
                    const band = getPerformanceBand(Number(sub.percentage))
                    return (
                      <TableRow key={sub.id}>
                        <TableCell>
                          <div className="font-medium text-slate-900">
                            {sub.vendor_company_name}
                          </div>
                          <div className="text-xs text-slate-500">{sub.vendor_contact_person}</div>
                        </TableCell>
                        <TableCell className="text-slate-600">{sub.vendor_email}</TableCell>
                        <TableCell className="font-medium text-slate-800">
                          {sub.form?.title ?? 'Assessment Form'}
                          <span className="ml-1.5 text-xs text-slate-400">
                            v{sub.form_version}
                          </span>
                        </TableCell>
                        <TableCell className="text-right font-semibold text-slate-900">
                          {Number(sub.total_obtained_marks)}
                        </TableCell>
                        <TableCell className="text-right text-slate-600">
                          {Number(sub.max_possible_marks)}
                        </TableCell>
                        <TableCell className="text-right">
                          <Badge className={band.badgeClass} variant="outline">
                            {Number(sub.percentage)}% · {band.label}
                          </Badge>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs text-slate-500">
                          {formatDate(sub.submitted_at)}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => navigate(`/responses/${sub.id}`)}
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>View Response</span>
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="text-slate-400 hover:text-rose-600"
                              onClick={() => setDeleteTarget(sub)}
                              aria-label="Delete response"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>

              {totalPages > 1 && (
                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4 text-sm text-slate-600">
                  <span>
                    Page {currentPage} of {totalPages}
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={currentPage <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      <ChevronLeft className="h-4 w-4" />
                      <span>Previous</span>
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={currentPage >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    >
                      <span>Next</span>
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete Vendor Submission?"
        description={`This will permanently remove the submission from ${deleteTarget?.vendor_company_name ?? 'this vendor'} and its recorded answers.`}
        confirmLabel="Delete Submission"
        destructive
        loading={deleting}
        onConfirm={confirmDelete}
      />
    </div>
  )
}

