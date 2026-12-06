import { supabase } from '@/lib/supabase'
import { generateShareToken } from '@/lib/utils'
import type {
  AnswerDetailRecord,
  DraftQuestion,
  FormRecord,
  FormWithStats,
  QuestionRecord,
  SubmissionRecord,
} from '@/types/database'

function requireClient() {
  if (!supabase) throw new Error('Supabase client is not configured.')
  return supabase
}

export function isChoiceQuestionType(type: DraftQuestion['question_type']) {
  return type === 'mcq' || type === 'yes_no' || type === 'dropdown'
}

export function computeQuestionMaxMarks(q: Pick<DraftQuestion, 'question_type' | 'options'>): number {
  if (!isChoiceQuestionType(q.question_type) || q.options.length === 0) return 0
  return q.options.reduce((max, opt) => {
    const val = Number.isFinite(opt.marks) ? Math.max(0, opt.marks) : 0
    return Math.max(max, val)
  }, 0)
}

export function computeFormMaxMarks(questions: DraftQuestion[]): number {
  return questions.reduce((sum, q) => sum + computeQuestionMaxMarks(q), 0)
}

export async function fetchDashboardOverview() {
  const client = requireClient()

  const [{ data: formsData, error: formsError }, { data: submissionsData, error: subError }] =
    await Promise.all([
      client
        .from('forms')
        .select('*')
        .order('updated_at', { ascending: false }),
      client
        .from('submissions')
        .select('*, form:forms(id, title, share_token)')
        .order('submitted_at', { ascending: false }),
    ])

  if (formsError) throw formsError
  if (subError) throw subError

  const forms = (formsData ?? []) as FormRecord[]
  const submissions = (submissionsData ?? []) as SubmissionRecord[]

  // Compute pending responses from forms that define an expected_vendor_emails list
  const submittedByForm = new Map<string, Set<string>>()
  for (const s of submissions) {
    const set = submittedByForm.get(s.form_id) ?? new Set<string>()
    set.add(s.vendor_email.trim().toLowerCase())
    submittedByForm.set(s.form_id, set)
  }

  let pendingResponses = 0
  let totalExpectedInvites = 0
  let completedInvited = 0

  for (const form of forms) {
    if (form.status !== 'published') continue
    const expected = (form.expected_vendor_emails ?? [])
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean)
    if (expected.length === 0) continue

    const uniqueExpected = Array.from(new Set(expected))
    const submittedSet = submittedByForm.get(form.id) ?? new Set<string>()
    totalExpectedInvites += uniqueExpected.length
    for (const email of uniqueExpected) {
      if (submittedSet.has(email)) {
        completedInvited += 1
      } else {
        pendingResponses += 1
      }
    }
  }

  const averageScore =
    submissions.length > 0
      ? Number(
          (
            submissions.reduce((acc, s) => acc + Number(s.percentage || 0), 0) /
            submissions.length
          ).toFixed(2)
        )
      : 0

  return {
    forms,
    submissions,
    stats: {
      totalForms: forms.length,
      totalResponses: submissions.length,
      pendingResponses,
      totalExpectedInvites,
      completedInvited,
      averageScore,
    },
  }
}

export async function fetchFormsWithStats(): Promise<FormWithStats[]> {
  const client = requireClient()

  const [{ data: formsData, error: formsError }, { data: qData, error: qError }, { data: sData, error: sError }] =
    await Promise.all([
      client.from('forms').select('*').order('updated_at', { ascending: false }),
      client.from('questions').select('id, form_id, form_version'),
      client.from('submissions').select('id, form_id'),
    ])

  if (formsError) throw formsError
  if (qError) throw qError
  if (sError) throw sError

  const forms = (formsData ?? []) as FormRecord[]
  const questions = (qData ?? []) as Array<{ id: string; form_id: string; form_version: number }>
  const submissions = (sData ?? []) as Array<{ id: string; form_id: string }>

  return forms.map((form) => {
    const questionCount = questions.filter(
      (q) => q.form_id === form.id && q.form_version === form.draft_version
    ).length
    const responseCount = submissions.filter((s) => s.form_id === form.id).length
    return {
      ...form,
      question_count: questionCount,
      response_count: responseCount,
    }
  })
}

