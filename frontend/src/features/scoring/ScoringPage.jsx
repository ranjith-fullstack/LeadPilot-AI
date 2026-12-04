import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Gauge, RefreshCw, Settings, Target } from 'lucide-react'
import { Button } from '../../components/common/Button'
import { DataTable } from '../../components/common/DataTable'
import { EmptyState } from '../../components/common/EmptyState'
import { Input } from '../../components/common/Input'
import { LoadingSkeleton } from '../../components/common/LoadingSkeleton'
import { PageHeader } from '../../components/common/PageHeader'
import { Select } from '../../components/common/Select'
import { Badge } from '../../components/common/Badge'
import { useOrganization } from '../../context/OrganizationContext'
import { AiRecommendationPanel } from './components/AiRecommendationPanel'
import { BulkScoringDialog } from './components/BulkScoringDialog'
import { ScoreBreakdown } from './components/ScoreBreakdown'
import { ScoringConfigurationDialog } from './components/ScoringConfigurationDialog'
import { ScoringSummary } from './components/ScoringSummary'
import { scoringService } from './services/scoringService'
import { categoryMeta, leadDisplayName, SCORE_CATEGORY_ORDER } from './utils/scoring'

const CATEGORY_OPTIONS = [
  { value: '', label: 'All categories' },
  ...SCORE_CATEGORY_ORDER.map((key) => ({ value: key, label: categoryMeta(key).label })),
]

