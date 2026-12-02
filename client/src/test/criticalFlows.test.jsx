import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { ChangeRequestCard } from '../components/changes/ChangeRequestCard.jsx'
import ProjectView from '../pages/ProjectView.jsx'
import ReviewPage from '../pages/ReviewPage.jsx'
import * as projectsApi from '../api/projects.js'
import * as reviewApi from '../api/review.js'

vi.mock('../api/projects.js', () => ({
  getProject: vi.fn(),
  updateRequirement: vi.fn(),
  exportProject: vi.fn(),
}))

vi.mock('../api/review.js', () => ({
  getPublicReview: vi.fn(),
  submitPublicReview: vi.fn(),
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

  it('ProjectView exports project JSON when Export JSON is clicked', async () => {
    projectsApi.getProject.mockResolvedValue({
      data: {
        project: { id: 'p-1', name: 'Export Test', status: 'draft', language: 'en-IN' },
        messages: [],
        requirements: [],
        scope_versions: [],
        change_requests: [],
      },
      error: null,
    })
    projectsApi.exportProject.mockResolvedValue({
      data: { exported_at: '2026-12-02T00:00:00Z', project: { id: 'p-1', name: 'Export Test' } },
      error: null,
    })
    const origCreate = URL.createObjectURL
    const origRevoke = URL.revokeObjectURL
    URL.createObjectURL = vi.fn(() => 'blob:mock-url')
    URL.revokeObjectURL = vi.fn()

    try {
      render(
        <MemoryRouter initialEntries={['/projects/p-1']}>
          <Routes>
            <Route path="/projects/:id" element={<ProjectView />} />
          </Routes>
        </MemoryRouter>
      )

      await waitFor(() => {
        expect(screen.getByText('Export Test')).toBeInTheDocument()
      })

      fireEvent.click(screen.getByRole('button', { name: /Export project JSON/i }))
      await waitFor(() => {
        expect(projectsApi.exportProject).toHaveBeenCalledWith('p-1')
        expect(URL.createObjectURL).toHaveBeenCalled()
        expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:mock-url')
      })
    } finally {
      URL.createObjectURL = origCreate
      URL.revokeObjectURL = origRevoke
    }
  })

  it('ReviewPage renders read-only scope snapshot and submits attributed feedback', async () => {
    reviewApi.getPublicReview.mockResolvedValue({
      data: {
        project: { id: 'p-1', name: 'Client Portal', language: 'en-IN' },
        scope: {
          version: 1,
          status: 'approved',
          content: {
            project_overview: 'Client portal overview',
            deliverables: ['Auth & Dashboard'],
            exclusions: ['Mobile app'],
            assumptions: ['Client provides logo'],
          },
        },
        link: { allow_decision: true, expires_at: '2026-12-10T00:00:00Z' },
        responses: [],
      },
      error: null,
    })
    reviewApi.submitPublicReview.mockResolvedValue({
      data: { response: { id: 'rr-1', reviewer_name: 'Asha', decision: 'comment' } },
      error: null,
    })

    render(
      <MemoryRouter initialEntries={['/review/abc123']}>
        <Routes>
          <Route path="/review/:token" element={<ReviewPage />} />
        </Routes>
      </MemoryRouter>
    )

    await waitFor(() => {
      expect(screen.getByText('Client Portal')).toBeInTheDocument()
    })
    expect(screen.getByText('Client portal overview')).toBeInTheDocument()

    fireEvent.change(screen.getByPlaceholderText(/e\.g\./i), { target: { value: 'Asha' } })
    fireEvent.click(screen.getByRole('button', { name: /Submit/i }))

    await waitFor(() => {
      expect(reviewApi.submitPublicReview).toHaveBeenCalledWith('abc123', expect.objectContaining({
        reviewer_name: 'Asha',
      }))
    })
  })
})
