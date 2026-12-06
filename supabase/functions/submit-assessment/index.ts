import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

interface AnswerInput {
  question_id: string
  option_id?: string | null
  answer_text?: string | null
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
    if (!supabaseUrl || !serviceRoleKey) {
      return new Response(
        JSON.stringify({ error: 'Server configuration missing' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const body = await req.json()
    const token = typeof body?.token === 'string' ? body.token.trim() : ''
    const vendorCompanyName = typeof body?.vendor_company_name === 'string' ? body.vendor_company_name.trim() : ''
    const vendorContactPerson = typeof body?.vendor_contact_person === 'string' ? body.vendor_contact_person.trim() : ''
    const vendorEmail = typeof body?.vendor_email === 'string' ? body.vendor_email.trim().toLowerCase() : ''
    const answers: AnswerInput[] = Array.isArray(body?.answers) ? body.answers : []

    if (!token || !vendorCompanyName || !vendorContactPerson || !vendorEmail) {
      return new Response(
        JSON.stringify({ error: 'Vendor company name, contact person, and email are required.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    })

    // Delegate atomic validation, duplicate check, and server-side scoring to PostgreSQL
    const { data, error } = await supabase.rpc('submit_vendor_assessment', {
      p_token: token,
      p_vendor_company_name: vendorCompanyName,
      p_vendor_contact_person: vendorContactPerson,
      p_vendor_email: vendorEmail,
      p_answers: answers,
    })

    if (error) {
      const msg = error.message || 'Submission failed'
      const isDuplicate = msg.includes('DUPLICATE_SUBMISSION')
      const isValidation = msg.includes('VALIDATION_ERROR') || msg.includes('INVALID_TOKEN')
      const isNotFound = msg.includes('FORM_NOT_FOUND')
      const status = isDuplicate ? 409 : isNotFound ? 404 : isValidation ? 400 : 500
      const cleanMessage = msg.replace(/^(DUPLICATE_SUBMISSION|VALIDATION_ERROR|INVALID_TOKEN|FORM_NOT_FOUND):\s*/, '')

      return new Response(
        JSON.stringify({ error: cleanMessage }),
        { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    return new Response(
      JSON.stringify({
        success: true,
        submission_id: data?.submission_id,
        submitted_at: data?.submitted_at,
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unexpected server error'
    return new Response(
      JSON.stringify({ error: message }),
      { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  }
})