export function ScoringPage() {
  const { activeOrgId } = useOrganization()
  const [statistics, setStatistics] = useState(null)
  const [statsLoading, setStatsLoading] = useState(true)
  const [statsError, setStatsError] = useState('')
  const [ranking, setRanking] = useState([])
  const [pagination, setPagination] = useState({ page: 1, limit: 25, total: 0, totalPages: 0 })
  const [rankingLoading, setRankingLoading] = useState(true)
  const [rankingError, setRankingError] = useState('')
  const [category, setCategory] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [selectedIds, setSelectedIds] = useState([])
  const [bulkOpen, setBulkOpen] = useState(false)
  const [bulkLoading, setBulkLoading] = useState(false)
  const [bulkError, setBulkError] = useState('')
  const [notice, setNotice] = useState('')
  const [selectedScore, setSelectedScore] = useState(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [config, setConfig] = useState(null)
  const [configOpen, setConfigOpen] = useState(false)
  const [configLoading, setConfigLoading] = useState(false)
  const [configError, setConfigError] = useState('')

  const loadStatistics = useCallback(async () => {
    if (!activeOrgId) {
      setStatistics(null)
      setStatsLoading(false)
      return
    }
    setStatsLoading(true)
    setStatsError('')
    try {
      const response = await scoringService.statistics(activeOrgId)
      setStatistics(response?.data ?? null)
    } catch (loadError) {
      setStatsError(loadError?.message || 'Unable to load scoring statistics.')
    } finally {
      setStatsLoading(false)
    }
  }, [activeOrgId])

  const loadRanking = useCallback(async () => {
    if (!activeOrgId) {
      setRanking([])
      setRankingLoading(false)
      return
    }
    setRankingLoading(true)
    setRankingError('')
    try {
      const response = await scoringService.listRanking(activeOrgId, {
        page,
        limit: 25,
        category: category || undefined,
        search: search || undefined,
      })
      setRanking(response?.data?.items ?? [])
      setPagination(response?.data?.pagination ?? { page, limit: 25, total: 0, totalPages: 0 })
    } catch (loadError) {
      setRankingError(loadError?.message || 'Unable to load ranked leads.')
    } finally {
      setRankingLoading(false)
    }
  }, [activeOrgId, page, category, search])

  const loadConfiguration = useCallback(async () => {
    if (!activeOrgId) return
    try {
      const response = await scoringService.getConfiguration(activeOrgId)
      setConfig(response?.data?.configuration ?? null)
    } catch {
      setConfig(null)
    }
  }, [activeOrgId])

  useEffect(() => {
    loadStatistics()
    loadConfiguration()
  }, [loadStatistics, loadConfiguration])

  useEffect(() => {
    loadRanking()
  }, [loadRanking])

  async function openScoreDetail(score) {
    if (!score?.leadId || !activeOrgId) return
    setDetailLoading(true)
    try {
      const response = await scoringService.getLeadScore(score.leadId, activeOrgId)
      setSelectedScore(response?.data?.score ?? score)
    } catch (detailError) {
      setRankingError(detailError?.message || 'Unable to load score details.')
    } finally {
      setDetailLoading(false)
    }
  }

  async function rescoreLead(leadId) {
    if (!activeOrgId) return
    setNotice('')
    try {
      await scoringService.scoreLead(leadId, activeOrgId, { useAi: false, force: true })
      setNotice('Rescored. Refreshing results.')
      await Promise.all([loadStatistics(), loadRanking()])
    } catch (scoreError) {
      setRankingError(scoreError?.message || 'Unable to rescore this lead.')
    }
  }

  async function startBulkScoring(options) {
    if (!activeOrgId || selectedIds.length === 0) return
    setBulkLoading(true)
    setBulkError('')
    try {
      await scoringService.bulkScore(activeOrgId, {
        leadIds: selectedIds,
        useAi: Boolean(options?.useAi),
        force: false,
      })
      setBulkOpen(false)
      setSelectedIds([])
      setNotice('Bulk scoring finished. Results are saved.')
      await Promise.all([loadStatistics(), loadRanking()])
    } catch (bulkErrorValue) {
      setBulkError(bulkErrorValue?.message || 'Unable to score selected leads.')
    } finally {
      setBulkLoading(false)
    }
  }

  async function saveConfiguration(payload) {
    if (!activeOrgId) return
    setConfigLoading(true)
    setConfigError('')
    try {
      const response = await scoringService.updateConfiguration(activeOrgId, payload)
      setConfig(response?.data?.configuration ?? null)
      setConfigOpen(false)
      setNotice('Scoring configuration saved. Existing scores are marked outdated if weights changed.')
      await Promise.all([loadStatistics(), loadRanking()])
    } catch (saveError) {
      setConfigError(saveError?.message || 'Unable to save configuration.')
    } finally {
      setConfigLoading(false)
    }
  }

  const selectedLeads = useMemo(
    () => ranking.filter((item) => selectedIds.includes(item.leadId)),
    [ranking, selectedIds],
  )

  const columns = [
    {
      key: 'select',
      header: (
        <input
          type="checkbox"
          checked={ranking.length > 0 && ranking.every((item) => selectedIds.includes(item.leadId))}
          onChange={(event) => {
            if (event.target.checked) setSelectedIds(ranking.map((item) => item.leadId))
            else setSelectedIds([])
          }}
          aria-label="Select all scored leads"
        />
      ),
      width: 44,
      render: (row) => (
        <input
          type="checkbox"
          checked={selectedIds.includes(row.leadId)}
          onChange={() =>
            setSelectedIds((current) =>
              current.includes(row.leadId)
                ? current.filter((value) => value !== row.leadId)
                : [...current, row.leadId],
            )
          }
          aria-label={`Select ${leadDisplayName(row.lead)}`}
        />
      ),
    },
    {
      key: 'lead',
      header: 'Lead',
      render: (row) => (
        <span>
          {leadDisplayName(row.lead)}
          <br />
          <span style={{ fontSize: 11, color: 'var(--color-text-muted)' }}>
            {row.lead?.companyName}
          </span>
        </span>
      ),
    },
    {
      key: 'score',
      header: 'Score',
      render: (row) => (
        <span className="scoring-score-pill">{row.totalScore}</span>
      ),
    },
    {
      key: 'category',
      header: 'Category',
      render: (row) => (
        <Badge tone={categoryMeta(row.category).tone}>{categoryMeta(row.category).label}</Badge>
      ),
    },
    {
      key: 'method',
      header: 'Method',
      render: (row) => <span className="scoring-muted">{row.scoringMethod}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <span>
          {row.isOutdated ? <Badge tone="warning">Outdated</Badge> : <Badge tone="neutral">Current</Badge>}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      render: (row) => (
        <div style={{ display: 'flex', gap: 6 }}>
          <Button variant="ghost" size="sm" onClick={() => openScoreDetail(row)}>
            Details
          </Button>
          <Button variant="ghost" size="sm" onClick={() => rescoreLead(row.leadId)}>
            Rescore
          </Button>
          <Link to={`/leads/${row.leadId}?tab=scoring`}>
            <Button variant="ghost" size="sm">Open</Button>
          </Link>
        </div>
      ),
    },
  ]

  if (!activeOrgId) {
    return (
      <div className="page">
        <PageHeader title="AI scoring" description="Select an organization." />
      </div>
    )
  }

  return (
    <div className="page">
      <PageHeader
        eyebrow="Intelligence"
        title="AI lead scoring"
        description="Transparent 0–100 scores with explainable factors. AI narration is optional and never changes the score."
        actions={
          <div style={{ display: 'flex', gap: 8 }}>
            <Button variant="secondary" size="sm" leadingIcon={Settings} onClick={() => setConfigOpen(true)}>
              Configuration
            </Button>
            <Button
              variant="secondary"
              size="sm"
              leadingIcon={RefreshCw}
              onClick={() => {
                loadStatistics()
                loadRanking()
                loadConfiguration()
              }}
              loading={statsLoading || rankingLoading}
            >
              Refresh
            </Button>
          </div>
        }
      />

      {notice ? <p className="scoring-notice" role="status">{notice}</p> : null}
      {rankingError ? <p className="auth-form__error" role="alert">{rankingError}</p> : null}

      <ScoringSummary statistics={statistics} loading={statsLoading} error={statsError} />

      {selectedIds.length > 0 ? (
        <div className="verification-bulk-bar" role="region" aria-label="Bulk actions">
          <span>
            <strong>{selectedIds.length}</strong> lead{selectedIds.length === 1 ? '' : 's'} selected
          </span>
          <div className="verification-bulk-bar__actions">
            <Button variant="primary" size="sm" leadingIcon={Target} onClick={() => setBulkOpen(true)}>
              Score selected
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setSelectedIds([])}>
              Clear
            </Button>
          </div>
        </div>
      ) : null}

      <section className="card scoring-card" aria-label="Lead ranking">
        <div className="scoring-card__head">
          <div>
            <h3>Lead ranking</h3>
            <p className="scoring-muted">Ranked by score. Select rows for bulk scoring.</p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
          <Input
            placeholder="Search leads..."
            value={search}
            onChange={(event) => {
              setSearch(event.target.value)
              setPage(1)
            }}
            style={{ maxWidth: 260 }}
          />
          <Select
            hideLabel
            label="Category"
            value={category}
            onChange={(event) => {
              setCategory(event.target.value)
              setPage(1)
            }}
            options={CATEGORY_OPTIONS}
            style={{ maxWidth: 200 }}
          />
        </div>

        {rankingLoading && ranking.length === 0 ? (
          <LoadingSkeleton height={240} />
        ) : ranking.length === 0 ? (
          <EmptyState title="No scored leads" description="Score a lead to see it ranked here." />
        ) : (
          <>
            <DataTable columns={columns} rows={ranking} getRowId={(row) => row.leadId} caption="Scored leads" pageSize={25} />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 }}>
              <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                Page {pagination.page} of {pagination.totalPages || 1} · {pagination.total} total
              </span>
              <div style={{ display: 'flex', gap: 6 }}>
                <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
                  Previous
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page >= (pagination.totalPages || 1)}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </section>

      {selectedScore ? (
        <section className="card scoring-card" aria-label="Selected score details">
          <div className="scoring-card__head">
            <div>
              <h3>Score details</h3>
              <p className="scoring-muted">{leadDisplayName(selectedScore.lead)}</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setSelectedScore(null)}>
              Close
            </Button>
          </div>
          {detailLoading ? <LoadingSkeleton height={220} /> : null}
          <ScoreBreakdown score={selectedScore} />
          <AiRecommendationPanel score={selectedScore} />
        </section>
      ) : null}

      <BulkScoringDialog
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        leads={selectedLeads}
        onConfirm={startBulkScoring}
        loading={bulkLoading}
        error={bulkError}
      />

      <ScoringConfigurationDialog
        open={configOpen}
        onClose={() => setConfigOpen(false)}
        configuration={config}
        onSave={saveConfiguration}
        loading={configLoading}
        error={configError}
      />
    </div>
  )
}

export default ScoringPage
