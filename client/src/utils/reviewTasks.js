export const reviewTasks = [
  { id: 'project-quote', title: 'Prepare or check a quote', description: 'Turn a client conversation or draft into an itemised quote. See what’s included and what still needs agreement.' },
  { id: 'supplier-delivery', title: 'Check a delivery', description: 'Compare what was ordered with what arrived. Flag shortages or damage and draft a message to the supplier.' },
  { id: 'lesson-learning-gap', title: 'Plan what to reteach', description: 'Share a lesson goal and anonymised observations. Get a suggested activity and a question to check understanding.' },
  { id: 'interview-accounts', title: 'Compare interview accounts', description: 'Review what each person said, where details differ, and what needs clarification.' },
  { id: 'auto', title: 'I’m not sure where to start', description: 'Describe the situation. The app suggests a workflow or starts a general review.' },
]

export const reviewTaskTitle = (id) => reviewTasks.find((task) => task.id === id)?.title
