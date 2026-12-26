/** The Kaustav Fitness mark: sun-yellow tile holding a green dumbbell. */
export function LogoMark({ size = 40, className }: { size?: number; className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={className ? `logo-mark ${className}` : 'logo-mark'}
      role="img"
      aria-label="Kaustav Fitness"
    >
      <rect width="64" height="64" rx="15" fill="#F2B33D" />
      <g fill="#14432F">
        <rect x="11" y="22.5" width="5.5" height="19" rx="2.7" />
        <rect x="17" y="17.5" width="7.5" height="29" rx="3.6" />
        <rect x="39.5" y="17.5" width="7.5" height="29" rx="3.6" />
        <rect x="47.5" y="22.5" width="5.5" height="19" rx="2.7" />
        <rect x="22.5" y="28" width="19" height="8" rx="4" />
      </g>
    </svg>
  )
}
