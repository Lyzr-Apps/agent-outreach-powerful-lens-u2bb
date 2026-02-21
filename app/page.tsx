'use client'

import React, { useState, useEffect, useCallback } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { listSchedules, pauseSchedule, resumeSchedule, getScheduleLogs, cronToHuman } from '@/lib/scheduler'
import { RiDashboardLine, RiMailAddLine, RiHistoryLine, RiSettings4Line, RiMenuLine, RiCloseLine, RiRefreshLine, RiSendPlaneLine, RiCheckboxCircleLine, RiMailLine, RiTimeLine, RiArrowRightLine, RiEditLine, RiSearchLine, RiFilterLine, RiCalendarLine, RiInformationLine, RiPlayCircleLine, RiPauseCircleLine, RiAddCircleLine, RiUserLine, RiBuildingLine, RiBriefcaseLine, RiFileTextLine, RiLoader4Line, RiCheckLine, RiCloseFill, RiMailCheckLine, RiReplyLine, RiPercentLine, RiAlarmWarningLine, RiArrowDownSLine, RiArrowUpSLine, RiGoogleFill, RiCalendar2Line, RiLinksFill, RiDeleteBinLine, RiEyeLine } from 'react-icons/ri'

// --- Constants ---
const AGENT_OUTREACH_COORDINATOR = '699965b31b86f70befdb2471'
const AGENT_EMAIL_DELIVERY = '699965f2730bbd74d53e8ba4'
const AGENT_ENGAGEMENT_TRACKER = '699965f3730bbd74d53e8ba6'
const SCHEDULE_ENGAGEMENT_TRACKER = '699965f9399dfadeac37e309'

const STORAGE_KEY = 'leadflow_outreach_history'
const METRICS_KEY = 'leadflow_metrics'
const SETTINGS_KEY = 'leadflow_settings'

// --- Types ---
interface OutreachRecord {
  id: string
  leadName: string
  email: string
  company: string
  role: string
  subject: string
  body: string
  status: 'Sent' | 'Replied' | 'No Response' | 'Follow-Up Due'
  sentDate: string
  lastActivity: string
  followUps: {
    subject: string
    body: string
    days: string
    dueDate: string
  }[]
  researchSummary?: string
  toneNotes?: string
}

interface DraftData {
  company_overview?: string
  recent_news?: string
  lead_background?: string
  industry_trends?: string
  pain_points?: string
  personalization_angles?: string
  research_summary?: string
  subject_line?: string
  email_body?: string
  follow_up_1_subject?: string
  follow_up_1_body?: string
  follow_up_1_days?: string
  follow_up_2_subject?: string
  follow_up_2_body?: string
  follow_up_2_days?: string
  follow_up_3_subject?: string
  follow_up_3_body?: string
  follow_up_3_days?: string
  tone_notes?: string
}

interface MetricsData {
  total_emails_sent: string
  total_replies: string
  response_rate: string
  pending_follow_ups: string
  no_response_count: string
  email_statuses: string
  recent_replies: string
  metrics_summary: string
  last_updated: string
}

interface SettingsData {
  followUpDays: [number, number, number]
}

// --- Theme ---
const THEME_VARS: React.CSSProperties & Record<string, string> = {
  '--background': '160 35% 96%',
  '--card': '160 30% 99%',
  '--primary': '160 85% 35%',
  '--primary-foreground': '0 0% 100%',
  '--secondary': '160 30% 93%',
  '--accent': '45 95% 50%',
  '--muted': '160 25% 90%',
  '--muted-foreground': '160 25% 40%',
  '--border': '160 28% 88%',
  '--destructive': '0 84% 60%',
  '--foreground': '160 35% 8%',
} as React.CSSProperties & Record<string, string>

// --- Helpers ---
const safeParseJSON = (val: unknown): unknown => {
  if (typeof val === 'string') {
    try { return JSON.parse(val) } catch { return val }
  }
  return val
}

const generateId = () => {
  return Date.now().toString(36) + Math.random().toString(36).substring(2, 9)
}

const formatDate = (dateStr: string) => {
  if (!dateStr) return ''
  try {
    const d = new Date(dateStr)
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
  } catch { return dateStr }
}

const formatDateTime = (dateStr: string) => {
  if (!dateStr) return ''
  try {
    const d = new Date(dateStr)
    return d.toLocaleString('en-US', { month: 'short', day: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  } catch { return dateStr }
}

const daysUntil = (dateStr: string): number => {
  if (!dateStr) return 999
  try {
    const now = new Date()
    const target = new Date(dateStr)
    return Math.ceil((target.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
  } catch { return 999 }
}

// --- Markdown Renderer ---
function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">{part}</strong>
    ) : (
      <span key={i}>{part}</span>
    )
  )
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-1.5">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### ')) return <h4 key={i} className="font-semibold text-sm mt-3 mb-1">{line.slice(4)}</h4>
        if (line.startsWith('## ')) return <h3 key={i} className="font-semibold text-base mt-3 mb-1">{line.slice(3)}</h3>
        if (line.startsWith('# ')) return <h2 key={i} className="font-bold text-lg mt-4 mb-2">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* ')) return <li key={i} className="ml-4 list-disc text-sm">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line)) return <li key={i} className="ml-4 list-decimal text-sm">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm">{formatInline(line)}</p>
      })}
    </div>
  )
}

// --- localStorage helpers ---
function loadFromStorage<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch { return fallback }
}

function saveToStorage(key: string, value: unknown) {
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch { /* ignore quota errors */ }
}

