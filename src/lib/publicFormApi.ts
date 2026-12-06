import { supabase } from '@/lib/supabase'
import type { PublicFormPayload } from '@/types/database'

function requireClient() {
  if (!supabase) throw new Error('Supabase is not configured.')
  return supabase
}

export interface VendorAnswerSubmission {
  question_id: string
  option_id?: string | null
  answer_text?: string | null
}

export interface SubmitAssessmentPayload {
  token: string
  vendor_company_name: string
  vendor_contact_person: string
  vendor_email: string
  answers: VendorAnswerSubmission[]
}

/**
 * Retrieves a published form and its questions/options without scoring marks.
 * Uses the Supabase Edge Function first, falling back to the secure SECURITY DEFINER RPC
 * if Edge Functions are not deployed yet. Both paths strictly exclude option marks.
 */
export async function fetchPublicFormByToken(token: string): Promise<PublicFormPayload> {
  const client = requireClient()

  try {
    const { data, error } = await client.functions.invoke<PublicFormPayload>('get-public-form', {
      body: { token },
    })

    if (!error && data && data.form) {
      return data
    }
  } catch {
    // Fall back to secure PostgreSQL RPC below
  }

  const { data: rpcData, error: rpcError } = await client.rpc('get_public_form', {
    p_token: token,
  })

  if (rpcError) {
    const clean = rpcError.message.replace(/^(INVALID_TOKEN|FORM_NOT_FOUND):\s*/, '')
    throw new Error(clean)
  }

  return rpcData as PublicFormPayload
}

/**
 * Submits a vendor's answers to Supabase where marks and percentages are computed
 * exclusively on the server. Never trusts client-calculated scores.
 */
export async function submitVendorAssessment(
  payload: SubmitAssessmentPayload
): Promise<{ success: boolean; submission_id: string; submitted_at: string }> {
  const client = requireClient()

  // Try Edge Function first
  try {
    const { data, error } = await client.functions.invoke('submit-assessment', {
      body: payload,
    })

    if (!error && data?.success) {
      return data as { success: boolean; submission_id: string; submitted_at: string }
    }

    // If Edge Function returned a structured business/validation error (e.g. 400/409), surface it directly.
    // If 404 (Edge Function not deployed yet), fall through to the PostgreSQL RPC.
    if (error && 'context' in error && error.context instanceof Response) {
      if (error.context.status !== 404) {
        const body = await error.context.json().catch(() => null)
        if (body?.error) {
          throw new Error(body.error)
        }
      }
    }
  } catch (err) {
    // Re-throw business/validation errors from Edge Function; fall back only on network/404 unavailability
    if (err instanceof Error && !err.message.includes('FunctionsFetchError') && !err.message.includes('Failed to send a request')) {
      throw err
    }
  }

  const { data: rpcData, error: rpcError } = await client.rpc('submit_vendor_assessment', {
    p_token: payload.token,
    p_vendor_company_name: payload.vendor_company_name,
    p_vendor_contact_person: payload.vendor_contact_person,
    p_vendor_email: payload.vendor_email,
    p_answers: payload.answers,
  })

  if (rpcError) {
    const clean = rpcError.message.replace(
      /^(DUPLICATE_SUBMISSION|VALIDATION_ERROR|INVALID_TOKEN|FORM_NOT_FOUND):\s*/,
      ''
    )
    throw new Error(clean)
  }

  return rpcData as { success: boolean; submission_id: string; submitted_at: string }
}
