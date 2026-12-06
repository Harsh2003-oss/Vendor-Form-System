import { useState, type FormEvent } from 'react'
import { Building2, CheckCircle2, Mail, Send, User } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import type { VendorAnswerSubmission } from '@/lib/publicFormApi'
import { cn } from '@/lib/utils'
import type { PublicQuestion } from '@/types/database'

interface AssessmentFormRendererProps {
  title: string
  description: string
  questions: PublicQuestion[]
  isPreview?: boolean
  submitting?: boolean
  submitError?: string | null
  onSubmit: (payload: {
    vendorCompanyName: string
    vendorContactPerson: string
    vendorEmail: string
    answers: VendorAnswerSubmission[]
  }) => Promise<void> | void
}

export function AssessmentFormRenderer({
  title,
  description,
  questions,
  isPreview = false,
  submitting = false,
  submitError = null,
  onSubmit,
}: AssessmentFormRendererProps) {
  const [vendorCompanyName, setVendorCompanyName] = useState('')
  const [vendorContactPerson, setVendorContactPerson] = useState('')
  const [vendorEmail, setVendorEmail] = useState('')

  // Map question.id -> selected option_id or text answer
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({})
  const [textAnswers, setTextAnswers] = useState<Record<string, string>>({})
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  function clearError(key: string) {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev
      const next = { ...prev }
      delete next[key]
      return next
    })
  }

  async function handleFormSubmit(e: FormEvent) {
    e.preventDefault()

    const errors: Record<string, string> = {}
    if (!vendorCompanyName.trim()) {
      errors.vendorCompanyName = 'Vendor company name is required.'
    }
    if (!vendorContactPerson.trim()) {
      errors.vendorContactPerson = 'Contact person name is required.'
    }
    const cleanEmail = vendorEmail.trim()
    if (!cleanEmail) {
      errors.vendorEmail = 'Vendor email address is required.'
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      errors.vendorEmail = 'Please enter a valid email address.'
    }

    for (const q of questions) {
      if (!q.is_required) continue
      if (q.question_type === 'short_text' || q.question_type === 'long_text') {
        if (!(textAnswers[q.id] ?? '').trim()) {
          errors[q.id] = 'This question is required.'
        }
      } else {
        if (!selectedOptions[q.id]) {
          errors[q.id] = 'Please select an option.'
        }
      }
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors)
      return
    }

    const answers: VendorAnswerSubmission[] = questions.map((q) => {
      if (q.question_type === 'short_text' || q.question_type === 'long_text') {
        return {
          question_id: q.id,
          answer_text: (textAnswers[q.id] ?? '').trim(),
        }
      }
      return {
        question_id: q.id,
        option_id: selectedOptions[q.id] || null,
      }
    })

    await onSubmit({
      vendorCompanyName: vendorCompanyName.trim(),
      vendorContactPerson: vendorContactPerson.trim(),
      vendorEmail: cleanEmail.toLowerCase(),
      answers,
    })
  }

  return (
    <form
      onSubmit={handleFormSubmit}
      noValidate
      className={cn(isPreview ? 'space-y-3' : 'space-y-6')}
    >
      {/* Header Card */}
      <Card className="overflow-hidden border-t-4 border-t-[#0F294A]">
        <CardHeader className={cn(isPreview ? 'space-y-1 p-4' : 'space-y-2 pb-5')}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge variant="secondary" className={cn(isPreview && 'px-2 py-0 text-[11px]')}>
              Vendor Assessment
            </Badge>
            <span className="text-xs text-slate-500">
              {questions.length} {questions.length === 1 ? 'Question' : 'Questions'}
            </span>
          </div>
          <CardTitle
            className={cn(
              'font-bold text-slate-900',
              isPreview ? 'text-lg' : 'text-2xl'
            )}
          >
            {title || 'Untitled Assessment Form'}
          </CardTitle>
          {description && (
            <CardDescription
              className={cn(
                'whitespace-pre-line text-slate-600',
                isPreview ? 'line-clamp-2 text-xs leading-snug' : 'text-sm leading-relaxed'
              )}
            >
              {description}
            </CardDescription>
          )}
        </CardHeader>
      </Card>

      {/* Vendor Details Card */}
      <Card>
        <CardHeader className={cn(isPreview ? 'p-4 pb-2' : 'pb-4')}>
          <CardTitle className={cn(isPreview ? 'text-sm' : 'text-base')}>
            Vendor Information
          </CardTitle>
          {!isPreview && (
            <CardDescription>
              Please provide your organization and contact details before completing the assessment.
            </CardDescription>
          )}
        </CardHeader>
        <CardContent
          className={cn(
            'grid gap-3',
            isPreview ? 'p-4 pt-0 sm:grid-cols-3' : 'gap-4 sm:grid-cols-2'
          )}
        >
          <div className={cn('space-y-1', !isPreview && 'space-y-1.5 sm:col-span-2')}>
            <Label htmlFor="vendor-company" className={cn(isPreview && 'text-xs')}>
              Company Name <span className="text-rose-500">*</span>
            </Label>
            <div className="relative">
              <Building2
                className={cn(
                  'absolute left-3 text-slate-400',
                  isPreview ? 'top-2.5 h-3.5 w-3.5' : 'top-3 h-4 w-4'
                )}
              />
              <Input
                id="vendor-company"
                placeholder="Acme Supplies Ltd."
                value={vendorCompanyName}
                onChange={(e) => {
                  setVendorCompanyName(e.target.value)
                  clearError('vendorCompanyName')
                }}
                className={cn(
                  isPreview ? 'h-9 pl-8 text-xs' : 'pl-9',
                  fieldErrors.vendorCompanyName && 'border-rose-400'
                )}
              />
            </div>
            {fieldErrors.vendorCompanyName && (
              <p className="text-xs text-rose-600">{fieldErrors.vendorCompanyName}</p>
            )}
          </div>

          <div className={cn('space-y-1', !isPreview && 'space-y-1.5')}>
            <Label htmlFor="vendor-contact" className={cn(isPreview && 'text-xs')}>
              Contact Person <span className="text-rose-500">*</span>
            </Label>
            <div className="relative">
              <User
                className={cn(
                  'absolute left-3 text-slate-400',
                  isPreview ? 'top-2.5 h-3.5 w-3.5' : 'top-3 h-4 w-4'
                )}
              />
              <Input
                id="vendor-contact"
                placeholder="Sarah Jenkins"
                value={vendorContactPerson}
                onChange={(e) => {
                  setVendorContactPerson(e.target.value)
                  clearError('vendorContactPerson')
                }}
                className={cn(
                  isPreview ? 'h-9 pl-8 text-xs' : 'pl-9',
                  fieldErrors.vendorContactPerson && 'border-rose-400'
                )}
              />
            </div>
            {fieldErrors.vendorContactPerson && (
              <p className="text-xs text-rose-600">{fieldErrors.vendorContactPerson}</p>
            )}
          </div>

          <div className={cn('space-y-1', !isPreview && 'space-y-1.5')}>
            <Label htmlFor="vendor-email" className={cn(isPreview && 'text-xs')}>
              Email Address <span className="text-rose-500">*</span>
            </Label>
            <div className="relative">
              <Mail
                className={cn(
                  'absolute left-3 text-slate-400',
                  isPreview ? 'top-2.5 h-3.5 w-3.5' : 'top-3 h-4 w-4'
                )}
              />
              <Input
                id="vendor-email"
                type="email"
                placeholder="contact@vendor.com"
                value={vendorEmail}
                onChange={(e) => {
                  setVendorEmail(e.target.value)
                  clearError('vendorEmail')
                }}
                className={cn(
                  isPreview ? 'h-9 pl-8 text-xs' : 'pl-9',
                  fieldErrors.vendorEmail && 'border-rose-400'
                )}
              />
            </div>
            {fieldErrors.vendorEmail && (
              <p className="text-xs text-rose-600">{fieldErrors.vendorEmail}</p>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Assessment Questions */}
      <div className={cn(isPreview ? 'space-y-2.5' : 'space-y-4')}>
        {questions.map((q, index) => {
          const error = fieldErrors[q.id]
          return (
            <Card key={q.id} className={cn(error && 'border-rose-300 ring-1 ring-rose-200')}>
              <CardHeader className={cn(isPreview ? 'p-4 pb-2' : 'pb-3')}>
                <div className="flex items-start justify-between gap-3">
                  <CardTitle
                    className={cn(
                      'font-medium leading-snug text-slate-900',
                      isPreview ? 'text-sm' : 'text-base'
                    )}
                  >
                    <span className="mr-1.5 font-semibold text-primary">Q{index + 1}.</span>
                    {q.question_text}
                    {q.is_required && <span className="ml-1 text-rose-500">*</span>}
                  </CardTitle>
                </div>
              </CardHeader>
              <CardContent className={cn(isPreview && 'p-4 pt-0')}>
                {(q.question_type === 'mcq' || q.question_type === 'yes_no') && (
                  <RadioGroup
                    value={selectedOptions[q.id] ?? ''}
                    onValueChange={(val) => {
                      setSelectedOptions((prev) => ({ ...prev, [q.id]: val }))
                      clearError(q.id)
                    }}
                    className={cn(
                      isPreview ? 'grid gap-2 sm:grid-cols-2 lg:grid-cols-3' : 'space-y-2.5'
                    )}
                  >
                    {q.options.map((opt) => {
                      const isSelected = selectedOptions[q.id] === opt.id
                      return (
                        <label
                          key={opt.id}
                          htmlFor={`${q.id}-${opt.id}`}
                          className={cn(
                            'flex cursor-pointer items-center gap-2.5 rounded-lg border transition-colors',
                            isPreview ? 'px-3 py-2 text-xs' : 'gap-3 px-4 py-3 text-sm',
                            isSelected
                              ? 'border-primary bg-sky-50/70 text-slate-900'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          )}
                        >
                          <RadioGroupItem value={opt.id} id={`${q.id}-${opt.id}`} />
                          <span className="flex-1 font-medium">{opt.label}</span>
                          {isSelected && <CheckCircle2 className="h-3.5 w-3.5 text-primary" />}
                        </label>
                      )
                    })}
                  </RadioGroup>
                )}

                {q.question_type === 'dropdown' && (
                  <Select
                    value={selectedOptions[q.id] ?? ''}
                    onValueChange={(val) => {
                      setSelectedOptions((prev) => ({ ...prev, [q.id]: val }))
                      clearError(q.id)
                    }}
                  >
                    <SelectTrigger className={cn('max-w-md', isPreview && 'h-9 text-xs')}>
                      <SelectValue placeholder="Select an option..." />
                    </SelectTrigger>
                    <SelectContent>
                      {q.options.map((opt) => (
                        <SelectItem key={opt.id} value={opt.id}>
                          {opt.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}

                {q.question_type === 'short_text' && (
                  <Input
                    placeholder="Enter your answer..."
                    value={textAnswers[q.id] ?? ''}
                    onChange={(e) => {
                      setTextAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                      clearError(q.id)
                    }}
                    className={cn(isPreview && 'h-9 text-xs')}
                  />
                )}

                {q.question_type === 'long_text' && (
                  <Textarea
                    rows={isPreview ? 2 : 4}
                    placeholder="Enter your detailed response..."
                    value={textAnswers[q.id] ?? ''}
                    onChange={(e) => {
                      setTextAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                      clearError(q.id)
                    }}
                    className={cn(isPreview && 'min-h-[60px] text-xs')}
                  />
                )}

                {error && <p className="mt-2 text-xs font-medium text-rose-600">{error}</p>}
              </CardContent>
            </Card>
          )
        })}
      </div>

      {submitError && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {submitError}
        </div>
      )}

      <div className="flex items-center justify-end gap-3 pt-1">
        <Button
          type="submit"
          size={isPreview ? 'default' : 'lg'}
          disabled={submitting}
          className={cn(isPreview ? 'min-w-[150px]' : 'min-w-[180px]')}
        >
          <Send className="h-4 w-4" />
          <span>{submitting ? 'Submitting...' : isPreview ? 'Test Submit' : 'Submit Assessment'}</span>
        </Button>
      </div>
    </form>
  )
}

