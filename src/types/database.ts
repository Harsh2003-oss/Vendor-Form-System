export type QuestionType = 'mcq' | 'yes_no' | 'dropdown' | 'short_text' | 'long_text'

export type FormStatus = 'draft' | 'published'

export interface AdminRecord {
  id: string
  email: string
  full_name: string
  created_at: string
}

export interface OptionRecord {
  id: string
  question_id: string
  label: string
  marks: number
  sort_order: number
}

export interface QuestionRecord {
  id: string
  form_id: string
  form_version: number
  question_text: string
  question_type: QuestionType
  is_required: boolean
  sort_order: number
  max_marks: number
  options: OptionRecord[]
}

export interface FormRecord {
  id: string
  admin_id: string
  title: string
  description: string
  status: FormStatus
  share_token: string | null
  draft_version: number
  published_version: number | null
  max_marks: number
  expected_vendor_emails: string[]
  created_at: string
  updated_at: string
}

export interface FormWithStats extends FormRecord {
  question_count: number
  response_count: number
}

export interface SubmissionRecord {
  id: string
  form_id: string
  form_version: number
  vendor_company_name: string
  vendor_contact_person: string
  vendor_email: string
  total_obtained_marks: number
  max_possible_marks: number
  percentage: number
  submitted_at: string
  form?: {
    id: string
    title: string
    share_token: string | null
  }
}

export interface AnswerDetailRecord {
  id: string
  submission_id: string
  question_id: string
  option_id: string | null
  answer_text: string
  marks_obtained: number
  max_marks: number
  question: {
    id: string
    question_text: string
    question_type: QuestionType
    sort_order: number
  } | null
}

// Public-safe types (never contain marks or scoring fields)
export interface PublicOption {
  id: string
  label: string
  sort_order: number
}

export interface PublicQuestion {
  id: string
  question_text: string
  question_type: QuestionType
  is_required: boolean
  sort_order: number
  options: PublicOption[]
}

export interface PublicFormPayload {
  form: {
    id: string
    title: string
    description: string
    share_token: string
  }
  questions: PublicQuestion[]
}

// Form builder local draft state types
export interface DraftOption {
  localId: string
  label: string
  marks: number
}

export interface DraftQuestion {
  localId: string
  question_text: string
  question_type: QuestionType
  is_required: boolean
  options: DraftOption[]
}

