export function Card({ children, className = '', padding = 'p-5', ...props }) {
  return (
    <div
      className={`bg-elevated border border-subtle rounded-sm transition-colors duration-150 ${padding} ${className}`}
      {...props}
    >
      {children}
    </div>
  )
}
