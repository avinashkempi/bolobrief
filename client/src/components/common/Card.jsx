export function Card({ children, className = '', padding = 'p-5', ...props }) {
  return (
    <div
      className={`panel transition-colors duration-150 ${padding} ${className}`}
      {...props}
    >
      {children}
    </div>
  )
}