// --- Status Badge ---
function StatusBadge({ status }: { status: string }) {
  const styles: Record<string, string> = {
    'Sent': 'bg-emerald-100 text-emerald-700 border-emerald-200',
    'Replied': 'bg-blue-100 text-blue-700 border-blue-200',
    'No Response': 'bg-gray-100 text-gray-600 border-gray-200',
    'Follow-Up Due': 'bg-amber-100 text-amber-700 border-amber-200',
  }
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${styles[status] ?? 'bg-gray-100 text-gray-600 border-gray-200'}`}>
      {status}
    </span>
  )
}

// --- Glass Card ---
function GlassCard({ children, className = '', onClick }: { children: React.ReactNode; className?: string; onClick?: () => void }) {
  return (
    <div
      onClick={onClick}
      className={`rounded-[14px] border border-white/20 shadow-lg ${className}`}
      style={{
        background: 'rgba(255,255,255,0.75)',
        backdropFilter: 'blur(16px)',
        WebkitBackdropFilter: 'blur(16px)',
      }}
    >
      {children}
    </div>
  )
}

// --- Skeleton Loader ---
function SkeletonBlock({ lines = 4 }: { lines?: number }) {
  return (
    <div className="space-y-3 animate-pulse">
      {Array.from({ length: lines }).map((_, i) => (
        <div key={i} className="h-4 rounded-lg" style={{ background: 'hsl(160 25% 90%)', width: `${70 + Math.random() * 30}%` }} />
      ))}
    </div>
  )
}

// --- Inline Spinner ---
function Spinner({ size = 16 }: { size?: number }) {
  return <RiLoader4Line className="animate-spin" style={{ width: size, height: size }} />
}

// --- Sample data ---
const SAMPLE_OUTREACH: OutreachRecord[] = [
  {
    id: 'sample-1',
    leadName: 'Sarah Chen',
    email: 'sarah.chen@techcorp.io',
    company: 'TechCorp',
    role: 'VP of Engineering',
    subject: 'Streamlining Your CI/CD Pipeline',
    body: 'Hi Sarah, I noticed TechCorp recently expanded its engineering team. Our DevOps platform could help...',
    status: 'Replied',
    sentDate: new Date(Date.now() - 3 * 86400000).toISOString(),
    lastActivity: new Date(Date.now() - 1 * 86400000).toISOString(),
    followUps: [
      { subject: 'Quick follow-up', body: 'Just checking in...', days: '3', dueDate: new Date(Date.now() + 1 * 86400000).toISOString() },
      { subject: 'Case study you might like', body: 'Thought you might find this relevant...', days: '7', dueDate: new Date(Date.now() + 4 * 86400000).toISOString() },
      { subject: 'Last check-in', body: 'Would love to connect before EOQ...', days: '14', dueDate: new Date(Date.now() + 11 * 86400000).toISOString() },
    ],
    researchSummary: 'TechCorp is a Series C startup with 200+ engineers. Recently raised $50M.',
    toneNotes: 'Professional but friendly. Reference their recent funding round.',
  },
  {
    id: 'sample-2',
    leadName: 'James Rodriguez',
    email: 'j.rodriguez@finserv.com',
    company: 'FinServ Inc',
    role: 'CTO',
    subject: 'Reducing Infrastructure Costs by 40%',
    body: 'Hello James, Given FinServ\'s growth trajectory, I wanted to share how similar companies have reduced...',
    status: 'Sent',
    sentDate: new Date(Date.now() - 1 * 86400000).toISOString(),
    lastActivity: new Date(Date.now() - 1 * 86400000).toISOString(),
    followUps: [
      { subject: 'Cost optimization insights', body: 'Following up on my previous email...', days: '3', dueDate: new Date(Date.now() + 2 * 86400000).toISOString() },
      { subject: 'Quick connect?', body: '15 minutes this week?', days: '7', dueDate: new Date(Date.now() + 6 * 86400000).toISOString() },
      { subject: 'Final thoughts', body: 'One more thing I wanted to mention...', days: '14', dueDate: new Date(Date.now() + 13 * 86400000).toISOString() },
    ],
  },
  {
    id: 'sample-3',
    leadName: 'Emily Nakamura',
    email: 'emily@greendata.co',
    company: 'GreenData',
    role: 'Head of Data',
    subject: 'Sustainable Data Practices',
    body: 'Hi Emily, Your talk at DataConf about sustainable computing really resonated with us...',
    status: 'Follow-Up Due',
    sentDate: new Date(Date.now() - 7 * 86400000).toISOString(),
    lastActivity: new Date(Date.now() - 7 * 86400000).toISOString(),
    followUps: [
      { subject: 'Following up from DataConf', body: 'Hi Emily, hope you enjoyed the rest of the conference...', days: '3', dueDate: new Date(Date.now() - 4 * 86400000).toISOString() },
      { subject: 'Green computing report', body: 'Attached our latest sustainability report...', days: '7', dueDate: new Date(Date.now()).toISOString() },
      { subject: 'Last reach-out', body: 'Emily, just wanted to make one last attempt...', days: '14', dueDate: new Date(Date.now() + 7 * 86400000).toISOString() },
    ],
  },
  {
    id: 'sample-4',
    leadName: 'Marcus Williams',
    email: 'marcus@retailpro.com',
    company: 'RetailPro',
    role: 'Director of IT',
    subject: 'Modernizing Retail Infrastructure',
    body: 'Marcus, I saw RetailPro\'s announcement about the new 50-store expansion...',
    status: 'No Response',
    sentDate: new Date(Date.now() - 14 * 86400000).toISOString(),
    lastActivity: new Date(Date.now() - 14 * 86400000).toISOString(),
    followUps: [
      { subject: 'Quick follow-up on expansion', body: 'Just checking in...', days: '3', dueDate: new Date(Date.now() - 11 * 86400000).toISOString() },
      { subject: 'Success story: RetailMax', body: 'Check out how RetailMax scaled...', days: '7', dueDate: new Date(Date.now() - 7 * 86400000).toISOString() },
      { subject: 'One more idea', body: 'Marcus, one final thought...', days: '14', dueDate: new Date(Date.now()).toISOString() },
    ],
  },
]

const SAMPLE_METRICS: MetricsData = {
  total_emails_sent: '47',
  total_replies: '12',
  response_rate: '25.5%',
  pending_follow_ups: '8',
  no_response_count: '27',
  email_statuses: '[]',
  recent_replies: '[]',
  metrics_summary: 'Overall campaign performance is strong. Response rate of 25.5% is above industry average of 15-20%. Most replies come within 48 hours of the initial outreach. Follow-up emails on day 3 have the highest conversion rate.',
  last_updated: new Date().toISOString(),
}

// --- Agent Info ---
const AGENTS = [
  { id: AGENT_OUTREACH_COORDINATOR, name: 'Outreach Coordinator', purpose: 'Researches leads and drafts personalized emails' },
  { id: AGENT_EMAIL_DELIVERY, name: 'Email Delivery', purpose: 'Sends approved emails via Gmail and creates calendar events' },
  { id: AGENT_ENGAGEMENT_TRACKER, name: 'Engagement Tracker', purpose: 'Monitors email replies and compiles metrics' },
]

// --- ErrorBoundary ---
class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center" style={{ background: 'hsl(160 35% 96%)', color: 'hsl(160 35% 8%)' }}>
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-sm mb-4" style={{ color: 'hsl(160 25% 40%)' }}>{this.state.error}</p>
            <button onClick={() => this.setState({ hasError: false, error: '' })} className="px-4 py-2 rounded-[14px] text-sm text-white" style={{ background: 'hsl(160 85% 35%)' }}>
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// ===================== SCREENS =====================

// --- Dashboard Screen ---
function DashboardScreen({
  outreachHistory,
  metrics,
  onNavigate,
  onRefreshMetrics,
  refreshingMetrics,
  metricsError,
  activeAgentId,
  showSample,
}: {
  outreachHistory: OutreachRecord[]
  metrics: MetricsData | null
  onNavigate: (screen: string) => void
  onRefreshMetrics: () => void
  refreshingMetrics: boolean
  metricsError: string
  activeAgentId: string | null
  showSample: boolean
}) {
  const displayHistory = showSample && outreachHistory.length === 0 ? SAMPLE_OUTREACH : outreachHistory
  const displayMetrics = showSample && !metrics ? SAMPLE_METRICS : metrics

  const totalSent = displayMetrics?.total_emails_sent ?? '0'
  const totalReplies = displayMetrics?.total_replies ?? '0'
  const responseRate = displayMetrics?.response_rate ?? '0%'
  const pendingFollowUps = displayMetrics?.pending_follow_ups ?? '0'

  const upcomingFollowUps: { leadName: string; subject: string; dueDate: string; daysLeft: number }[] = []
  displayHistory.forEach((record) => {
    if (Array.isArray(record.followUps)) {
      record.followUps.forEach((fu) => {
        const dl = daysUntil(fu.dueDate)
        if (dl >= 0 && dl <= 14) {
          upcomingFollowUps.push({ leadName: record.leadName, subject: fu.subject, dueDate: fu.dueDate, daysLeft: dl })
        }
      })
    }
  })
  upcomingFollowUps.sort((a, b) => a.daysLeft - b.daysLeft)

  return (
    <div className="space-y-6">
      {/* Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <GlassCard className="p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: 'hsl(160 85% 35% / 0.12)' }}>
              <RiMailCheckLine className="w-5 h-5" style={{ color: 'hsl(160 85% 35%)' }} />
            </div>
            <span className="text-xs font-medium px-2 py-0.5 rounded-full" style={{ background: 'hsl(160 30% 93%)', color: 'hsl(160 25% 40%)' }}>Total</span>
          </div>
          <div className="text-2xl font-semibold" style={{ color: 'hsl(160 35% 8%)' }}>{totalSent}</div>
          <div className="text-xs mt-1" style={{ color: 'hsl(160 25% 40%)' }}>Emails Sent</div>
        </GlassCard>

        <GlassCard className="p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: 'hsl(210 85% 55% / 0.12)' }}>
              <RiReplyLine className="w-5 h-5" style={{ color: 'hsl(210 85% 55%)' }} />
            </div>
            <span className="text-xs font-medium px-2 py-0.5 rounded-full" style={{ background: 'hsl(210 80% 92%)', color: 'hsl(210 50% 40%)' }}>Replies</span>
          </div>
          <div className="text-2xl font-semibold" style={{ color: 'hsl(160 35% 8%)' }}>{totalReplies}</div>
          <div className="text-xs mt-1" style={{ color: 'hsl(160 25% 40%)' }}>Replies Received</div>
        </GlassCard>

        <GlassCard className="p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: 'hsl(45 95% 50% / 0.15)' }}>
              <RiPercentLine className="w-5 h-5" style={{ color: 'hsl(45 95% 42%)' }} />
            </div>
            <span className="text-xs font-medium px-2 py-0.5 rounded-full" style={{ background: 'hsl(45 80% 90%)', color: 'hsl(45 60% 35%)' }}>Rate</span>
          </div>
          <div className="text-2xl font-semibold" style={{ color: 'hsl(160 35% 8%)' }}>{responseRate}</div>
          <div className="text-xs mt-1" style={{ color: 'hsl(160 25% 40%)' }}>Response Rate</div>
        </GlassCard>

        <GlassCard className="p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: 'hsl(30 90% 50% / 0.12)' }}>
              <RiAlarmWarningLine className="w-5 h-5" style={{ color: 'hsl(30 90% 45%)' }} />
            </div>
            <span className="text-xs font-medium px-2 py-0.5 rounded-full" style={{ background: 'hsl(30 80% 92%)', color: 'hsl(30 60% 35%)' }}>Pending</span>
          </div>
          <div className="text-2xl font-semibold" style={{ color: 'hsl(160 35% 8%)' }}>{pendingFollowUps}</div>
          <div className="text-xs mt-1" style={{ color: 'hsl(160 25% 40%)' }}>Follow-Ups Due</div>
        </GlassCard>
      </div>

      {/* Refresh Metrics */}
      <div className="flex items-center gap-3">
        <button
          onClick={onRefreshMetrics}
          disabled={refreshingMetrics}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-[14px] text-sm font-medium text-white transition-all hover:opacity-90 disabled:opacity-50"
          style={{ background: 'hsl(160 85% 35%)' }}
        >
          {refreshingMetrics ? <Spinner size={14} /> : <RiRefreshLine className="w-4 h-4" />}
          {refreshingMetrics ? 'Refreshing...' : 'Refresh Metrics'}
        </button>
        {metricsError && <span className="text-sm" style={{ color: 'hsl(0 84% 60%)' }}>{metricsError}</span>}
        {displayMetrics?.last_updated && (
          <span className="text-xs" style={{ color: 'hsl(160 25% 40%)' }}>Last updated: {formatDateTime(displayMetrics.last_updated)}</span>
        )}
      </div>

      {/* Metrics Summary */}
      {displayMetrics?.metrics_summary && (
        <GlassCard className="p-5">
          <h3 className="text-sm font-semibold mb-2" style={{ color: 'hsl(160 35% 8%)' }}>Performance Summary</h3>
          {renderMarkdown(displayMetrics.metrics_summary)}
        </GlassCard>
      )}

      {/* Two column */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Outreach */}
        <GlassCard className="p-5">
          <h3 className="text-sm font-semibold mb-4" style={{ color: 'hsl(160 35% 8%)' }}>Recent Outreach</h3>
          {displayHistory.length === 0 ? (
            <div className="text-center py-8">
              <RiMailLine className="w-10 h-10 mx-auto mb-3" style={{ color: 'hsl(160 25% 80%)' }} />
              <p className="text-sm" style={{ color: 'hsl(160 25% 40%)' }}>No outreach yet -- click New Outreach to get started</p>
            </div>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {displayHistory.slice(0, 8).map((rec) => (
                <div key={rec.id} className="flex items-center justify-between p-3 rounded-xl transition-colors hover:bg-white/40" style={{ borderBottom: '1px solid hsl(160 28% 88% / 0.5)' }}>
                  <div className="flex-1 min-w-0 mr-3">
                    <div className="text-sm font-medium truncate" style={{ color: 'hsl(160 35% 8%)' }}>{rec.leadName}</div>
                    <div className="text-xs truncate" style={{ color: 'hsl(160 25% 40%)' }}>{rec.subject}</div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <StatusBadge status={rec.status} />
                    <span className="text-xs" style={{ color: 'hsl(160 25% 40%)' }}>{formatDate(rec.sentDate)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </GlassCard>

        {/* Upcoming Follow-Ups */}
        <GlassCard className="p-5">
          <h3 className="text-sm font-semibold mb-4" style={{ color: 'hsl(160 35% 8%)' }}>Upcoming Follow-Ups</h3>
          {upcomingFollowUps.length === 0 ? (
            <div className="text-center py-8">
              <RiCalendarLine className="w-10 h-10 mx-auto mb-3" style={{ color: 'hsl(160 25% 80%)' }} />
              <p className="text-sm" style={{ color: 'hsl(160 25% 40%)' }}>No upcoming follow-ups scheduled</p>
            </div>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {upcomingFollowUps.slice(0, 8).map((fu, i) => (
                <div key={i} className="flex items-center justify-between p-3 rounded-xl" style={{ borderBottom: '1px solid hsl(160 28% 88% / 0.5)' }}>
                  <div className="flex-1 min-w-0 mr-3">
                    <div className="text-sm font-medium truncate" style={{ color: 'hsl(160 35% 8%)' }}>{fu.leadName}</div>
                    <div className="text-xs truncate" style={{ color: 'hsl(160 25% 40%)' }}>{fu.subject}</div>
                  </div>
                  <span className={`text-xs font-medium px-2.5 py-1 rounded-full shrink-0 ${fu.daysLeft <= 1 ? 'bg-amber-100 text-amber-700' : fu.daysLeft <= 3 ? 'bg-orange-50 text-orange-600' : 'bg-gray-100 text-gray-600'}`}>
                    {fu.daysLeft === 0 ? 'Today' : fu.daysLeft === 1 ? 'Tomorrow' : `${fu.daysLeft} days`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </GlassCard>
      </div>

      {/* Floating CTA */}
      <button
        onClick={() => onNavigate('compose')}
        className="fixed bottom-8 right-8 z-40 flex items-center gap-2 px-5 py-3 rounded-full text-white font-medium shadow-xl transition-all hover:shadow-2xl hover:scale-105"
        style={{ background: 'hsl(160 85% 35%)' }}
      >
        <RiAddCircleLine className="w-5 h-5" />
        New Outreach
      </button>
    </div>
  )
}

// --- Compose Screen ---
function ComposeScreen({
  onNavigate,
  outreachHistory,
  setOutreachHistory,
  activeAgentId,
  setActiveAgentId,
  defaultFollowUpDays,
}: {
  onNavigate: (screen: string) => void
  outreachHistory: OutreachRecord[]
  setOutreachHistory: React.Dispatch<React.SetStateAction<OutreachRecord[]>>
  activeAgentId: string | null
  setActiveAgentId: (id: string | null) => void
  defaultFollowUpDays: [number, number, number]
}) {
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    company: '',
    role: '',
    notes: '',
  })
  const [generating, setGenerating] = useState(false)
  const [sending, setSending] = useState(false)
  const [draft, setDraft] = useState<DraftData | null>(null)
  const [editMode, setEditMode] = useState(false)
  const [editSubject, setEditSubject] = useState('')
  const [editBody, setEditBody] = useState('')
  const [error, setError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [showResearch, setShowResearch] = useState(false)

  const canGenerate = formData.name.trim() && formData.email.trim() && formData.company.trim()

  const handleGenerate = async () => {
    if (!canGenerate) return
    setGenerating(true)
    setError('')
    setDraft(null)
    setActiveAgentId(AGENT_OUTREACH_COORDINATOR)

    const message = `Research and draft a personalized outreach email for: Name: ${formData.name}, Email: ${formData.email}, Company: ${formData.company}, Role: ${formData.role || 'N/A'}, Context: ${formData.notes || 'No additional context provided'}`

    const result = await callAIAgent(message, AGENT_OUTREACH_COORDINATOR)
    setActiveAgentId(null)

    if (result?.success) {
      const data = result?.response?.result ?? {}
      const draftData: DraftData = {
        company_overview: data?.company_overview ?? '',
        recent_news: data?.recent_news ?? '',
        lead_background: data?.lead_background ?? '',
        industry_trends: data?.industry_trends ?? '',
        pain_points: data?.pain_points ?? '',
        personalization_angles: data?.personalization_angles ?? '',
        research_summary: data?.research_summary ?? '',
        subject_line: data?.subject_line ?? '',
        email_body: data?.email_body ?? '',
        follow_up_1_subject: data?.follow_up_1_subject ?? '',
        follow_up_1_body: data?.follow_up_1_body ?? '',
        follow_up_1_days: data?.follow_up_1_days ?? String(defaultFollowUpDays[0]),
        follow_up_2_subject: data?.follow_up_2_subject ?? '',
        follow_up_2_body: data?.follow_up_2_body ?? '',
        follow_up_2_days: data?.follow_up_2_days ?? String(defaultFollowUpDays[1]),
        follow_up_3_subject: data?.follow_up_3_subject ?? '',
        follow_up_3_body: data?.follow_up_3_body ?? '',
        follow_up_3_days: data?.follow_up_3_days ?? String(defaultFollowUpDays[2]),
        tone_notes: data?.tone_notes ?? '',
      }
      setDraft(draftData)
      setEditSubject(draftData.subject_line ?? '')
      setEditBody(draftData.email_body ?? '')
    } else {
      setError(result?.error ?? 'Failed to generate outreach draft. Please try again.')
    }
    setGenerating(false)
  }

  const handleSend = async () => {
    if (!draft) return
    setSending(true)
    setError('')
    setActiveAgentId(AGENT_EMAIL_DELIVERY)

    const subject = editMode ? editSubject : (draft.subject_line ?? '')
    const body = editMode ? editBody : (draft.email_body ?? '')

    const fu1Days = draft.follow_up_1_days ?? String(defaultFollowUpDays[0])
    const fu2Days = draft.follow_up_2_days ?? String(defaultFollowUpDays[1])
    const fu3Days = draft.follow_up_3_days ?? String(defaultFollowUpDays[2])

    const message = `Send this email via Gmail and create follow-up calendar events. Recipient: ${formData.email}, Subject: ${subject}, Body: ${body}. Follow-up schedule: Day ${fu1Days}: ${draft.follow_up_1_subject ?? 'Follow-up 1'}, Day ${fu2Days}: ${draft.follow_up_2_subject ?? 'Follow-up 2'}, Day ${fu3Days}: ${draft.follow_up_3_subject ?? 'Follow-up 3'}`

    const result = await callAIAgent(message, AGENT_EMAIL_DELIVERY)
    setActiveAgentId(null)

    if (result?.success) {
      const now = new Date().toISOString()
      const newRecord: OutreachRecord = {
        id: generateId(),
        leadName: formData.name,
        email: formData.email,
        company: formData.company,
        role: formData.role,
        subject: subject,
        body: body,
        status: 'Sent',
        sentDate: now,
        lastActivity: now,
        followUps: [
          {
            subject: draft.follow_up_1_subject ?? '',
            body: draft.follow_up_1_body ?? '',
            days: fu1Days,
            dueDate: new Date(Date.now() + parseInt(fu1Days) * 86400000).toISOString(),
          },
          {
            subject: draft.follow_up_2_subject ?? '',
            body: draft.follow_up_2_body ?? '',
            days: fu2Days,
            dueDate: new Date(Date.now() + parseInt(fu2Days) * 86400000).toISOString(),
          },
          {
            subject: draft.follow_up_3_subject ?? '',
            body: draft.follow_up_3_body ?? '',
            days: fu3Days,
            dueDate: new Date(Date.now() + parseInt(fu3Days) * 86400000).toISOString(),
          },
        ],
        researchSummary: draft.research_summary,
        toneNotes: draft.tone_notes,
      }

      const updated = [newRecord, ...outreachHistory]
      setOutreachHistory(updated)
      saveToStorage(STORAGE_KEY, updated)

      setSuccessMessage('Email sent successfully! Follow-up calendar events created.')
      setTimeout(() => {
        onNavigate('dashboard')
      }, 2000)
    } else {
      setError(result?.error ?? 'Failed to send email. Please try again.')
    }
    setSending(false)
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Left: Form */}
      <GlassCard className="p-6">
        <h3 className="text-base font-semibold mb-5" style={{ color: 'hsl(160 35% 8%)' }}>Lead Information</h3>
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: 'hsl(160 25% 40%)' }}>
              <RiUserLine className="inline w-3.5 h-3.5 mr-1" />Name *
            </label>
            <input
              type="text"
              placeholder="e.g. Sarah Chen"
              value={formData.name}
              onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
              className="w-full px-3 py-2.5 rounded-xl text-sm border outline-none transition-all focus:ring-2"
              style={{ borderColor: 'hsl(160 28% 88%)', background: 'white', color: 'hsl(160 35% 8%)', '--tw-ring-color': 'hsl(160 85% 35% / 0.3)' } as React.CSSProperties}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: 'hsl(160 25% 40%)' }}>
              <RiMailLine className="inline w-3.5 h-3.5 mr-1" />Email *
            </label>
            <input
              type="email"
              placeholder="e.g. sarah@techcorp.io"
              value={formData.email}
              onChange={(e) => setFormData(prev => ({ ...prev, email: e.target.value }))}
              className="w-full px-3 py-2.5 rounded-xl text-sm border outline-none transition-all focus:ring-2"
              style={{ borderColor: 'hsl(160 28% 88%)', background: 'white', color: 'hsl(160 35% 8%)' }}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: 'hsl(160 25% 40%)' }}>
              <RiBuildingLine className="inline w-3.5 h-3.5 mr-1" />Company *
            </label>
            <input
              type="text"
              placeholder="e.g. TechCorp"
              value={formData.company}
              onChange={(e) => setFormData(prev => ({ ...prev, company: e.target.value }))}
              className="w-full px-3 py-2.5 rounded-xl text-sm border outline-none transition-all focus:ring-2"
              style={{ borderColor: 'hsl(160 28% 88%)', background: 'white', color: 'hsl(160 35% 8%)' }}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: 'hsl(160 25% 40%)' }}>
              <RiBriefcaseLine className="inline w-3.5 h-3.5 mr-1" />Role
            </label>
            <input
              type="text"
              placeholder="e.g. VP of Engineering"
              value={formData.role}
              onChange={(e) => setFormData(prev => ({ ...prev, role: e.target.value }))}
              className="w-full px-3 py-2.5 rounded-xl text-sm border outline-none transition-all focus:ring-2"
              style={{ borderColor: 'hsl(160 28% 88%)', background: 'white', color: 'hsl(160 35% 8%)' }}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: 'hsl(160 25% 40%)' }}>
              <RiFileTextLine className="inline w-3.5 h-3.5 mr-1" />Context / Notes
            </label>
            <textarea
              placeholder="Any context to personalize the outreach (recent news, mutual connections, shared interests...)"
              value={formData.notes}
              onChange={(e) => setFormData(prev => ({ ...prev, notes: e.target.value }))}
              rows={4}
              className="w-full px-3 py-2.5 rounded-xl text-sm border outline-none transition-all focus:ring-2 resize-none"
              style={{ borderColor: 'hsl(160 28% 88%)', background: 'white', color: 'hsl(160 35% 8%)' }}
            />
            <div className="text-right text-xs mt-1" style={{ color: 'hsl(160 25% 40%)' }}>{formData.notes.length} / 500</div>
          </div>

          <button
            onClick={handleGenerate}
            disabled={!canGenerate || generating}
            className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-medium text-white transition-all hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed"
            style={{ background: 'hsl(160 85% 35%)' }}
          >
            {generating ? <><Spinner size={16} /> Generating Draft...</> : <><RiSendPlaneLine className="w-4 h-4" /> Generate Outreach Draft</>}
          </button>

          {error && (
            <div className="flex items-start gap-2 p-3 rounded-xl text-sm" style={{ background: 'hsl(0 84% 60% / 0.08)', color: 'hsl(0 84% 45%)' }}>
              <RiCloseFill className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
          {successMessage && (
            <div className="flex items-start gap-2 p-3 rounded-xl text-sm" style={{ background: 'hsl(160 85% 35% / 0.08)', color: 'hsl(160 85% 30%)' }}>
              <RiCheckboxCircleLine className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successMessage}</span>
            </div>
          )}
        </div>
      </GlassCard>

      {/* Right: Preview */}
      <div className="space-y-4">
        {generating && (
          <GlassCard className="p-6">
            <div className="text-sm font-medium mb-4" style={{ color: 'hsl(160 35% 8%)' }}>Researching lead and drafting email...</div>
            <SkeletonBlock lines={3} />
            <div className="mt-6">
              <div className="h-5 w-32 rounded-lg animate-pulse mb-3" style={{ background: 'hsl(160 25% 90%)' }} />
              <SkeletonBlock lines={8} />
            </div>
          </GlassCard>
        )}

        {!draft && !generating && (
          <GlassCard className="p-6 flex flex-col items-center justify-center min-h-[400px]">
            <RiMailAddLine className="w-16 h-16 mb-4" style={{ color: 'hsl(160 25% 82%)' }} />
            <h3 className="text-base font-semibold mb-2" style={{ color: 'hsl(160 35% 8%)' }}>Email Preview</h3>
            <p className="text-sm text-center max-w-xs" style={{ color: 'hsl(160 25% 40%)' }}>
              Fill in the lead details and click Generate Outreach Draft to see a personalized email preview here.
            </p>
          </GlassCard>
        )}

        {draft && !generating && (
          <>
            {/* Research Toggle */}
            <GlassCard className="p-4">
              <button
                onClick={() => setShowResearch(!showResearch)}
                className="flex items-center justify-between w-full text-sm font-medium"
                style={{ color: 'hsl(160 35% 8%)' }}
              >
                <span className="flex items-center gap-2">
                  <RiInformationLine className="w-4 h-4" style={{ color: 'hsl(160 85% 35%)' }} />
                  Lead Research Summary
                </span>
                {showResearch ? <RiArrowUpSLine className="w-4 h-4" /> : <RiArrowDownSLine className="w-4 h-4" />}
              </button>
              {showResearch && (
                <div className="mt-4 space-y-3">
                  {draft.company_overview && (
                    <div>
                      <div className="text-xs font-semibold mb-1" style={{ color: 'hsl(160 85% 35%)' }}>Company Overview</div>
                      <div className="text-sm" style={{ color: 'hsl(160 25% 40%)' }}>{renderMarkdown(draft.company_overview)}</div>
                    </div>
                  )}
                  {draft.recent_news && (
                    <div>
                      <div className="text-xs font-semibold mb-1" style={{ color: 'hsl(160 85% 35%)' }}>Recent News</div>
                      <div className="text-sm" style={{ color: 'hsl(160 25% 40%)' }}>{renderMarkdown(draft.recent_news)}</div>
                    </div>
                  )}
                  {draft.lead_background && (
                    <div>
                      <div className="text-xs font-semibold mb-1" style={{ color: 'hsl(160 85% 35%)' }}>Lead Background</div>
                      <div className="text-sm" style={{ color: 'hsl(160 25% 40%)' }}>{renderMarkdown(draft.lead_background)}</div>
                    </div>
                  )}
                  {draft.industry_trends && (
                    <div>
                      <div className="text-xs font-semibold mb-1" style={{ color: 'hsl(160 85% 35%)' }}>Industry Trends</div>
                      <div className="text-sm" style={{ color: 'hsl(160 25% 40%)' }}>{renderMarkdown(draft.industry_trends)}</div>
                    </div>
                  )}
                  {draft.pain_points && (
                    <div>
                      <div className="text-xs font-semibold mb-1" style={{ color: 'hsl(160 85% 35%)' }}>Pain Points</div>
                      <div className="text-sm" style={{ color: 'hsl(160 25% 40%)' }}>{renderMarkdown(draft.pain_points)}</div>
                    </div>
                  )}
                  {draft.personalization_angles && (
                    <div>
                      <div className="text-xs font-semibold mb-1" style={{ color: 'hsl(160 85% 35%)' }}>Personalization Angles</div>
                      <div className="text-sm" style={{ color: 'hsl(160 25% 40%)' }}>{renderMarkdown(draft.personalization_angles)}</div>
                    </div>
                  )}
                  {draft.research_summary && (
                    <div>
                      <div className="text-xs font-semibold mb-1" style={{ color: 'hsl(160 85% 35%)' }}>Summary</div>
                      <div className="text-sm" style={{ color: 'hsl(160 25% 40%)' }}>{renderMarkdown(draft.research_summary)}</div>
                    </div>
                  )}
                </div>
              )}
            </GlassCard>

            {/* Email Preview */}
            <GlassCard className="p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-semibold" style={{ color: 'hsl(160 35% 8%)' }}>Email Draft</h3>
                <button
                  onClick={() => {
                    setEditMode(!editMode)
                    if (!editMode) {
                      setEditSubject(draft.subject_line ?? '')
                      setEditBody(draft.email_body ?? '')
                    }
                  }}
                  className="flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-lg transition-colors"
                  style={{ color: 'hsl(160 85% 35%)', background: 'hsl(160 85% 35% / 0.08)' }}
                >
                  <RiEditLine className="w-3.5 h-3.5" />
                  {editMode ? 'Preview' : 'Edit Draft'}
                </button>
              </div>

              <div className="space-y-3">
                <div>
                  <div className="text-xs font-medium mb-1" style={{ color: 'hsl(160 25% 40%)' }}>To: {formData.email}</div>
                </div>
                <div>
                  <div className="text-xs font-medium mb-1" style={{ color: 'hsl(160 25% 40%)' }}>Subject:</div>
                  {editMode ? (
                    <input
                      type="text"
                      value={editSubject}
                      onChange={(e) => setEditSubject(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg text-sm border outline-none"
                      style={{ borderColor: 'hsl(160 28% 88%)', color: 'hsl(160 35% 8%)' }}
                    />
                  ) : (
                    <div className="text-sm font-medium" style={{ color: 'hsl(160 35% 8%)' }}>{draft.subject_line}</div>
                  )}
                </div>
                <div className="border-t" style={{ borderColor: 'hsl(160 28% 88%)' }} />
                <div>
                  {editMode ? (
                    <textarea
                      value={editBody}
                      onChange={(e) => setEditBody(e.target.value)}
                      rows={10}
                      className="w-full px-3 py-2 rounded-lg text-sm border outline-none resize-none"
                      style={{ borderColor: 'hsl(160 28% 88%)', color: 'hsl(160 35% 8%)' }}
                    />
                  ) : (
                    <div className="text-sm whitespace-pre-wrap" style={{ color: 'hsl(160 35% 8%)' }}>
                      {renderMarkdown(draft.email_body ?? '')}
                    </div>
                  )}
                </div>
              </div>

              {/* Tone notes */}
              {draft.tone_notes && (
                <div className="mt-4 p-3 rounded-lg text-xs" style={{ background: 'hsl(45 95% 50% / 0.08)', color: 'hsl(45 60% 35%)' }}>
                  <strong>Tone notes:</strong> {draft.tone_notes}
                </div>
              )}
            </GlassCard>

            {/* Follow-up Timeline */}
            <GlassCard className="p-6">
              <h3 className="text-sm font-semibold mb-4" style={{ color: 'hsl(160 35% 8%)' }}>Follow-Up Cadence</h3>
              <div className="space-y-4">
                {[
                  { label: 'Follow-Up 1', subject: draft.follow_up_1_subject, body: draft.follow_up_1_body, days: draft.follow_up_1_days },
                  { label: 'Follow-Up 2', subject: draft.follow_up_2_subject, body: draft.follow_up_2_body, days: draft.follow_up_2_days },
                  { label: 'Follow-Up 3', subject: draft.follow_up_3_subject, body: draft.follow_up_3_body, days: draft.follow_up_3_days },
                ].map((fu, i) => (
                  <div key={i} className="flex gap-3">
                    <div className="flex flex-col items-center">
                      <div className="w-8 h-8 rounded-full flex items-center justify-center text-xs font-semibold text-white" style={{ background: 'hsl(160 85% 35%)' }}>
                        {i + 1}
                      </div>
                      {i < 2 && <div className="w-0.5 h-full min-h-[24px] mt-1" style={{ background: 'hsl(160 28% 88%)' }} />}
                    </div>
                    <div className="flex-1 pb-3">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-xs font-semibold" style={{ color: 'hsl(160 85% 35%)' }}>Day {fu.days ?? (i === 0 ? '3' : i === 1 ? '7' : '14')}</span>
                        <span className="text-xs" style={{ color: 'hsl(160 25% 40%)' }}>{fu.label}</span>
                      </div>
                      <div className="text-sm font-medium" style={{ color: 'hsl(160 35% 8%)' }}>{fu.subject ?? 'No subject set'}</div>
                      {fu.body && <div className="text-xs mt-1 line-clamp-2" style={{ color: 'hsl(160 25% 40%)' }}>{fu.body}</div>}
                    </div>
                  </div>
                ))}
              </div>
            </GlassCard>

            {/* Action Buttons */}
            <div className="flex gap-3">
              <button
                onClick={handleSend}
                disabled={sending}
                className="flex-1 flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-medium text-white transition-all hover:opacity-90 disabled:opacity-50"
                style={{ background: 'hsl(160 85% 35%)' }}
              >
                {sending ? <><Spinner size={16} /> Sending...</> : <><RiCheckboxCircleLine className="w-4 h-4" /> Approve & Send</>}
              </button>
              <button
                onClick={() => { setDraft(null); setEditMode(false); setError(''); setSuccessMessage('') }}
                className="px-4 py-3 rounded-xl text-sm font-medium border transition-all hover:bg-white/50"
                style={{ borderColor: 'hsl(160 28% 88%)', color: 'hsl(160 25% 40%)' }}
              >
                Discard
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

// --- History Screen ---
function HistoryScreen({ outreachHistory, showSample }: { outreachHistory: OutreachRecord[]; showSample: boolean }) {
  const displayHistory = showSample && outreachHistory.length === 0 ? SAMPLE_OUTREACH : outreachHistory
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [expandedId, setExpandedId] = useState<string | null>(null)

  const filtered = displayHistory.filter((rec) => {
    const matchesSearch = !searchTerm ||
      rec.leadName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      rec.company.toLowerCase().includes(searchTerm.toLowerCase()) ||
      rec.subject.toLowerCase().includes(searchTerm.toLowerCase())
    const matchesStatus = statusFilter === 'all' || rec.status === statusFilter
    return matchesSearch && matchesStatus
  })

  return (
    <div className="space-y-4">
      {/* Filters */}
      <GlassCard className="p-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1 relative">
            <RiSearchLine className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: 'hsl(160 25% 40%)' }} />
            <input
              type="text"
              placeholder="Search by name, company, or subject..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-3 py-2.5 rounded-xl text-sm border outline-none"
              style={{ borderColor: 'hsl(160 28% 88%)', background: 'white', color: 'hsl(160 35% 8%)' }}
            />
          </div>
          <div className="relative">
            <RiFilterLine className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: 'hsl(160 25% 40%)' }} />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="pl-9 pr-8 py-2.5 rounded-xl text-sm border outline-none appearance-none"
              style={{ borderColor: 'hsl(160 28% 88%)', background: 'white', color: 'hsl(160 35% 8%)' }}
            >
              <option value="all">All Statuses</option>
              <option value="Sent">Sent</option>
              <option value="Replied">Replied</option>
              <option value="No Response">No Response</option>
              <option value="Follow-Up Due">Follow-Up Due</option>
            </select>
          </div>
        </div>
      </GlassCard>

      {/* Table */}
      {filtered.length === 0 ? (
        <GlassCard className="p-10 flex flex-col items-center justify-center">
          <RiHistoryLine className="w-12 h-12 mb-3" style={{ color: 'hsl(160 25% 82%)' }} />
          <p className="text-sm" style={{ color: 'hsl(160 25% 40%)' }}>
            {displayHistory.length === 0 ? 'No outreach history yet -- compose your first email to get started.' : 'No matching records found.'}
          </p>
        </GlassCard>
      ) : (
        <GlassCard className="overflow-hidden">
          {/* Header */}
          <div className="grid grid-cols-12 gap-2 px-5 py-3 text-xs font-semibold" style={{ background: 'hsl(160 30% 93%)', color: 'hsl(160 25% 40%)' }}>
            <div className="col-span-2">Lead</div>
            <div className="col-span-2">Company</div>
            <div className="col-span-3">Subject</div>
            <div className="col-span-2">Status</div>
            <div className="col-span-2">Sent</div>
            <div className="col-span-1"></div>
          </div>
          {/* Rows */}
          <div className="max-h-[500px] overflow-y-auto">
            {filtered.map((rec) => (
              <React.Fragment key={rec.id}>
                <div
                  className="grid grid-cols-12 gap-2 px-5 py-3.5 items-center text-sm transition-colors hover:bg-white/40 cursor-pointer"
                  style={{ borderBottom: '1px solid hsl(160 28% 88% / 0.5)' }}
                  onClick={() => setExpandedId(expandedId === rec.id ? null : rec.id)}
                >
                  <div className="col-span-2 font-medium truncate" style={{ color: 'hsl(160 35% 8%)' }}>{rec.leadName}</div>
                  <div className="col-span-2 truncate" style={{ color: 'hsl(160 25% 40%)' }}>{rec.company}</div>
                  <div className="col-span-3 truncate" style={{ color: 'hsl(160 35% 8%)' }}>{rec.subject}</div>
                  <div className="col-span-2"><StatusBadge status={rec.status} /></div>
                  <div className="col-span-2 text-xs" style={{ color: 'hsl(160 25% 40%)' }}>{formatDate(rec.sentDate)}</div>
                  <div className="col-span-1 text-right">
                    {expandedId === rec.id ? <RiArrowUpSLine className="w-4 h-4 inline" /> : <RiArrowDownSLine className="w-4 h-4 inline" />}
                  </div>
                </div>
                {/* Expanded Detail */}
                {expandedId === rec.id && (
                  <div className="px-5 py-4" style={{ background: 'hsl(160 30% 97%)', borderBottom: '1px solid hsl(160 28% 88%)' }}>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div>
                        <div className="text-xs font-semibold mb-2" style={{ color: 'hsl(160 85% 35%)' }}>Email Content</div>
                        <div className="text-xs mb-1" style={{ color: 'hsl(160 25% 40%)' }}>To: {rec.email} ({rec.role})</div>
                        <div className="text-sm font-medium mb-2" style={{ color: 'hsl(160 35% 8%)' }}>{rec.subject}</div>
                        <div className="text-sm whitespace-pre-wrap max-h-40 overflow-y-auto" style={{ color: 'hsl(160 35% 8%)' }}>
                          {renderMarkdown(rec.body ?? '')}
                        </div>
                        {rec.researchSummary && (
                          <div className="mt-3">
                            <div className="text-xs font-semibold mb-1" style={{ color: 'hsl(160 85% 35%)' }}>Research</div>
                            <div className="text-xs" style={{ color: 'hsl(160 25% 40%)' }}>{rec.researchSummary}</div>
                          </div>
                        )}
                      </div>
                      <div>
                        <div className="text-xs font-semibold mb-2" style={{ color: 'hsl(160 85% 35%)' }}>Follow-Up Timeline</div>
                        {Array.isArray(rec.followUps) && rec.followUps.map((fu, fi) => (
                          <div key={fi} className="flex items-start gap-2 mb-3">
                            <div className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-semibold text-white shrink-0 mt-0.5" style={{ background: 'hsl(160 85% 35%)' }}>{fi + 1}</div>
                            <div>
                              <div className="text-xs font-medium" style={{ color: 'hsl(160 35% 8%)' }}>Day {fu.days}: {fu.subject}</div>
                              <div className="text-xs" style={{ color: 'hsl(160 25% 40%)' }}>Due: {formatDate(fu.dueDate)}</div>
                            </div>
                          </div>
                        ))}
                        <div className="mt-2 text-xs" style={{ color: 'hsl(160 25% 40%)' }}>
                          Last activity: {formatDate(rec.lastActivity)}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </React.Fragment>
            ))}
          </div>
        </GlassCard>
      )}
    </div>
  )
}

// --- Settings Screen ---
function SettingsScreen({
  settings,
  setSettings,
}: {
  settings: SettingsData
  setSettings: React.Dispatch<React.SetStateAction<SettingsData>>
}) {
  const [scheduleData, setScheduleData] = useState<{
    is_active: boolean
    cron_expression: string
    next_run_time: string | null
    last_run_at: string | null
    timezone: string
  } | null>(null)
  const [schedLogs, setSchedLogs] = useState<{ executed_at: string; success: boolean; error_message: string | null }[]>([])
  const [schedLoading, setSchedLoading] = useState(false)
  const [schedError, setSchedError] = useState('')
  const [schedSuccess, setSchedSuccess] = useState('')
  const [toggling, setToggling] = useState(false)

  const loadScheduleInfo = useCallback(async () => {
    setSchedLoading(true)
    setSchedError('')
    try {
      const result = await listSchedules()
      if (result.success && Array.isArray(result.schedules)) {
        const match = result.schedules.find((s) => s.id === SCHEDULE_ENGAGEMENT_TRACKER)
        if (match) {
          setScheduleData({
            is_active: match.is_active,
            cron_expression: match.cron_expression,
            next_run_time: match.next_run_time,
            last_run_at: match.last_run_at,
            timezone: match.timezone,
          })
        }
      }
      const logsResult = await getScheduleLogs(SCHEDULE_ENGAGEMENT_TRACKER, { limit: 5 })
      if (logsResult.success && Array.isArray(logsResult.executions)) {
        setSchedLogs(logsResult.executions.map((ex) => ({
          executed_at: ex.executed_at,
          success: ex.success,
          error_message: ex.error_message,
        })))
      }
    } catch {
      setSchedError('Failed to load schedule info')
    }
    setSchedLoading(false)
  }, [])

  useEffect(() => {
    loadScheduleInfo()
  }, [loadScheduleInfo])

  const handleToggleSchedule = async () => {
    if (!scheduleData) return
    setToggling(true)
    setSchedError('')
    setSchedSuccess('')
    if (scheduleData.is_active) {
      const res = await pauseSchedule(SCHEDULE_ENGAGEMENT_TRACKER)
      if (res.success) {
        setSchedSuccess('Schedule paused successfully')
      } else {
        setSchedError(res.error ?? 'Failed to pause schedule')
      }
    } else {
      const res = await resumeSchedule(SCHEDULE_ENGAGEMENT_TRACKER)
      if (res.success) {
        setSchedSuccess('Schedule resumed successfully')
      } else {
        setSchedError(res.error ?? 'Failed to resume schedule')
      }
    }
    await loadScheduleInfo()
    setToggling(false)
  }

  const handleSaveCadence = () => {
    saveToStorage(SETTINGS_KEY, settings)
    setSchedSuccess('Follow-up cadence saved')
    setTimeout(() => setSchedSuccess(''), 3000)
  }

  return (
    <div className="space-y-6 max-w-2xl">
      {/* Integrations */}
      <GlassCard className="p-6">
        <h3 className="text-base font-semibold mb-4" style={{ color: 'hsl(160 35% 8%)' }}>Integrations</h3>
        <div className="space-y-3">
          <div className="flex items-center justify-between p-3 rounded-xl" style={{ background: 'hsl(160 30% 97%)' }}>
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg flex items-center justify-center" style={{ background: 'hsl(0 70% 55% / 0.1)' }}>
                <RiGoogleFill className="w-5 h-5" style={{ color: 'hsl(0 70% 50%)' }} />
              </div>
              <div>
                <div className="text-sm font-medium" style={{ color: 'hsl(160 35% 8%)' }}>Gmail</div>
                <div className="text-xs" style={{ color: 'hsl(160 25% 40%)' }}>Send emails and track engagement</div>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-100 text-emerald-700">
              <RiCheckLine className="w-3 h-3" /> Connected
            </span>
          </div>
          <div className="flex items-center justify-between p-3 rounded-xl" style={{ background: 'hsl(160 30% 97%)' }}>
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg flex items-center justify-center" style={{ background: 'hsl(210 85% 55% / 0.1)' }}>
                <RiCalendar2Line className="w-5 h-5" style={{ color: 'hsl(210 85% 50%)' }} />
              </div>
              <div>
                <div className="text-sm font-medium" style={{ color: 'hsl(160 35% 8%)' }}>Google Calendar</div>
                <div className="text-xs" style={{ color: 'hsl(160 25% 40%)' }}>Follow-up reminders and scheduling</div>
              </div>
            </div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-100 text-emerald-700">
              <RiCheckLine className="w-3 h-3" /> Connected
            </span>
          </div>
        </div>
      </GlassCard>

      {/* Follow-Up Cadence */}
      <GlassCard className="p-6">
        <h3 className="text-base font-semibold mb-4" style={{ color: 'hsl(160 35% 8%)' }}>Default Follow-Up Cadence</h3>
        <p className="text-xs mb-4" style={{ color: 'hsl(160 25% 40%)' }}>Set the default number of days between follow-up emails. These can be overridden per outreach.</p>
        <div className="grid grid-cols-3 gap-4 mb-4">
          {[0, 1, 2].map((idx) => (
            <div key={idx}>
              <label className="block text-xs font-medium mb-1.5" style={{ color: 'hsl(160 25% 40%)' }}>Follow-Up {idx + 1} (days)</label>
              <input
                type="number"
                min={1}
                max={60}
                value={settings.followUpDays[idx]}
                onChange={(e) => {
                  const val = parseInt(e.target.value) || 1
                  setSettings(prev => {
                    const newDays = [...prev.followUpDays] as [number, number, number]
                    newDays[idx] = val
                    return { ...prev, followUpDays: newDays }
                  })
                }}
                className="w-full px-3 py-2.5 rounded-xl text-sm border outline-none"
                style={{ borderColor: 'hsl(160 28% 88%)', background: 'white', color: 'hsl(160 35% 8%)' }}
              />
            </div>
          ))}
        </div>
        <button
          onClick={handleSaveCadence}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium text-white transition-all hover:opacity-90"
          style={{ background: 'hsl(160 85% 35%)' }}
        >
          <RiCheckLine className="w-4 h-4" /> Save Cadence
        </button>
      </GlassCard>

      {/* Schedule Management */}
      <GlassCard className="p-6">
        <h3 className="text-base font-semibold mb-4" style={{ color: 'hsl(160 35% 8%)' }}>Engagement Tracker Schedule</h3>
        {schedLoading && !scheduleData ? (
          <SkeletonBlock lines={3} />
        ) : (
          <>
            {scheduleData ? (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center gap-3 p-4 rounded-xl" style={{ background: 'hsl(160 30% 97%)' }}>
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className={`w-2.5 h-2.5 rounded-full ${scheduleData.is_active ? 'bg-emerald-500' : 'bg-gray-400'}`} />
                      <span className="text-sm font-medium" style={{ color: 'hsl(160 35% 8%)' }}>
                        {scheduleData.is_active ? 'Active' : 'Paused'}
                      </span>
                    </div>
                    <div className="text-xs" style={{ color: 'hsl(160 25% 40%)' }}>
                      {scheduleData.cron_expression ? cronToHuman(scheduleData.cron_expression) : 'No schedule set'}
                    </div>
                    {scheduleData.next_run_time && (
                      <div className="text-xs mt-1" style={{ color: 'hsl(160 25% 40%)' }}>
                        Next run: {formatDateTime(scheduleData.next_run_time)}
                      </div>
                    )}
                    {scheduleData.last_run_at && (
                      <div className="text-xs mt-0.5" style={{ color: 'hsl(160 25% 40%)' }}>
                        Last run: {formatDateTime(scheduleData.last_run_at)}
                      </div>
                    )}
                  </div>
                  <button
                    onClick={handleToggleSchedule}
                    disabled={toggling}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all hover:opacity-90 disabled:opacity-50"
                    style={{
                      background: scheduleData.is_active ? 'hsl(0 84% 60% / 0.1)' : 'hsl(160 85% 35% / 0.1)',
                      color: scheduleData.is_active ? 'hsl(0 84% 50%)' : 'hsl(160 85% 35%)',
                    }}
                  >
                    {toggling ? <Spinner size={14} /> : scheduleData.is_active ? <RiPauseCircleLine className="w-4 h-4" /> : <RiPlayCircleLine className="w-4 h-4" />}
                    {scheduleData.is_active ? 'Pause Schedule' : 'Resume Schedule'}
                  </button>
                </div>

                {/* Run History */}
                {schedLogs.length > 0 && (
                  <div>
                    <div className="text-xs font-semibold mb-2" style={{ color: 'hsl(160 25% 40%)' }}>Recent Runs</div>
                    <div className="space-y-1">
                      {schedLogs.map((log, i) => (
                        <div key={i} className="flex items-center justify-between p-2 rounded-lg text-xs" style={{ background: 'hsl(160 30% 97%)' }}>
                          <span style={{ color: 'hsl(160 25% 40%)' }}>{formatDateTime(log.executed_at)}</span>
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-medium ${log.success ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'}`}>
                            {log.success ? <><RiCheckLine className="w-3 h-3" /> Success</> : <><RiCloseFill className="w-3 h-3" /> Failed</>}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="text-sm" style={{ color: 'hsl(160 25% 40%)' }}>
                Schedule not found. The Engagement Tracker schedule may not be configured yet.
              </div>
            )}

            {schedError && (
              <div className="mt-3 flex items-start gap-2 p-3 rounded-xl text-sm" style={{ background: 'hsl(0 84% 60% / 0.08)', color: 'hsl(0 84% 45%)' }}>
                <RiCloseFill className="w-4 h-4 shrink-0 mt-0.5" />{schedError}
              </div>
            )}
            {schedSuccess && (
              <div className="mt-3 flex items-start gap-2 p-3 rounded-xl text-sm" style={{ background: 'hsl(160 85% 35% / 0.08)', color: 'hsl(160 85% 30%)' }}>
                <RiCheckboxCircleLine className="w-4 h-4 shrink-0 mt-0.5" />{schedSuccess}
              </div>
            )}
          </>
        )}
      </GlassCard>
    </div>
  )
}

