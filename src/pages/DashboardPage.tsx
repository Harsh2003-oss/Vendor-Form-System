import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Award,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Eye,
  FilePlus2,
  Files,
  RefreshCw,
  Search,
} from 'lucide-react'
import { Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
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
import { fetchDashboardOverview } from '@/lib/adminApi'
import { formatDate, getPerformanceBand } from '@/lib/utils'
import type { FormRecord, SubmissionRecord } from '@/types/database'

const PAGE_SIZE = 8

export function DashboardPage() {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [forms, setForms] = useState<FormRecord[]>([])
  const [submissions, setSubmissions] = useState<SubmissionRecord[]>([])
  const [stats, setStats] = useState({
    totalForms: 0,
    totalResponses: 0,
    pendingResponses: 0,
    totalExpectedInvites: 0,
    completedInvited: 0,
    averageScore: 0,
  })

  const [search, setSearch] = useState('')
  const [formFilter, setFormFilter] = useState<string>('all')
  const [page, setPage] = useState(1)

  async function loadData(isManualRefresh = false) {
    if (isManualRefresh) setRefreshing(true)
    else setLoading(true)

    try {
      const data = await fetchDashboardOverview()
      setForms(data.forms)
      setSubmissions(data.submissions)
      setStats(data.stats)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load dashboard data'
      toast.error(msg)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const filteredSubmissions = useMemo(() => {
    const q = search.trim().toLowerCase()
    return submissions.filter((s) => {
      if (formFilter !== 'all' && s.form_id !== formFilter) return false
      if (!q) return true
      return (
        s.vendor_company_name.toLowerCase().includes(q) ||
        s.vendor_contact_person.toLowerCase().includes(q) ||
        s.vendor_email.toLowerCase().includes(q) ||
        (s.form?.title ?? '').toLowerCase().includes(q)
      )
    })
  }, [submissions, search, formFilter])

  const totalPages = Math.max(1, Math.ceil(filteredSubmissions.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const paginated = filteredSubmissions.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  )

  // Pie Chart 1: Completed vs Pending (only where expected vendor list exists)
  const completionPieData = useMemo(() => {
    if (stats.totalExpectedInvites === 0) return []
    return [
      { name: 'Completed', value: stats.completedInvited, color: '#0F294A' },
      { name: 'Pending', value: stats.pendingResponses, color: '#38BDF8' },
    ].filter((d) => d.value > 0)
  }, [stats])

  // Pie Chart 2: Performance bands
  const performancePieData = useMemo(() => {
    if (submissions.length === 0) return []
    let excellent = 0
    let good = 0
    let average = 0
    let poor = 0
    for (const s of submissions) {
      const pct = Number(s.percentage)
      if (pct >= 80) excellent += 1
      else if (pct >= 60) good += 1
      else if (pct >= 40) average += 1
      else poor += 1
    }
    return [
      { name: 'Excellent (80%+)', value: excellent, color: '#10B981' },
      { name: 'Good (60-79%)', value: good, color: '#0284C7' },
      { name: 'Average (40-59%)', value: average, color: '#F59E0B' },
      { name: 'Poor (<40%)', value: poor, color: '#EF4444' },
    ].filter((d) => d.value > 0)
  }, [submissions])

  if (loading) {
    return <LoadingSpinner label="Loading admin dashboard..." />
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Admin Dashboard</h1>
          <p className="text-sm text-slate-500">
            Monitor assessment forms, vendor submissions, and evaluation scores in real time.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Button
            variant="outline"
            size="sm"
            onClick={() => loadData(true)}
            disabled={refreshing}
          >
            <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </Button>
          <Button size="sm" onClick={() => navigate('/forms/new')}>
            <FilePlus2 className="h-4 w-4" />
            <span>+ Create New Form</span>
          </Button>
        </div>
      </div>

      {/* Overview KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Total Forms Created
              </p>
              <p className="mt-2 text-3xl font-bold text-slate-900">{stats.totalForms}</p>
              <p className="mt-1 text-xs text-slate-500">
                {forms.filter((f) => f.status === 'published').length} published
              </p>
            </div>
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-sky-50 text-primary">
              <Files className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Total Responses Received
              </p>
              <p className="mt-2 text-3xl font-bold text-slate-900">{stats.totalResponses}</p>
              <p className="mt-1 text-xs text-slate-500">Verified vendor submissions</p>
            </div>
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-sky-50 text-sky-700">
              <ClipboardCheck className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Pending Responses
              </p>
              <p className="mt-2 text-3xl font-bold text-slate-900">{stats.pendingResponses}</p>
              <p className="mt-1 text-xs text-slate-500">
                {stats.totalExpectedInvites > 0
                  ? `From ${stats.totalExpectedInvites} expected vendors`
                  : 'Add expected emails on forms to track'}
              </p>
            </div>
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <Clock className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Average Vendor Score
              </p>
              <p className="mt-2 text-3xl font-bold text-slate-900">{stats.averageScore}%</p>
              <p className="mt-1 text-xs text-slate-500">Across all scored submissions</p>
            </div>
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <Award className="h-6 w-6" />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Quick Pie Charts Summary */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle>Submission Completion</CardTitle>
            <CardDescription>
              Completed vs pending submissions across forms with an expected vendor list.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {completionPieData.length === 0 ? (
              <div className="flex h-56 items-center justify-center rounded-lg bg-slate-50 px-4 text-center text-sm text-slate-500">
                Add expected vendor emails when creating or editing a form to track pending vs
                completed submissions.
              </div>
            ) : (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={completionPieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={80}
                      paddingAngle={3}
                    >
                      {completionPieData.map((entry) => (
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

        <Card>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between gap-2">
              <div>
                <CardTitle>Vendor Performance Distribution</CardTitle>
                <CardDescription>Score breakdown across submitted assessments.</CardDescription>
              </div>
              <Button variant="ghost" size="sm" asChild>
                <Link to="/analytics">Full Analytics</Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {performancePieData.length === 0 ? (
              <div className="flex h-56 items-center justify-center rounded-lg bg-slate-50 px-4 text-center text-sm text-slate-500">
                Performance distribution will appear once vendors submit responses.
              </div>
            ) : (
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={performancePieData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={80}
                      paddingAngle={3}
                    >
                      {performancePieData.map((entry) => (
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
      </div>

      {/* Recent Vendor Responses Table */}
      <Card>
        <CardHeader className="gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Recent Vendor Responses</CardTitle>
            <CardDescription>
              Automatically scored submissions stored in Supabase.
            </CardDescription>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative w-full sm:w-56">
              <Search className="absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Search vendor or form..."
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
              <SelectTrigger className="w-full sm:w-48">
                <SelectValue placeholder="Filter by form" />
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
          </div>
        </CardHeader>

        <CardContent>
          {filteredSubmissions.length === 0 ? (
            <EmptyState
              icon={ClipboardCheck}
              title={
                submissions.length === 0
                  ? 'No vendor responses yet'
                  : 'No matching vendor responses'
              }
              description={
                submissions.length === 0
                  ? 'Create and publish an assessment form, then share the generated link with your vendors.'
                  : 'Try adjusting your search query or selected form filter.'
              }
              action={
                submissions.length === 0 ? (
                  <Button onClick={() => navigate('/forms/new')}>
                    <FilePlus2 className="h-4 w-4" />
                    <span>+ Create New Form</span>
                  </Button>
                ) : undefined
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
                    <TableHead className="text-right">Action</TableHead>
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
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => navigate(`/responses/${sub.id}`)}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>View Response</span>
                          </Button>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>

              {totalPages > 1 && (
                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4 text-sm text-slate-600">
                  <span>
                    Showing {(currentPage - 1) * PAGE_SIZE + 1}–
                    {Math.min(currentPage * PAGE_SIZE, filteredSubmissions.length)} of{' '}
                    {filteredSubmissions.length}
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
    </div>
  )
}

