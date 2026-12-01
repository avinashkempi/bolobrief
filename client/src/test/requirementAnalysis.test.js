import { describe, it, expect } from 'vitest'
import { groupRequirementsByCategory, detectRequirementIssues } from '../utils/requirementAnalysis.js'

describe('requirementAnalysis', () => {
  it('groups requirements by category preserving order', () => {
    const reqs = [
      { id: '1', category: 'feature', description: 'UPI Checkout' },
      { id: '2', category: 'constraint', description: 'Budget ₹2L' },
      { id: '3', category: 'feature', description: 'Admin Panel' },
    ]
    const grouped = groupRequirementsByCategory(reqs)
    expect(grouped).toHaveLength(2)
    expect(grouped[0].category).toBe('feature')
    expect(grouped[0].items).toHaveLength(2)
    expect(grouped[1].category).toBe('constraint')
  })

  it('detects duplicate requirements and conflicting critical constraints', () => {
    const reqs = [
      { id: '1', category: 'feature', description: 'Support Razorpay UPI checkout payments' },
      { id: '2', category: 'feature', description: 'Support Razorpay UPI checkout payments flow' },
      { id: '3', category: 'constraint', critical_value_type: 'budget', description: 'Budget: ₹2 lakhs' },
      { id: '4', category: 'constraint', critical_value_type: 'budget', description: 'Budget: ₹50,000' },
    ]
    const issues = detectRequirementIssues(reqs)
    expect(issues.duplicates.length).toBeGreaterThanOrEqual(1)
    expect(issues.conflicts.length).toBeGreaterThanOrEqual(1)
    expect(issues.flaggedIds.has('1')).toBe(true)
    expect(issues.flaggedIds.has('3')).toBe(true)
  })
})
