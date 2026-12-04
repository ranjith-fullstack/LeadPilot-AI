import { useEffect, useState } from 'react'
import { Modal } from '../../../components/common/Modal'
import { Button } from '../../../components/common/Button'
import { Input } from '../../../components/common/Input'

const FACTORS = [
  'industryRelevance',
  'websiteQuality',
  'companySize',
  'businessGrowth',
  'emailValidity',
  'contactCompleteness',
  'technologyRelevance',
  'locationRelevance',
  'businessActivity',
  'buyingPotential',
]

const LABELS = {
  industryRelevance: 'Industry relevance',
  websiteQuality: 'Website quality',
  companySize: 'Company size',
  businessGrowth: 'Business growth',
  emailValidity: 'Email validity',
  contactCompleteness: 'Contact completeness',
  technologyRelevance: 'Technology relevance',
  locationRelevance: 'Location relevance',
  businessActivity: 'Business activity',
  buyingPotential: 'Buying potential',
}

export function ScoringConfigurationDialog({
  open,
  onClose,
  configuration,
  onSave,
  loading = false,
  error = '',
}) {
  const [weights, setWeights] = useState({})
  const [autoRescore, setAutoRescore] = useState(false)
  const [preferAi, setPreferAi] = useState(true)
  const [aiModel, setAiModel] = useState('')

  useEffect(() => {
    if (!open) return
    const source = configuration?.weights || {}
    const next = {}
    FACTORS.forEach((key) => {
      next[key] = Number.isFinite(source[key]) ? source[key] : 0
    })
    setWeights(next)
    setAutoRescore(Boolean(configuration?.autoRescore))
    setPreferAi(configuration?.preferAi !== false)
    setAiModel(configuration?.aiModel || '')
  }, [open, configuration])

  const total = FACTORS.reduce((sum, key) => sum + (Number(weights[key]) || 0), 0)

  function updateWeight(key, value) {
    setWeights((current) => ({ ...current, [key]: value }))
  }

  async function save() {
    const payload = {
      weights: Object.fromEntries(FACTORS.map((key) => [key, Number(weights[key]) || 0])),
      autoRescore,
      preferAi,
      aiModel: aiModel.trim() || null,
    }
    await onSave(payload)
  }

  return (
    <Modal open={open} onClose={onClose} title="Scoring configuration" size="lg">
      <div className="scoring-config">
        <p className="scoring-muted">
          Weights must total 100. Changing them marks existing scores as outdated.
        </p>

        <div className="scoring-config__grid">
          {FACTORS.map((key) => (
            <Input
              key={key}
              label={LABELS[key]}
              type="number"
              min="0"
              max="100"
              value={weights[key] ?? 0}
              onChange={(event) => updateWeight(key, event.target.value)}
            />
          ))}
        </div>

        <div className="scoring-config__total">
          <strong>Total: {total}</strong>
          {total !== 100 ? <span className="scoring-muted"> (must equal 100)</span> : null}
        </div>

        <label className="scoring-dialog__option">
          <input
            type="checkbox"
            checked={autoRescore}
            onChange={(event) => setAutoRescore(event.target.checked)}
          />
          <span>
            <strong>Rescore automatically</strong>
            <small>Rule-based rescore when a lead changes. No AI calls.</small>
          </span>
        </label>

        <label className="scoring-dialog__option">
          <input
            type="checkbox"
            checked={preferAi}
            onChange={(event) => setPreferAi(event.target.checked)}
          />
          <span>
            <strong>Prefer Ollama narration</strong>
            <small>Used only when Ollama is available.</small>
          </span>
        </label>

        <Input
          label="Ollama model override"
          value={aiModel}
          onChange={(event) => setAiModel(event.target.value)}
          placeholder="llama3.2"
        />

        {error ? <p className="auth-form__error" role="alert">{error}</p> : null}

        <div className="scoring-dialog__actions">
          <Button variant="ghost" size="sm" onClick={onClose} disabled={loading}>
            Cancel
          </Button>
          <Button variant="primary" size="sm" loading={loading} disabled={total !== 100} onClick={save}>
            Save configuration
          </Button>
        </div>
      </div>
    </Modal>
  )
}

export default ScoringConfigurationDialog
