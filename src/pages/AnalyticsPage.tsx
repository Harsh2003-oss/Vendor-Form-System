import { useEffect, useMemo, useState } from 'react'
import { BarChart3, RefreshCw } from 'lucide-react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { EmptyState } from '@/components/ui/empty-state'
import { LoadingSpinner } from '@/components/ui/loading-spinner'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { fetchAnalyticsDataset } from '@/lib/adminApi'
import type { FormRecord, SubmissionRecord } from '@/types/database'

interface AnswerMetricRow {
  id: string
  submission_id: string
  question_id: string
  marks_obtained: number
  max_marks: number
  question: {
    id: string
    form_id: string
    form_version: number
    question_text: string
    question_type: string
    sort_order: number
    max_marks: number
  } | null
}

export function AnalyticsPage() {
  const [loading, setLoading] = useState(true)
  const [forms, setForms] = useState<FormRecord[]>([])
  const [submissions, setSubmissions] = useState<SubmissionRecord[]>([])
  const [answers, setAnswers] = useState<AnswerMetricRow[]>([])
  const [selectedFormId, setSelectedFormId] = useState<string>('all')

  async function loadAnalytics() {
    setLoading(true)
    try {
      const data = await fetchAnalyticsDataset()
      setForms(data.forms)
      setSubmissions(data.submissions)
      setAnswers(data.answers)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to load analytics')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadAnalytics()
  }, [])

  const filteredForms = useMemo(() => {
    if (selectedFormId === 'all') return forms
    return forms.filter((f) => f.id === selectedFormId)
  }, [forms, selectedFormId])

  const filteredSubmissions = useMemo(() => {
    if (selectedFormId === 'all') return submissions
    return submissions.filter((s) => s.form_id === selectedFormId)
  }, [submissions, selectedFormId])

  // 1. Pie Chart: Completed vs Pending (only where expected vendor list exists)
  const completionData = useMemo(() => {
    const submittedByForm = new Map<string, Set<string>>()
    for (const s of filteredSubmissions) {
      const set = submittedByForm.get(s.form_id) ?? new Set<string>()
      set.add(s.vendor_email.trim().toLowerCase())
      submittedByForm.set(s.form_id, set)
    }

    let completed = 0
    let pending = 0
    for (const f of filteredForms) {
      if (f.status !== 'published') continue
      const expected = Array.from(
        new Set(
          (f.expected_vendor_emails ?? [])
            .map((e) => e.trim().toLowerCase())
            .filter(Boolean)
        )
      )
      if (expected.length === 0) continue
      const subSet = submittedByForm.get(f.id) ?? new Set<string>()
      for (const email of expected) {
        if (subSet.has(email)) completed += 1
        else pending += 1
      }
    }

    if (completed === 0 && pending === 0) return []
    return [
      { name: 'Completed', value: completed, color: '#0F294A' },
      { name: 'Pending', value: pending, color: '#38BDF8' },
    ].filter((d) => d.value > 0)
  }, [filteredForms, filteredSubmissions])

  // 2. Vendor Performance Pie Chart
  const performanceData = useMemo(() => {
    if (filteredSubmissions.length === 0) return []
    let excellent = 0
    let good = 0
    let average = 0
    let poor = 0
    for (const s of filteredSubmissions) {
      const pct = Number(s.percentage)
      if (pct >= 80) excellent += 1
      else if (pct >= 60) good += 1
      else if (pct >= 40) average += 1
      else poor += 1
    }
    return [
      { name: 'Excellent', value: excellent, color: '#10B981' },
      { name: 'Good', value: good, color: '#0284C7' },
      { name: 'Average', value: average, color: '#F59E0B' },
      { name: 'Poor', value: poor, color: '#EF4444' },
    ].filter((d) => d.value > 0)
  }, [filteredSubmissions])

  // 3. Bar Chart: Vendor-wise percentage scores
  const vendorScoreBarData = useMemo(() => {
    return filteredSubmissions.slice(0, 15).map((s) => ({
      vendor: s.vendor_company_name,
      percentage: Number(s.percentage),
      formTitle: s.form?.title ?? '',
    }))
  }, [filteredSubmissions])

  // 4. Question-wise Chart: Average marks received for each question
  const effectiveQuestionFormId = useMemo(() => {
    if (selectedFormId !== 'all') return selectedFormId
    // Default to the first form with submissions or first form overall
    if (submissions.length > 0) return submissions[0].form_id
    return forms[0]?.id ?? 'all'
  }, [selectedFormId, submissions, forms])

  const questionAverageData = useMemo(() => {
    if (effectiveQuestionFormId === 'all') return []
    const relevantSubIds = new Set(
      submissions
        .filter((s) => s.form_id === effectiveQuestionFormId)
        .map((s) => s.id)
    )

    const grouped = new Map<
      string,
      {
        label: string
        questionText: string
        sortOrder: number
        totalMarks: number
        maxMarks: number
        count: number
      }
    >()

    for (const ans of answers) {
      if (!relevantSubIds.has(ans.submission_id)) continue
      if (!ans.question) continue
      // Only include scored questions (max_marks > 0) in marks average chart
      if (Number(ans.max_marks) <= 0) continue

      const key = `${ans.question.sort_order}-${ans.question.question_text}`
      const existing = grouped.get(key)
      if (existing) {
        existing.totalMarks += Number(ans.marks_obtained)
        existing.count += 1
      } else {
        grouped.set(key, {
          label: `Q${ans.question.sort_order + 1}`,
          questionText: ans.question.question_text,
          sortOrder: ans.question.sort_order,
          totalMarks: Number(ans.marks_obtained),
          maxMarks: Number(ans.max_marks),
          count: 1,
        })
      }
    }

    return Array.from(grouped.values())
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((item) => ({
        name: item.label,
        questionText: item.questionText,
        averageMarks: Number((item.totalMarks / item.count).toFixed(2)),
        maxMarks: item.maxMarks,
      }))
  }, [answers, submissions, effectiveQuestionFormId])

  if (loading) {
    return <LoadingSpinner label="Loading analytics..." />
  }

  const activeQuestionFormTitle =
    forms.find((f) => f.id === effectiveQuestionFormId)?.title ?? 'Selected Form'

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Analytics &amp; Insights
          </h1>
          <p className="text-sm text-slate-500">
            Live evaluation charts powered by actual vendor submissions in Supabase.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Select value={selectedFormId} onValueChange={setSelectedFormId}>
            <SelectTrigger className="w-56 bg-white">
              <SelectValue placeholder="Filter by form" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Assessment Forms</SelectItem>
              {forms.map((f) => (
                <SelectItem key={f.id} value={f.id}>
                  {f.title}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Button variant="outline" size="icon" onClick={loadAnalytics} title="Refresh analytics">
            <RefreshCw className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {forms.length === 0 ? (
        <EmptyState
          icon={BarChart3}
          title="No analytics data available yet"
          description="Create and publish a vendor assessment form to start collecting responses and viewing charts."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* 1. Completed vs Pending Pie Chart */}
          <Card>
            <CardHeader>
              <CardTitle>Completed vs Pending Submissions</CardTitle>
              <CardDescription>
                Tracks completion for published forms with an expected vendor email list.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {completionData.length === 0 ? (
                <div className="flex h-72 items-center justify-center rounded-lg bg-slate-50 px-6 text-center text-sm text-slate-500">
                  No expected vendor emails are configured on the selected published form(s). Add
                  expected vendor emails in the Form Builder to track pending vs completed
                  submissions.
                </div>
              ) : (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={completionData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={58}
                        outerRadius={92}
                        paddingAngle={3}
                        label
                      >
                        {completionData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>

          {/* 2. Vendor Performance Pie Chart */}
          <Card>
            <CardHeader>
              <CardTitle>Vendor Performance Distribution</CardTitle>
              <CardDescription>
                Breakdown into Excellent (80%+), Good (60–79%), Average (40–59%), Poor (&lt;40%).
              </CardDescription>
            </CardHeader>
            <CardContent>
              {performanceData.length === 0 ? (
                <div className="flex h-72 items-center justify-center rounded-lg bg-slate-50 px-6 text-center text-sm text-slate-500">
                  No vendor submissions recorded yet for the selected filter.
                </div>
              ) : (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={performanceData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={58}
                        outerRadius={92}
                        paddingAngle={3}
                        label
                      >
                        {performanceData.map((entry) => (
                          <Cell key={entry.name} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>

          {/* 3. Bar Chart: Vendor-wise Percentage Scores */}
          <Card>
            <CardHeader>
              <CardTitle>Vendor-Wise Percentage Scores</CardTitle>
              <CardDescription>
                Percentage score comparison across submitted vendors (up to 15 most recent).
              </CardDescription>
            </CardHeader>
            <CardContent>
              {vendorScoreBarData.length === 0 ? (
                <div className="flex h-72 items-center justify-center rounded-lg bg-slate-50 px-6 text-center text-sm text-slate-500">
                  Submit or receive vendor responses to display vendor score comparisons.
                </div>
              ) : (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={vendorScoreBarData}
                      margin={{ top: 10, right: 16, left: 0, bottom: 20 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis
                        dataKey="vendor"
                        tick={{ fontSize: 11, fill: '#475569' }}
                        interval={0}
                        angle={-15}
                        textAnchor="end"
                        height={50}
                      />
                      <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: '#475569' }} unit="%" />
                      <Tooltip
                        formatter={(value: number) => [`${value}%`, 'Score']}
                        contentStyle={{
                          borderRadius: '0.5rem',
                          borderColor: '#E2E8F0',
                        }}
                      />
                      <Bar dataKey="percentage" name="Score (%)" fill="#0F294A" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>

          {/* 4. Question-wise Average Marks Chart */}
          <Card>
            <CardHeader>
              <CardTitle>Question-Wise Average Marks</CardTitle>
              <CardDescription>
                Average marks vs maximum marks per scored question ({activeQuestionFormTitle}).
              </CardDescription>
            </CardHeader>
            <CardContent>
              {questionAverageData.length === 0 ? (
                <div className="flex h-72 items-center justify-center rounded-lg bg-slate-50 px-6 text-center text-sm text-slate-500">
                  No scored question responses found for {activeQuestionFormTitle} yet.
                </div>
              ) : (
                <div className="h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={questionAverageData}
                      margin={{ top: 10, right: 16, left: 0, bottom: 10 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                      <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} />
                      <YAxis tick={{ fontSize: 12, fill: '#475569' }} />
                      <Tooltip
                        labelFormatter={(_label, payload) =>
                          payload?.[0]?.payload?.questionText || _label
                        }
                        contentStyle={{
                          borderRadius: '0.5rem',
                          borderColor: '#E2E8F0',
                        }}
                      />
                      <Legend />
                      <Bar
                        dataKey="averageMarks"
                        name="Avg Marks Obtained"
                        fill="#0284C7"
                        radius={[6, 6, 0, 0]}
                      />
                      <Bar
                        dataKey="maxMarks"
                        name="Maximum Marks"
                        fill="#CBD5E1"
                        radius={[6, 6, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}

