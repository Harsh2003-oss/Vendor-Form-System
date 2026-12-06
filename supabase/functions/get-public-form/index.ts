import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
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

    let token = new URL(req.url).searchParams.get('token') ?? ''
    if (!token && req.method !== 'GET') {
      const body = await req.json().catch(() => ({}))
      token = typeof body?.token === 'string' ? body.token : ''
    }

    if (!token.trim()) {
      return new Response(
        JSON.stringify({ error: 'Form token is required' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false },
    })

    const { data: form, error: formError } = await supabase
      .from('forms')
      .select('id, title, description, share_token, published_version')
      .eq('share_token', token.trim())
      .eq('status', 'published')
      .not('published_version', 'is', null)
      .maybeSingle()

    if (formError) throw formError
    if (!form) {
      return new Response(
        JSON.stringify({ error: 'Assessment form not found or no longer published' }),
        { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      )
    }

    // Explicitly project only public-safe columns (never select marks or max_marks)
    const { data: questions, error: qError } = await supabase
      .from('questions')
      .select('id, question_text, question_type, is_required, sort_order, options(id, label, sort_order)')
      .eq('form_id', form.id)
      .eq('form_version', form.published_version)
      .order('sort_order', { ascending: true })

    if (qError) throw qError

    const sanitizedQuestions = (questions ?? []).map((q) => ({
      id: q.id,
      question_text: q.question_text,
      question_type: q.question_type,
      is_required: q.is_required,
      sort_order: q.sort_order,
      options: [...(q.options ?? [])]
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((o) => ({
          id: o.id,
          label: o.label,
          sort_order: o.sort_order,
        })),
    }))

    return new Response(
      JSON.stringify({
        form: {
          id: form.id,
          title: form.title,
          description: form.description,
          share_token: form.share_token,
        },
        questions: sanitizedQuestions,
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

