import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Check,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  FilePlus2,
  Files,
  Globe,
  Search,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { AssessmentFormRenderer } from '@/components/AssessmentFormRenderer'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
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
  deleteForm,
  fetchFormForEdit,
  fetchFormsWithStats,
  publishExistingForm,
} from '@/lib/adminApi'
import { buildPublicFormUrl, formatShortDate } from '@/lib/utils'
import type { FormWithStats, PublicQuestion } from '@/types/database'

export function MyFormsPage() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [forms, setForms] = useState<FormWithStats[]>([])
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'draft'>('all')
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const [deleteTarget, setDeleteTarget] = useState<FormWithStats | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [publishingId, setPublishingId] = useState<string | null>(null)

  const [previewData, setPreviewData] = useState<{
    title: string
    description: string
    questions: PublicQuestion[]
  } | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)

  async function loadForms() {
    setLoading(true)
    try {
      const list = await fetchFormsWithStats()
      setForms(list)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load forms')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadForms()
  }, [])

  const filteredForms = useMemo(() => {
    const q = search.trim().toLowerCase()
    return forms.filter((f) => {
      if (statusFilter !== 'all' && f.status !== statusFilter) return false
      if (!q) return true
      return f.title.toLowerCase().includes(q) || f.description.toLowerCase().includes(q)
    })
  }, [forms, search, statusFilter])

  async function handleCopyLink(form: FormWithStats) {
    if (!form.share_token) return
    const url = buildPublicFormUrl(form.share_token)
    try {
      await navigator.clipboard.writeText(url)
      setCopiedId(form.id)
      toast.success('Vendor assessment link copied to clipboard')
      setTimeout(() => setCopiedId((prev) => (prev === form.id ? null : prev)), 2000)
    } catch {
      toast.error('Unable to copy automatically. Please copy the URL manually.')
    }
  }

  async function handlePreview(form: FormWithStats) {
    setPreviewLoading(true)
    try {
      const { form: detail, questions } = await fetchFormForEdit(form.id)
      setPreviewData({
        title: detail.title,
        description: detail.description,
        questions: questions.map((q) => ({
          id: q.id,
          question_text: q.question_text,
          question_type: q.question_type,
          is_required: q.is_required,
          sort_order: q.sort_order,
          options: q.options.map((o) => ({
            id: o.id,
            label: o.label,
            sort_order: o.sort_order,
          })),
        })),
      })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load form preview')
    } finally {
      setPreviewLoading(false)
    }
  }

  async function handlePublish(form: FormWithStats) {
    setPublishingId(form.id)
    try {
      const updated = await publishExistingForm(form.id)
      setForms((prev) =>
        prev.map((item) => (item.id === updated.id ? { ...item, ...updated } : item))
      )
      toast.success('Form published! Share link is ready.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to publish form')
    } finally {
      setPublishingId(null)
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await deleteForm(deleteTarget.id)
      setForms((prev) => prev.filter((f) => f.id !== deleteTarget.id))
      toast.success('Assessment form deleted')
      setDeleteTarget(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to delete form')
    } finally {
      setDeleting(false)
    }
  }

  if (loading) {
    return <LoadingSpinner label="Loading your assessment forms..." />
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">My Forms</h1>
          <p className="text-sm text-slate-500">
            Manage draft and published vendor assessments, copy shareable URLs, and preview forms.
          </p>
        </div>
        <Button onClick={() => navigate('/forms/new')}>
          <FilePlus2 className="h-4 w-4" />
          <span>+ Create New Form</span>
        </Button>
      </div>

      {/* Search & Filter Bar */}
      <Card>
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-xs">
            <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Search forms by title..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select
            value={statusFilter}
            onValueChange={(v) => setStatusFilter(v as 'all' | 'published' | 'draft')}
          >
            <SelectTrigger className="w-full sm:w-44">
              <SelectValue placeholder="Filter by status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="published">Published</SelectItem>
              <SelectItem value="draft">Draft</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {/* Forms Grid */}
      {filteredForms.length === 0 ? (
        <EmptyState
          icon={Files}
          title={forms.length === 0 ? 'No assessment forms created yet' : 'No matching forms'}
          description={
            forms.length === 0
              ? 'Build your first dynamic vendor assessment form with custom options and marks.'
              : 'Try clearing your search or status filter.'
          }
          action={
            forms.length === 0 ? (
              <Button onClick={() => navigate('/forms/new')}>
                <FilePlus2 className="h-4 w-4" />
                <span>+ Create New Form</span>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filteredForms.map((form) => {
            const publicUrl = form.share_token ? buildPublicFormUrl(form.share_token) : null
            const hasUnpublishedEdits =
              form.published_version !== null && form.draft_version > form.published_version

            return (
              <Card key={form.id} className="flex flex-col justify-between transition-shadow hover:shadow-md">
                <CardHeader className="pb-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={form.status === 'published' ? 'success' : 'warning'}>
                        {form.status === 'published' ? 'Published' : 'Draft'}
                      </Badge>
                      {form.published_version && (
                        <Badge variant="outline">Live v{form.published_version}</Badge>
                      )}
                      {hasUnpublishedEdits && (
                        <Badge variant="secondary">Draft v{form.draft_version} pending</Badge>
                      )}
                    </div>
                    <span className="text-xs text-slate-400">
                      Updated {formatShortDate(form.updated_at)}
                    </span>
                  </div>

                  <CardTitle className="pt-2 text-lg text-slate-900">{form.title}</CardTitle>
                  <CardDescription className="line-clamp-2">
                    {form.description || 'No description provided.'}
                  </CardDescription>
                </CardHeader>

                <CardContent className="space-y-4">
                  <div className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-3 text-center text-xs">
                    <div>
                      <p className="text-slate-500">Questions</p>
                      <p className="mt-0.5 text-sm font-semibold text-slate-900">
                        {form.question_count}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Max Marks</p>
                      <p className="mt-0.5 text-sm font-semibold text-slate-900">
                        {Number(form.max_marks)}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Responses</p>
                      <p className="mt-0.5 text-sm font-semibold text-slate-900">
                        {form.response_count}
                      </p>
                    </div>
                  </div>

                  {form.status === 'published' && publicUrl && (
                    <div className="rounded-lg border border-sky-200 bg-sky-50/60 p-3">
                      <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-sky-900">
                        <span className="flex items-center gap-1.5">
                          <Globe className="h-3.5 w-3.5 text-sky-700" />
                          Public Vendor Link
                        </span>
                        <a
                          href={publicUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-sky-700 hover:underline"
                        >
                          <span>Open</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                      <div className="flex items-center gap-2">
                        <Input
                          readOnly
                          value={publicUrl}
                          className="h-8 bg-white text-xs text-slate-700"
                        />
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => handleCopyLink(form)}
                          className="shrink-0"
                        >
                          {copiedId === form.id ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-600" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              <span>Copy Link</span>
                            </>
                          )}
                        </Button>
                      </div>
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => navigate(`/forms/${form.id}/edit`)}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handlePreview(form)}
                        disabled={previewLoading}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Preview Form</span>
                      </Button>
                      {(form.status === 'draft' || hasUnpublishedEdits) && (
                        <Button
                          size="sm"
                          onClick={() => handlePublish(form)}
                          disabled={publishingId === form.id}
                        >
                          <Globe className="h-3.5 w-3.5" />
                          <span>
                            {publishingId === form.id ? 'Publishing...' : 'Publish Form'}
                          </span>
                        </Button>
                      )}
                    </div>

                    <Button
                      size="icon"
                      variant="ghost"
                      className="text-slate-400 hover:text-rose-600"
                      onClick={() => setDeleteTarget(form)}
                      aria-label="Delete form"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {/* Preview Dialog */}
      <Dialog open={Boolean(previewData)} onOpenChange={(open) => !open && setPreviewData(null)}>
        <DialogContent className="max-h-[90vh] max-w-4xl gap-3 overflow-y-auto bg-slate-50 p-4 sm:p-5">
          <DialogHeader className="space-y-0.5">
            <DialogTitle className="text-base">Vendor Form Preview</DialogTitle>
            <DialogDescription className="text-xs">
              Vendor view — internal marks are hidden.
            </DialogDescription>
          </DialogHeader>
          {previewData && (
            <AssessmentFormRenderer
              title={previewData.title}
              description={previewData.description}
              questions={previewData.questions}
              isPreview
              onSubmit={() => {
                toast.success('Preview validation passed! Real vendor submissions save to Supabase.')
                setPreviewData(null)
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete Assessment Form?"
        description={`Deleting "${deleteTarget?.title ?? ''}" will permanently delete all versions, questions, and vendor submissions associated with this form.`}
        confirmLabel="Delete Form"
        destructive
        loading={deleting}
        onConfirm={handleDelete}
      />
    </div>
  )
}