export async function fetchFormForEdit(formId: string): Promise<{
  form: FormRecord
  questions: QuestionRecord[]
}> {
  const client = requireClient()

  const { data: form, error: formError } = await client
    .from('forms')
    .select('*')
    .eq('id', formId)
    .single()

  if (formError) throw formError

  const typedForm = form as FormRecord

  const { data: qData, error: qError } = await client
    .from('questions')
    .select('*, options(*)')
    .eq('form_id', typedForm.id)
    .eq('form_version', typedForm.draft_version)
    .order('sort_order', { ascending: true })

  if (qError) throw qError

  const questions = ((qData ?? []) as QuestionRecord[]).map((q) => ({
    ...q,
    options: [...(q.options ?? [])].sort((a, b) => a.sort_order - b.sort_order),
  }))

  return { form: typedForm, questions }
}

export interface SaveFormInput {
  formId?: string
  adminId: string
  title: string
  description: string
  expectedVendorEmails: string[]
  questions: DraftQuestion[]
  publish: boolean
}

export async function saveOrPublishForm(input: SaveFormInput): Promise<FormRecord> {
  const client = requireClient()
  const cleanTitle = input.title.trim()
  const cleanDesc = input.description.trim()
  const cleanEmails = Array.from(
    new Set(input.expectedVendorEmails.map((e) => e.trim().toLowerCase()).filter(Boolean))
  )
  const totalMaxMarks = computeFormMaxMarks(input.questions)

  let formRecord: FormRecord
  let targetVersion = 1

  if (!input.formId) {
    const shareToken = input.publish ? generateShareToken() : null
    const { data: created, error: createError } = await client
      .from('forms')
      .insert({
        admin_id: input.adminId,
        title: cleanTitle,
        description: cleanDesc,
        status: input.publish ? 'published' : 'draft',
        share_token: shareToken,
        draft_version: 1,
        published_version: input.publish ? 1 : null,
        max_marks: totalMaxMarks,
        expected_vendor_emails: cleanEmails,
      })
      .select('*')
      .single()

    if (createError) throw createError
    formRecord = created as FormRecord
    targetVersion = 1
  } else {
    const { data: existing, error: fetchError } = await client
      .from('forms')
      .select('*')
      .eq('id', input.formId)
      .single()

    if (fetchError) throw fetchError
    const existingForm = existing as FormRecord

    // Preserve published form versions: if draft_version matches published_version, fork a new version!
    if (
      existingForm.published_version !== null &&
      existingForm.draft_version === existingForm.published_version
    ) {
      targetVersion = existingForm.published_version + 1
    } else {
      targetVersion = existingForm.draft_version
      // Clear out previous questions in the unpublished draft version
      const { error: delError } = await client
        .from('questions')
        .delete()
        .eq('form_id', existingForm.id)
        .eq('form_version', targetVersion)

      if (delError) throw delError
    }

    const nextShareToken = input.publish
      ? existingForm.share_token || generateShareToken()
      : existingForm.share_token

    const updatePayload: Partial<FormRecord> = {
      title: cleanTitle,
      description: cleanDesc,
      expected_vendor_emails: cleanEmails,
      draft_version: targetVersion,
      share_token: nextShareToken,
    }

    if (input.publish) {
      updatePayload.status = 'published'
      updatePayload.published_version = targetVersion
      updatePayload.max_marks = totalMaxMarks
    } else if (existingForm.published_version === null) {
      updatePayload.max_marks = totalMaxMarks
    }

    const { data: updated, error: updateError } = await client
      .from('forms')
      .update(updatePayload)
      .eq('id', existingForm.id)
      .select('*')
      .single()

    if (updateError) throw updateError
    formRecord = updated as FormRecord
  }

  // Insert questions and options for targetVersion
  for (let i = 0; i < input.questions.length; i++) {
    const q = input.questions[i]
    const qMax = computeQuestionMaxMarks(q)

    const { data: insertedQ, error: qInsertError } = await client
      .from('questions')
      .insert({
        form_id: formRecord.id,
        form_version: targetVersion,
        question_text: q.question_text.trim(),
        question_type: q.question_type,
        is_required: q.is_required,
        sort_order: i,
        max_marks: qMax,
      })
      .select('id')
      .single()

    if (qInsertError) throw qInsertError

    if (isChoiceQuestionType(q.question_type) && q.options.length > 0) {
      const optionRows = q.options.map((opt, optIdx) => ({
        question_id: insertedQ.id,
        label: opt.label.trim(),
        marks: Math.max(0, Number(opt.marks) || 0),
        sort_order: optIdx,
      }))

      const { error: optError } = await client.from('options').insert(optionRows)
      if (optError) throw optError
    }
  }

  return formRecord
}

