export function EmptyState({ icon: Icon, title, description, action }) {
  return (
    <div className="text-center py-14 px-6 bg-white border border-dashed border-slate-200 rounded-xl">
      {Icon && (
        <div className="mx-auto w-12 h-12 rounded-full bg-indigo-50 flex items-center justify-center mb-4">
          <Icon className="w-6 h-6 text-indigo-600" />
        </div>
      )}
      <h3 className="text-base font-semibold text-slate-900">{title}</h3>
      {description && <p className="mt-1.5 text-sm text-slate-500 max-w-md mx-auto">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}
