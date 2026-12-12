export const startReviewLabel = 'Start a review'

export const reviewTasks = [
  { id: 'project-quote', title: 'Prepare or check a quote' },
  { id: 'supplier-delivery', title: 'Check a delivery' },
  { id: 'lesson-learning-gap', title: 'Plan what to reteach' },
  { id: 'interview-accounts', title: 'Compare fictional interviews' },
]

export const reviewTaskTitle = (id) => reviewTasks.find((task) => task.id === id)?.title