// ===================== MAIN PAGE =====================

export default function Page() {
  const [currentScreen, setCurrentScreen] = useState('dashboard')
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [showSample, setShowSample] = useState(false)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)

  // Data
  const [outreachHistory, setOutreachHistory] = useState<OutreachRecord[]>([])
  const [metrics, setMetrics] = useState<MetricsData | null>(null)
  const [settings, setSettings] = useState<SettingsData>({ followUpDays: [3, 7, 14] })
  const [refreshingMetrics, setRefreshingMetrics] = useState(false)
  const [metricsError, setMetricsError] = useState('')

  // Load from localStorage
  useEffect(() => {
    setOutreachHistory(loadFromStorage<OutreachRecord[]>(STORAGE_KEY, []))
    setMetrics(loadFromStorage<MetricsData | null>(METRICS_KEY, null))
    setSettings(loadFromStorage<SettingsData>(SETTINGS_KEY, { followUpDays: [3, 7, 14] }))
  }, [])

  // Save on change
  useEffect(() => {
    if (outreachHistory.length > 0) saveToStorage(STORAGE_KEY, outreachHistory)
  }, [outreachHistory])

  const handleRefreshMetrics = useCallback(async () => {
    setRefreshingMetrics(true)
    setMetricsError('')
    setActiveAgentId(AGENT_ENGAGEMENT_TRACKER)

    const message = 'Fetch all sent outreach emails from Gmail, check threads for replies, and compile engagement metrics including total sent, replies received, response rate, and per-email status updates.'
    const result = await callAIAgent(message, AGENT_ENGAGEMENT_TRACKER)
    setActiveAgentId(null)

    if (result?.success) {
      const data = result?.response?.result ?? {}
      const metricsData: MetricsData = {
        total_emails_sent: data?.total_emails_sent ?? '0',
        total_replies: data?.total_replies ?? '0',
        response_rate: data?.response_rate ?? '0%',
        pending_follow_ups: data?.pending_follow_ups ?? '0',
        no_response_count: data?.no_response_count ?? '0',
        email_statuses: typeof data?.email_statuses === 'string' ? data.email_statuses : JSON.stringify(data?.email_statuses ?? ''),
        recent_replies: typeof data?.recent_replies === 'string' ? data.recent_replies : JSON.stringify(data?.recent_replies ?? ''),
        metrics_summary: data?.metrics_summary ?? '',
        last_updated: data?.last_updated ?? new Date().toISOString(),
      }
      setMetrics(metricsData)
      saveToStorage(METRICS_KEY, metricsData)
    } else {
      setMetricsError(result?.error ?? 'Failed to refresh metrics')
    }
    setRefreshingMetrics(false)
  }, [])

  const navItems = [
    { id: 'dashboard', label: 'Dashboard', icon: RiDashboardLine },
    { id: 'compose', label: 'Compose', icon: RiMailAddLine },
    { id: 'history', label: 'History', icon: RiHistoryLine },
    { id: 'settings', label: 'Settings', icon: RiSettings4Line },
  ]

  const screenTitles: Record<string, string> = {
    dashboard: 'Dashboard',
    compose: 'Compose Outreach',
    history: 'Outreach History',
    settings: 'Settings',
  }

  return (
    <ErrorBoundary>
      <div
        style={{
          ...THEME_VARS,
          background: 'linear-gradient(135deg, hsl(160 40% 94%) 0%, hsl(180 35% 93%) 30%, hsl(160 35% 95%) 60%, hsl(140 40% 94%) 100%)',
          minHeight: '100vh',
        }}
        className="font-sans flex"
      >
        {/* Sidebar */}
        <aside
          className={`fixed inset-y-0 left-0 z-50 flex flex-col transition-all duration-300 ${sidebarOpen ? 'w-60' : 'w-16'}`}
          style={{
            background: 'rgba(255,255,255,0.85)',
            backdropFilter: 'blur(20px)',
            WebkitBackdropFilter: 'blur(20px)',
            borderRight: '1px solid hsl(160 28% 88%)',
          }}
        >
          {/* Logo */}
          <div className="flex items-center justify-between px-4 h-16 shrink-0" style={{ borderBottom: '1px solid hsl(160 28% 88%)' }}>
            {sidebarOpen && (
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg flex items-center justify-center text-white font-semibold text-sm" style={{ background: 'hsl(160 85% 35%)' }}>
                  LF
                </div>
                <span className="text-sm font-semibold" style={{ color: 'hsl(160 35% 8%)' }}>LeadFlow AI</span>
              </div>
            )}
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="p-1.5 rounded-lg transition-colors hover:bg-black/5"
              style={{ color: 'hsl(160 25% 40%)' }}
            >
              {sidebarOpen ? <RiCloseLine className="w-5 h-5" /> : <RiMenuLine className="w-5 h-5" />}
            </button>
          </div>

          {/* Nav Items */}
          <nav className="flex-1 py-4 px-2 space-y-1">
            {navItems.map((item) => {
              const isActive = currentScreen === item.id
              const Icon = item.icon
              return (
                <button
                  key={item.id}
                  onClick={() => setCurrentScreen(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${isActive ? 'text-white shadow-md' : 'hover:bg-black/5'}`}
                  style={isActive ? { background: 'hsl(160 85% 35%)' } : { color: 'hsl(160 25% 40%)' }}
                  title={!sidebarOpen ? item.label : undefined}
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  {sidebarOpen && <span>{item.label}</span>}
                </button>
              )
            })}
          </nav>

          {/* Agent Status */}
          {sidebarOpen && (
            <div className="p-3 mx-2 mb-3 rounded-xl text-xs" style={{ background: 'hsl(160 30% 93%)' }}>
              <div className="font-semibold mb-2" style={{ color: 'hsl(160 35% 8%)' }}>AI Agents</div>
              {AGENTS.map((agent) => (
                <div key={agent.id} className="flex items-center gap-2 py-1.5">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${activeAgentId === agent.id ? 'bg-amber-400 animate-pulse' : 'bg-emerald-400'}`} />
                  <div className="min-w-0">
                    <div className="font-medium truncate" style={{ color: 'hsl(160 35% 8%)' }}>{agent.name}</div>
                    <div className="truncate" style={{ color: 'hsl(160 25% 55%)', fontSize: '10px' }}>{agent.purpose}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </aside>

        {/* Main Content */}
        <main className={`flex-1 transition-all duration-300 ${sidebarOpen ? 'ml-60' : 'ml-16'}`}>
          {/* Top bar */}
          <header
            className="sticky top-0 z-40 flex items-center justify-between h-16 px-6"
            style={{
              background: 'rgba(255,255,255,0.7)',
              backdropFilter: 'blur(16px)',
              WebkitBackdropFilter: 'blur(16px)',
              borderBottom: '1px solid hsl(160 28% 88%)',
            }}
          >
            <h1 className="text-lg font-semibold" style={{ color: 'hsl(160 35% 8%)' }}>
              {screenTitles[currentScreen] ?? 'LeadFlow AI'}
            </h1>
            <div className="flex items-center gap-4">
              {/* Sample Data Toggle */}
              <label className="flex items-center gap-2 cursor-pointer select-none">
                <span className="text-xs font-medium" style={{ color: 'hsl(160 25% 40%)' }}>Sample Data</span>
                <div className="relative">
                  <input
                    type="checkbox"
                    checked={showSample}
                    onChange={() => setShowSample(!showSample)}
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 rounded-full transition-colors peer-checked:bg-emerald-500" style={{ background: showSample ? 'hsl(160 85% 35%)' : 'hsl(160 25% 80%)' }}>
                    <div className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${showSample ? 'translate-x-4' : 'translate-x-0'}`} />
                  </div>
                </div>
              </label>
            </div>
          </header>

          {/* Screen Content */}
          <div className="p-6">
            {currentScreen === 'dashboard' && (
              <DashboardScreen
                outreachHistory={outreachHistory}
                metrics={metrics}
                onNavigate={setCurrentScreen}
                onRefreshMetrics={handleRefreshMetrics}
                refreshingMetrics={refreshingMetrics}
                metricsError={metricsError}
                activeAgentId={activeAgentId}
                showSample={showSample}
              />
            )}
            {currentScreen === 'compose' && (
              <ComposeScreen
                onNavigate={setCurrentScreen}
                outreachHistory={outreachHistory}
                setOutreachHistory={setOutreachHistory}
                activeAgentId={activeAgentId}
                setActiveAgentId={setActiveAgentId}
                defaultFollowUpDays={settings.followUpDays}
              />
            )}
            {currentScreen === 'history' && (
              <HistoryScreen outreachHistory={outreachHistory} showSample={showSample} />
            )}
            {currentScreen === 'settings' && (
              <SettingsScreen settings={settings} setSettings={setSettings} />
            )}
          </div>
        </main>
      </div>
    </ErrorBoundary>
  )
}
