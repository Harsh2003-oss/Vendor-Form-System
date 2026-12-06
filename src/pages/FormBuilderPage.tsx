import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Copy,
  CopyPlus,
  ExternalLink,
  Eye,
  Globe,
  Plus,
  Save,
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
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { LoadingSpinner } from '@/components/ui/loading-spinner'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { useAuth } from '@/contexts/AuthContext'
import {
  computeFormMaxMarks,
  computeQuestionMaxMarks,
  fetchFormForEdit,
  isChoiceQuestionType,
  saveOrPublishForm,
} from '@/lib/adminApi'
import { buildPublicFormUrl } from '@/lib/utils'
import type { DraftOption, DraftQuestion, FormRecord, QuestionType } from '@/types/database'

function makeLocalId() {
  return crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`
}

function createDefaultOptions(type: QuestionType): DraftOption[] {
  if (type === 'yes_no') {
    return [
      { localId: makeLocalId(), label: 'Yes', marks: 5 },
      { localId: makeLocalId(), label: 'No', marks: 0 },
    ]
  }
  if (type === 'mcq' || type === 'dropdown') {
    return [
      { localId: makeLocalId(), label: 'Excellent', marks: 5 },
      { localId: makeLocalId(), label: 'Very Good', marks: 4 },
      { localId: makeLocalId(), label: 'Good', marks: 3 },
      { localId: makeLocalId(), label: 'Average', marks: 2 },
      { localId: makeLocalId(), label: 'Poor', marks: 0 },
    ]
  }
  return []
}

function createEmptyQuestion(type: QuestionType = 'mcq'): DraftQuestion {
  return {
    localId: makeLocalId(),
    question_text: '',
    question_type: type,
    is_required: true,
    options: createDefaultOptions(type),
  }
}

export function FormBuilderPage() {
  const { formId } = useParams<{ formId: string }>()
  const isEditMode = Boolean(formId)
  const navigate = useNavigate()
  const { user } = useAuth()

  const [loading, setLoading] = useState(isEditMode)
  const [saving, setSaving] = useState(false)
  const [existingForm, setExistingForm] = useState<FormRecord | null>(null)

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [expectedEmailsText, setExpectedEmailsText] = useState('')
  const [questions, setQuestions] = useState<DraftQuestion[]>(() => [createEmptyQuestion('mcq')])

  const [previewOpen, setPreviewOpen] = useState(false)
  const [copiedLink, setCopiedLink] = useState(false)
  const [deleteQIndex, setDeleteQIndex] = useState<number | null>(null)

  useEffect(() => {
    if (!formId) {
      setExistingForm(null)
      setTitle('')
      setDescription('')
      setExpectedEmailsText('')
      setQuestions([createEmptyQuestion('mcq')])
      setLoading(false)
      return
    }

    setLoading(true)
    fetchFormForEdit(formId)
      .then(({ form, questions: loadedQuestions }) => {
        setExistingForm(form)
        setTitle(form.title)
        setDescription(form.description)
        setExpectedEmailsText((form.expected_vendor_emails ?? []).join('\n'))
        setQuestions(
          loadedQuestions.length > 0
            ? loadedQuestions.map((q) => ({
                localId: q.id,
                question_text: q.question_text,
                question_type: q.question_type,
                is_required: q.is_required,
                options: q.options.map((o) => ({
                  localId: o.id,
                  label: o.label,
                  marks: Number(o.marks),
                })),
              }))
            : [createEmptyQuestion('mcq')]
        )
      })
      .catch((err) => {
        toast.error(err instanceof Error ? err.message : 'Failed to load form')
        navigate('/forms')
      })
      .finally(() => setLoading(false))
  }, [formId, navigate])

  const totalMaxMarks = useMemo(() => computeFormMaxMarks(questions), [questions])

  const parsedExpectedEmails = useMemo(() => {
    return expectedEmailsText
      .split(/[\n,;]+/)
      .map((e) => e.trim().toLowerCase())
      .filter((e) => e.length > 0)
  }, [expectedEmailsText])

  function updateQuestion(index: number, patch: Partial<DraftQuestion>) {
    setQuestions((prev) =>
      prev.map((q, idx) => (idx === index ? { ...q, ...patch } : q))
    )
  }

  function handleQuestionTypeChange(index: number, nextType: QuestionType) {
    setQuestions((prev) =>
      prev.map((q, idx) => {
        if (idx !== index) return q
        let nextOptions = q.options
        if (!isChoiceQuestionType(nextType)) {
          nextOptions = []
        } else if (nextType === 'yes_no') {
          nextOptions = createDefaultOptions('yes_no')
        } else if (!isChoiceQuestionType(q.question_type) || q.options.length === 0) {
          nextOptions = createDefaultOptions(nextType)
        }
        return {
          ...q,
          question_type: nextType,
          options: nextOptions,
        }
      })
    )
  }

  function addQuestion() {
    setQuestions((prev) => [...prev, createEmptyQuestion('mcq')])
  }

  function duplicateQuestion(index: number) {
    setQuestions((prev) => {
      const target = prev[index]
      const clone: DraftQuestion = {
        ...target,
        localId: makeLocalId(),
        question_text: target.question_text ? `${target.question_text} (Copy)` : '',
        options: target.options.map((o) => ({ ...o, localId: makeLocalId() })),
      }
      const copy = [...prev]
      copy.splice(index + 1, 0, clone)
      return copy
    })
    toast.success('Question duplicated')
  }

  function moveQuestion(index: number, direction: -1 | 1) {
    const targetIdx = index + direction
    if (targetIdx < 0 || targetIdx >= questions.length) return
    setQuestions((prev) => {
      const next = [...prev]
      const [item] = next.splice(index, 1)
      next.splice(targetIdx, 0, item)
      return next
    })
  }

  function confirmDeleteQuestion() {
    if (deleteQIndex === null) return
    if (questions.length <= 1) {
      toast.error('An assessment form must have at least one question.')
      setDeleteQIndex(null)
      return
    }
    setQuestions((prev) => prev.filter((_, idx) => idx !== deleteQIndex))
    setDeleteQIndex(null)
    toast.success('Question removed')
  }

  function addOption(qIndex: number) {
    setQuestions((prev) =>
      prev.map((q, idx) =>
        idx === qIndex
          ? {
              ...q,
              options: [
                ...q.options,
                { localId: makeLocalId(), label: `Option ${q.options.length + 1}`, marks: 0 },
              ],
            }
          : q
      )
    )
  }

  function updateOption(qIndex: number, optIndex: number, patch: Partial<DraftOption>) {
    setQuestions((prev) =>
      prev.map((q, idx) =>
        idx === qIndex
          ? {
              ...q,
              options: q.options.map((o, oIdx) => (oIdx === optIndex ? { ...o, ...patch } : o)),
            }
          : q
      )
    )
  }

  function deleteOption(qIndex: number, optIndex: number) {
    const q = questions[qIndex]
    if (q.question_type === 'yes_no' && q.options.length <= 2) {
      toast.error('Yes/No questions require at least 2 options.')
      return
    }
    if (q.options.length <= 1) {
      toast.error('Choice questions require at least 1 option.')
      return
    }
    setQuestions((prev) =>
      prev.map((item, idx) =>
        idx === qIndex
          ? { ...item, options: item.options.filter((_, oIdx) => oIdx !== optIndex) }
          : item
      )
    )
  }

  function validateBuilder(): string | null {
    if (!title.trim()) return 'Please enter a form title.'
    if (questions.length === 0) return 'Add at least one question.'

    for (const email of parsedExpectedEmails) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return `Invalid expected vendor email: ${email}`
      }
    }

    for (let i = 0; i < questions.length; i++) {
      const q = questions[i]
      if (!q.question_text.trim()) {
        return `Question ${i + 1} is missing its question text.`
      }
      if (isChoiceQuestionType(q.question_type)) {
        if (q.options.length === 0) {
          return `Question ${i + 1} needs at least one option.`
        }
        for (let j = 0; j < q.options.length; j++) {
          if (!q.options[j].label.trim()) {
            return `Question ${i + 1}, Option ${j + 1} needs a label.`
          }
          if (Number(q.options[j].marks) < 0 || Number.isNaN(Number(q.options[j].marks))) {
            return `Question ${i + 1}, Option ${j + 1} must have non-negative marks.`
          }
        }
      }
    }
    return null
  }

  async function handleSave(publish: boolean) {
    if (!user) return
    const validationError = validateBuilder()
    if (validationError) {
      toast.error(validationError)
      return
    }

    setSaving(true)
    try {
      const saved = await saveOrPublishForm({
        formId: existingForm?.id,
        adminId: user.id,
        title,
        description,
        expectedVendorEmails: parsedExpectedEmails,
        questions,
        publish,
      })
      setExistingForm(saved)
      toast.success(
        publish
          ? 'Form published! Copy the generated link below to share with vendors.'
          : 'Form saved as draft.'
      )
      if (!formId) {
        navigate(`/forms/${saved.id}/edit`, { replace: true })
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to save form')
    } finally {
      setSaving(false)
    }
  }

  async function handleCopyPublicUrl() {
    if (!existingForm?.share_token) return
    const url = buildPublicFormUrl(existingForm.share_token)
    try {
      await navigator.clipboard.writeText(url)
      setCopiedLink(true)
      toast.success('Public form link copied to clipboard')
      setTimeout(() => setCopiedLink(false), 2000)
    } catch {
      toast.error('Could not copy automatically. Copy the URL from the box.')
    }
  }

  if (loading) {
    return <LoadingSpinner label="Loading form builder..." />
  }

  const publicUrl = existingForm?.share_token ? buildPublicFormUrl(existingForm.share_token) : null

  return (
    <div className="space-y-6 pb-12">
      {/* Sticky Top Action Bar */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" onClick={() => navigate('/forms')}>
            <ArrowLeft className="h-4 w-4" />
            <span>My Forms</span>
          </Button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold tracking-tight text-slate-900">
                {isEditMode ? 'Edit Assessment Form' : 'Dynamic Form Builder'}
              </h1>
              {existingForm ? (
                <Badge variant={existingForm.status === 'published' ? 'success' : 'warning'}>
                  {existingForm.status === 'published' ? 'Published' : 'Draft'} · v
                  {existingForm.draft_version}
                </Badge>
              ) : (
                <Badge variant="secondary">New Form</Badge>
              )}
            </div>
            <p className="text-xs text-slate-500">
              {questions.length} {questions.length === 1 ? 'question' : 'questions'} · Maximum
              Possible Marks: <strong className="text-primary">{totalMaxMarks}</strong>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="outline" onClick={() => setPreviewOpen(true)} disabled={saving}>
            <Eye className="h-4 w-4" />
            <span>Preview Form</span>
          </Button>
          <Button variant="secondary" onClick={() => handleSave(false)} disabled={saving}>
            <Save className="h-4 w-4" />
            <span>{saving ? 'Saving...' : 'Save as Draft'}</span>
          </Button>
          <Button onClick={() => handleSave(true)} disabled={saving}>
            <Globe className="h-4 w-4" />
            <span>{saving ? 'Publishing...' : 'Publish Form'}</span>
          </Button>
        </div>
      </div>

      {/* Generated Public URL Card (when published) */}
      {existingForm?.status === 'published' && publicUrl && (
        <Card className="border-sky-200 bg-sky-50/70">
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-sky-900">
                <Globe className="h-3.5 w-3.5 text-sky-700" />
                Published Vendor Link (Live v{existingForm.published_version})
              </p>
              <p className="mt-0.5 text-xs text-sky-800">
                Copy this secure URL and paste it into an email to your vendors. Internal marks are
                never exposed.
              </p>
              <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
                <Input readOnly value={publicUrl} className="bg-white text-sm text-slate-800" />
                <div className="flex shrink-0 items-center gap-2">
                  <Button type="button" variant="secondary" onClick={handleCopyPublicUrl}>
                    {copiedLink ? (
                      <>
                        <Check className="h-4 w-4 text-emerald-600" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-4 w-4" />
                        <span>Copy Link</span>
                      </>
                    )}
                  </Button>
                  <Button type="button" variant="outline" onClick={() => setPreviewOpen(true)}>
                    <Eye className="h-4 w-4" />
                    <span>Preview</span>
                  </Button>
                  <Button type="button" variant="outline" asChild>
                    <a href={publicUrl} target="_blank" rel="noreferrer">
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  </Button>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Version preservation notice if editing a published form */}
      {existingForm?.status === 'published' && (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 shadow-sm">
          <strong>Version Safety:</strong> Editing and saving changes creates a new draft version
          without altering the scoring or questions of previous vendor submissions. Click{' '}
          <strong>Publish Form</strong> when you are ready for new vendors to use the updated
          version.
        </div>
      )}

      {/* Form Metadata Card */}
      <Card>
        <CardHeader>
          <CardTitle>Form Details</CardTitle>
          <CardDescription>
            Enter the title and instructions shown at the top of the vendor assessment.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="form-title">
              Form Title <span className="text-rose-500">*</span>
            </Label>
            <Input
              id="form-title"
              placeholder="e.g. Annual Supplier Quality & Compliance Assessment"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="form-description">Form Description</Label>
            <Textarea
              id="form-description"
              rows={3}
              placeholder="Describe the purpose of this vendor assessment and any instructions..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="expected-vendors">
              Expected Vendor Emails <span className="font-normal text-slate-400">(Optional)</span>
            </Label>
            <Textarea
              id="expected-vendors"
              rows={2}
              placeholder="vendor1@acme.com, vendor2@globex.com (comma or newline separated — used to track Pending Responses)"
              value={expectedEmailsText}
              onChange={(e) => setExpectedEmailsText(e.target.value)}
            />
            <p className="text-xs text-slate-500">
              {parsedExpectedEmails.length > 0
                ? `${parsedExpectedEmails.length} expected vendor email(s) configured for completion tracking.`
                : 'Leave blank to allow any vendor with the link without tracking pending invitations.'}
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Questions List */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Assessment Questions</h2>
            <p className="text-xs text-slate-500">
              Assign marks to every option. Maximum possible marks update automatically.
            </p>
          </div>
          <Button type="button" variant="secondary" onClick={addQuestion}>
            <Plus className="h-4 w-4" />
            <span>Add Question</span>
          </Button>
        </div>

        {questions.map((q, qIndex) => {
          const qMaxMarks = computeQuestionMaxMarks(q)
          const isChoice = isChoiceQuestionType(q.question_type)

          return (
            <Card key={q.localId} className="border-l-4 border-l-primary">
              <CardHeader className="pb-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Badge variant="default">Q{qIndex + 1}</Badge>
                    <Badge variant="outline">
                      {isChoice ? `Max: ${qMaxMarks} Marks` : 'Qualitative (0 Marks)'}
                    </Badge>
                  </div>

                  <div className="flex items-center gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={qIndex === 0}
                      onClick={() => moveQuestion(qIndex, -1)}
                      title="Move up"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      disabled={qIndex === questions.length - 1}
                      onClick={() => moveQuestion(qIndex, 1)}
                      title="Move down"
                    >
                      <ArrowDown className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => duplicateQuestion(qIndex)}
                      title="Duplicate question"
                    >
                      <CopyPlus className="h-4 w-4" />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="text-slate-400 hover:text-rose-600"
                      onClick={() => setDeleteQIndex(qIndex)}
                      title="Delete question"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="grid gap-4 md:grid-cols-3">
                  <div className="space-y-1.5 md:col-span-2">
                    <Label>
                      Question Text <span className="text-rose-500">*</span>
                    </Label>
                    <Input
                      placeholder="e.g. How would you rate your product quality?"
                      value={q.question_text}
                      onChange={(e) =>
                        updateQuestion(qIndex, { question_text: e.target.value })
                      }
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label>Question Type</Label>
                    <Select
                      value={q.question_type}
                      onValueChange={(val) =>
                        handleQuestionTypeChange(qIndex, val as QuestionType)
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="mcq">Multiple Choice (MCQ)</SelectItem>
                        <SelectItem value="yes_no">Yes / No</SelectItem>
                        <SelectItem value="dropdown">Dropdown</SelectItem>
                        <SelectItem value="short_text">Short Text</SelectItem>
                        <SelectItem value="long_text">Long Text</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                {/* Options Editor for Choice Questions */}
                {isChoice ? (
                  <div className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                        Answer Options &amp; Marks
                      </span>
                      <span className="text-xs text-slate-500">Hidden from vendors</span>
                    </div>

                    <div className="space-y-2">
                      {q.options.map((opt, optIndex) => (
                        <div key={opt.localId} className="flex items-center gap-2">
                          <Input
                            placeholder={`Option ${optIndex + 1}`}
                            value={opt.label}
                            onChange={(e) =>
                              updateOption(qIndex, optIndex, { label: e.target.value })
                            }
                            className="flex-1 bg-white"
                          />
                          <div className="flex w-32 items-center gap-1.5">
                            <Input
                              type="number"
                              min={0}
                              step="0.5"
                              value={opt.marks}
                              onChange={(e) =>
                                updateOption(qIndex, optIndex, {
                                  marks: e.target.value === '' ? 0 : Number(e.target.value),
                                })
                              }
                              className="bg-white text-right"
                              aria-label="Marks"
                            />
                            <span className="text-xs font-medium text-slate-500">pts</span>
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="text-slate-400 hover:text-rose-600"
                            onClick={() => deleteOption(qIndex, optIndex)}
                            title="Delete option"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      ))}
                    </div>

                    {q.question_type !== 'yes_no' && (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => addOption(qIndex)}
                        className="mt-1"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Add Option</span>
                      </Button>
                    )}
                  </div>
                ) : (
                  <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-3 text-xs text-slate-500">
                    {q.question_type === 'short_text'
                      ? 'Vendors will see a single-line text input. Text responses are recorded qualitatively (0 marks).'
                      : 'Vendors will see a multi-line text area. Text responses are recorded qualitatively (0 marks).'}
                  </div>
                )}

                <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                  <div className="flex items-center gap-2.5">
                    <Switch
                      id={`req-${q.localId}`}
                      checked={q.is_required}
                      onCheckedChange={(checked) =>
                        updateQuestion(qIndex, { is_required: checked })
                      }
                    />
                    <Label htmlFor={`req-${q.localId}`} className="cursor-pointer text-xs">
                      Required question
                    </Label>
                  </div>
                </div>
              </CardContent>
            </Card>
          )
        })}

        <Button
          type="button"
          variant="outline"
          onClick={addQuestion}
          className="w-full border-dashed py-6 text-primary hover:bg-sky-50"
        >
          <Plus className="h-4 w-4" />
          <span>Add Another Question</span>
        </Button>
      </div>

      {/* Preview Modal */}
      <Dialog open={previewOpen} onOpenChange={setPreviewOpen}>
        <DialogContent className="max-h-[90vh] max-w-4xl gap-3 overflow-y-auto bg-slate-50 p-4 sm:p-5">
          <DialogHeader className="space-y-0.5">
            <DialogTitle className="text-base">Vendor Form Preview</DialogTitle>
            <DialogDescription className="text-xs">
              Vendor view — internal marks are hidden.
            </DialogDescription>
          </DialogHeader>
          <AssessmentFormRenderer
            title={title}
            description={description}
            questions={questions.map((q, idx) => ({
              id: q.localId,
              question_text: q.question_text || `Question ${idx + 1}`,
              question_type: q.question_type,
              is_required: q.is_required,
              sort_order: idx,
              options: q.options.map((o, oIdx) => ({
                id: o.localId,
                label: o.label || `Option ${oIdx + 1}`,
                sort_order: oIdx,
              })),
            }))}
            isPreview
            onSubmit={() => {
              toast.success('Preview check passed! Publish the form to accept real vendor submissions.')
              setPreviewOpen(false)
            }}
          />
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={deleteQIndex !== null}
        onOpenChange={(open) => !open && setDeleteQIndex(null)}
        title="Delete Question?"
        description="Are you sure you want to remove this question and its options from the form?"
        confirmLabel="Delete Question"
        destructive
        onConfirm={confirmDeleteQuestion}
      />
    </div>
  )
}