export async function publishExistingForm(formId: string): Promise<FormRecord> {
  const client = requireClient()

  const { data: existing, error: fetchError } = await client
    .from('forms')
    .select('*')
    .eq('id', formId)
    .single()

  if (fetchError) throw fetchError
  const form = existing as FormRecord

  const { data: questions, error: qError } = await client
    .from('questions')
    .select('id, max_marks')
    .eq('form_id', form.id)
    .eq('form_version', form.draft_version)

  if (qError) throw qError
  if (!questions || questions.length === 0) {
    throw new Error('Cannot publish an empty form. Add at least one question first.')
  }

  const maxMarks = questions.reduce((sum, q) => sum + Number(q.max_marks || 0), 0)
  const shareToken = form.share_token || generateShareToken()

  const { data: updated, error: updateError } = await client
    .from('forms')
    .update({
      status: 'published',
      published_version: form.draft_version,
      share_token: shareToken,
      max_marks: maxMarks,
    })
    .eq('id', form.id)
    .select('*')
    .single()

  if (updateError) throw updateError
  return updated as FormRecord
}

export async function deleteForm(formId: string): Promise<void> {
  const client = requireClient()
  const { error } = await client.from('forms').delete().eq('id', formId)
  if (error) throw error
}

export async function fetchSubmissionDetail(submissionId: string): Promise<{
  submission: SubmissionRecord
  answers: AnswerDetailRecord[]
}> {
  const client = requireClient()

  const { data: subData, error: subError } = await client
    .from('submissions')
    .select('*, form:forms(id, title, share_token)')
    .eq('id', submissionId)
    .single()

  if (subError) throw subError

  const { data: ansData, error: ansError } = await client
    .from('answers')
    .select('*, question:questions(id, question_text, question_type, sort_order)')
    .eq('submission_id', submissionId)

  if (ansError) throw ansError

  const answers = ((ansData ?? []) as Array<Record<string, unknown>>).map((row) => ({
    ...(row as unknown as Omit<AnswerDetailRecord, 'question'>),
    question: Array.isArray(row.question)
      ? ((row.question[0] as AnswerDetailRecord['question']) ?? null)
      : ((row.question as AnswerDetailRecord['question']) ?? null),
  })).sort(
    (a, b) => (a.question?.sort_order ?? 0) - (b.question?.sort_order ?? 0)
  )

  return {
    submission: subData as SubmissionRecord,
    answers,
  }
}

export async function deleteSubmission(submissionId: string): Promise<void> {
  const client = requireClient()
  const { error } = await client.from('submissions').delete().eq('id', submissionId)
  if (error) throw error
}

export async function fetchAnalyticsDataset() {
  const client = requireClient()

  const [
    { data: formsData, error: formsError },
    { data: submissionsData, error: subError },
    { data: answersData, error: ansError },
  ] = await Promise.all([
    client.from('forms').select('*').order('created_at', { ascending: false }),
    client
      .from('submissions')
      .select('*, form:forms(id, title, share_token)')
      .order('submitted_at', { ascending: false }),
    client
      .from('answers')
      .select('id, submission_id, question_id, marks_obtained, max_marks, question:questions(id, form_id, form_version, question_text, question_type, sort_order, max_marks)'),
  ])

  if (formsError) throw formsError
  if (subError) throw subError
  if (ansError) throw ansError

  return {
    forms: (formsData ?? []) as FormRecord[],
    submissions: (submissionsData ?? []) as SubmissionRecord[],
    answers: ((answersData ?? []) as Array<Record<string, unknown>>).map((row) => ({
      id: String(row.id),
      submission_id: String(row.submission_id),
      question_id: String(row.question_id),
      marks_obtained: Number(row.marks_obtained ?? 0),
      max_marks: Number(row.max_marks ?? 0),
      question: Array.isArray(row.question)
        ? ((row.question[0] as {
            id: string
            form_id: string
            form_version: number
            question_text: string
            question_type: string
            sort_order: number
            max_marks: number
          }) ?? null)
        : ((row.question as {
            id: string
            form_id: string
            form_version: number
            question_text: string
            question_type: string
            sort_order: number
            max_marks: number
          } | null) ?? null),
    })),
  }
}
