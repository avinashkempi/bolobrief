import { get, patch, post } from './client.js'

export const renovationWorkflow = 'renovation-quote'
const reviewsPath = (workflowId) => `/workflows/${workflowId}/reviews`

export const listWorkflows = () => get('/workflows')
export const listReviews = (workflowId) => get(reviewsPath(workflowId))
export const getWorkflowSample = (workflowId) => get(`/workflows/${workflowId}/sample`)
export const createReview = (workflowId, body) => post(reviewsPath(workflowId), body)
export const getReview = (workflowId, id) => get(`${reviewsPath(workflowId)}/${id}`)
export const updateReview = (workflowId, id, body) => patch(`${reviewsPath(workflowId)}/${id}`, body)

export const listMissingWorkflows = () => get('/find-missing/workflows')
export const listMissingReviews = () => get('/find-missing/reviews')
export const getMissingReview = (id) => get(`/find-missing/reviews/${id}`)
export const runMissingReview = (body) => post('/find-missing', body)
export const getFictionalCase = () => get('/find-missing/fictional-case')
