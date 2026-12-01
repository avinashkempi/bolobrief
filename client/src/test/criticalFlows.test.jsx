import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { ChangeRequestCard } from '../components/changes/ChangeRequestCard.jsx'
import ProjectView from '../pages/ProjectView.jsx'
import * as projectsApi from '../api/projects.js'

vi.mock('../api/projects.js', () => ({
  getProject: vi.fn(),
  updateRequirement: vi.fn(),
}))

vi.mock('../api/conversations.js', () => ({
  sendMessage: vi.fn(),
}))

vi.mock('../api/scope.js', () => ({
  generateScope: vi.fn(),
}))

vi.mock('../api/feasibility.js', () => ({
  getInvestigations: vi.fn().mockResolvedValue({ data: { investigations: [] }, error: null }),
  runInvestigation: vi.fn(),
}))

describe('Critical Frontend UI Flows', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('ChangeRequestCard renders Approve, Reject, and Defer actions for pending requests', () => {
    const onApprove = vi.fn()
    const onReject = vi.fn()
    const onDefer = vi.fn()
    const change = {
      id: 'cr-1',
      status: 'pending',
      change_document: {
        estimated_additional_timeline: '1 week',
        proposed_additional_budget: '₹25,000',
        reason_for_change: 'Adds multi-currency support',
        new_requirements: ['Multi-currency checkout'],
        assumptions: ['Uses existing payment gateway'],
        confidence_level: 'high',
      },
    }

    render(
      <ChangeRequestCard
        change={change}
        onApprove={onApprove}
        onReject={onReject}
        onDefer={onDefer}
      />
    )

    fireEvent.click(screen.getByRole('button', { name: /defer/i }))
    expect(onDefer).toHaveBeenCalledWith('cr-1')

    fireEvent.click(screen.getByRole('button', { name: /reject change/i }))
    expect(onReject).toHaveBeenCalledWith('cr-1')

    fireEvent.click(screen.getByRole('button', { name: /approve/i }))
    expect(onApprove).toHaveBeenCalledWith('cr-1')
  })

  it('ProjectView groups requirements, surfaces conflicts, and supports inline editing', async () => {
    projectsApi.getProject.mockResolvedValue({
      data: {
        project: { id: 'p-1', name: 'Test Project', status: 'clarifying', language: 'en-IN' },
        messages: [{ id: 'm-1', role: 'user', content: 'Build store' }],
        requirements: [
          {
            id: 'r-1',
            category: 'feature',
            description: 'UPI payment checkout',
            priority: 'high',
            provenance: 'confirmed',
          },
          {
            id: 'r-2',
            category: 'constraint',
            critical_value_type: 'budget',
            description: 'Budget: ₹2 lakhs',
            priority: 'high',
            provenance: 'assumed',
          },
          {
            id: 'r-3',
            category: 'constraint',
            critical_value_type: 'budget',
            description: 'Budget: ₹1 lakh',
            priority: 'high',
            provenance: 'inferred',
          },
        ],
        scope_versions: [],
        change_requests: [],
      },
      error: null,
    })
    projectsApi.updateRequirement.mockResolvedValue({ data: { requirement: {} }, error: null })

    render(
      <MemoryRouter initialEntries={['/projects/p-1']}>
        <Routes>
          <Route path="/projects/:id" element={<ProjectView />} />
        </Routes>
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getByText('Test Project')).toBeInTheDocument()
    })

    // Conflict banner surfaced
    expect(screen.getByText(/Potential Duplicates or Conflicts Detected/i)).toBeInTheDocument()
    expect(screen.getByText(/Conflicting budget constraints detected/i)).toBeInTheDocument()

    // Category grouping active
    expect(screen.getByText(/feature \(1\)/i)).toBeInTheDocument()
    expect(screen.getByText(/constraint \(2\)/i)).toBeInTheDocument()

    // Inline editing
    fireEvent.click(screen.getByRole('button', { name: /Edit requirement UPI payment checkout/i }))
    const textarea = screen.getByLabelText('Edit requirement description')
    fireEvent.change(textarea, { target: { value: 'UPI & Card payment checkout' } })
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }))

    await waitFor(() => {
      expect(projectsApi.updateRequirement).toHaveBeenCalledWith('p-1', 'r-1', {
        description: 'UPI & Card payment checkout',
        category: 'feature',
        priority: 'high',
        provenance: 'confirmed',
      })
    })
  })
})
