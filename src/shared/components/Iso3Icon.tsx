import type { ReactElement } from 'react'

/**
 * Isometric 3D icons — 2:1 projection, amber + teal families, one flat fill per face,
 * #0B2F2A cut-outs. 48×48 viewBox, transparent. Elevation lives in CSS on `.ico3`
 * (see theme.css), so the SVGs carry no shadows or filters.
 */
export type Iso3Name =
  | 'sales-towers'
  | 'lead-funnel'
  | 'schedule-calendar'
  | 'cash-coins'
  | 'inventory-block'
  | 'collections-invoice'
  | 'site-visit-house'
  | 'escrow-safe'

const SHAPES: Record<Iso3Name, ReactElement> = {
  'sales-towers': (
    <>
      <path d="M22 30L14 34L14 12L22 8Z" fill="#F0A947" />
      <path d="M6 30L14 34L14 12L6 8Z" fill="#C47D1C" />
      <path d="M14 4L22 8L14 12L6 8Z" fill="#FCD9A8" />
      <path d="M7.5 14.75L12.5 17.25L12.5 14.25L7.5 11.75Z" fill="#0B2F2A" fillOpacity=".48" />
      <path d="M7.5 20.75L12.5 23.25L12.5 20.25L7.5 17.75Z" fill="#0B2F2A" fillOpacity=".48" />
      <path d="M7.5 26.75L12.5 29.25L12.5 26.25L7.5 23.75Z" fill="#0B2F2A" fillOpacity=".48" />
      <path d="M32 35L24 39L24 22L32 18Z" fill="#F0A947" />
      <path d="M16 35L24 39L24 22L16 18Z" fill="#C47D1C" />
      <path d="M24 14L32 18L24 22L16 18Z" fill="#FCD9A8" />
      <path d="M17.5 24.75L22.5 27.25L22.5 24.25L17.5 21.75Z" fill="#0B2F2A" fillOpacity=".48" />
      <path d="M17.5 30.75L22.5 33.25L22.5 30.25L17.5 27.75Z" fill="#0B2F2A" fillOpacity=".48" />
      <path d="M42 40L34 44L34 32L42 28Z" fill="#F0A947" />
      <path d="M26 40L34 44L34 32L26 28Z" fill="#C47D1C" />
      <path d="M34 24L42 28L34 32L26 28Z" fill="#FCD9A8" />
      <path d="M27.5 34.75L32.5 37.25L32.5 34.25L27.5 31.75Z" fill="#0B2F2A" fillOpacity=".48" />
    </>
  ),
  'lead-funnel': (
    <>
      <path d="M18.5 33V41A5.5 2.75 0 0 0 24 43.75V33Z" fill="#17695D" />
      <path d="M24 33V43.75A5.5 2.75 0 0 0 29.5 41V33Z" fill="#2FA58F" />
      <ellipse cx="24" cy="33" rx="5.5" ry="2.75" fill="#A3E2D2" />
      <path d="M13.5 23V29A10.5 5.25 0 0 0 24 34.25V23Z" fill="#17695D" />
      <path d="M24 23V34.25A10.5 5.25 0 0 0 34.5 29V23Z" fill="#2FA58F" />
      <ellipse cx="24" cy="23" rx="10.5" ry="5.25" fill="#A3E2D2" />
      <path d="M8 13V19A16 8 0 0 0 24 27V13Z" fill="#17695D" />
      <path d="M24 13V27A16 8 0 0 0 40 19V13Z" fill="#2FA58F" />
      <ellipse cx="24" cy="13" rx="16" ry="8" fill="#A3E2D2" />
    </>
  ),
  'schedule-calendar': (
    <>
      <path d="M44 30.5L24 40.5L24 32.5L44 22.5Z" fill="#2FA58F" />
      <path d="M4 30.5L24 40.5L24 32.5L4 22.5Z" fill="#17695D" />
      <path d="M24 12.5L44 22.5L24 32.5L4 22.5Z" fill="#A3E2D2" />
      <path d="M44 22.5L39 25L39 20L44 17.5Z" fill="#2FA58F" />
      <path d="M19 15L39 25L39 20L19 10Z" fill="#17695D" />
      <path d="M24 7.5L44 17.5L39 20L19 10Z" fill="#A3E2D2" />
      <path d="M19 17L23 19L20 20.5L16 18.5Z" fill="#0B2F2A" fillOpacity=".48" />
      <path d="M25 20L29 22L26 23.5L22 21.5Z" fill="#0B2F2A" fillOpacity=".48" />
      <path d="M31 23L35 25L32 26.5L28 24.5Z" fill="#0B2F2A" fillOpacity=".48" />
      <path d="M15 19L19 21L16 22.5L12 20.5Z" fill="#0B2F2A" fillOpacity=".48" />
      <path d="M21 22L25 24L22 25.5L18 23.5Z" fill="#FCD9A8" />
      <path d="M27 25L31 27L28 28.5L24 26.5Z" fill="#0B2F2A" fillOpacity=".48" />
      <path d="M11 21L15 23L12 24.5L8 22.5Z" fill="#0B2F2A" fillOpacity=".48" />
      <path d="M17 24L21 26L18 27.5L14 25.5Z" fill="#0B2F2A" fillOpacity=".48" />
      <path d="M23 27L27 29L24 30.5L20 28.5Z" fill="#0B2F2A" fillOpacity=".48" />
    </>
  ),
  'cash-coins': (
    <>
      <path d="M8 29V33A10 5 0 0 0 18 38V29Z" fill="#17695D" />
      <path d="M18 29V38A10 5 0 0 0 28 33V29Z" fill="#2FA58F" />
      <ellipse cx="18" cy="29" rx="10" ry="5" fill="#A3E2D2" />
      <path d="M9.2 23.8V27.8A10 5 0 0 0 19.2 32.8V23.8Z" fill="#17695D" />
      <path d="M19.2 23.8V32.8A10 5 0 0 0 29.2 27.8V23.8Z" fill="#2FA58F" />
      <ellipse cx="19.2" cy="23.8" rx="10" ry="5" fill="#A3E2D2" />
      <path d="M7.2 18.6V22.6A10 5 0 0 0 17.2 27.6V18.6Z" fill="#17695D" />
      <path d="M17.2 18.6V27.6A10 5 0 0 0 27.2 22.6V18.6Z" fill="#2FA58F" />
      <ellipse cx="17.2" cy="18.6" rx="10" ry="5" fill="#A3E2D2" />
      <path d="M8.6 13.4V17.4A10 5 0 0 0 18.6 22.4V13.4Z" fill="#17695D" />
      <path d="M18.6 13.4V22.4A10 5 0 0 0 28.6 17.4V13.4Z" fill="#2FA58F" />
      <ellipse cx="18.6" cy="13.4" rx="10" ry="5" fill="#A3E2D2" />
      <path d="M22.5 35V39A9 4.5 0 0 0 31.5 43.5V35Z" fill="#17695D" />
      <path d="M31.5 35V43.5A9 4.5 0 0 0 40.5 39V35Z" fill="#2FA58F" />
      <ellipse cx="31.5" cy="35" rx="9" ry="4.5" fill="#A3E2D2" />
      <path d="M21.5 29.8V33.8A9 4.5 0 0 0 30.5 38.3V29.8Z" fill="#17695D" />
      <path d="M30.5 29.8V38.3A9 4.5 0 0 0 39.5 33.8V29.8Z" fill="#2FA58F" />
      <ellipse cx="30.5" cy="29.8" rx="9" ry="4.5" fill="#A3E2D2" />
    </>
  ),
  'inventory-block': (
    <>
      <path d="M38 35.5L24 42.5L24 18.5L38 11.5Z" fill="#F0A947" />
      <path d="M10 35.5L24 42.5L24 18.5L10 11.5Z" fill="#C47D1C" />
      <path d="M24 4.5L38 11.5L24 18.5L10 11.5Z" fill="#FCD9A8" />
      <path d="M30 11.5L24 14.5L24 11.5L30 8.5Z" fill="#F0A947" />
      <path d="M18 11.5L24 14.5L24 11.5L18 8.5Z" fill="#C47D1C" />
      <path d="M24 5.5L30 8.5L24 11.5L18 8.5Z" fill="#FCD9A8" />
      <path d="M12.5 32.75L15.5 34.25L15.5 30.75L12.5 29.25Z" fill="#0B2F2A" fillOpacity=".48" />
      <path d="M35.5 32.75L32.5 34.25L32.5 30.75L35.5 29.25Z" fill="#0B2F2A" fillOpacity=".48" />
      <path d="M18.5 35.75L21.5 37.25L21.5 33.75L18.5 32.25Z" fill="#0B2F2A" fillOpacity=".48" />
      <path d="M29.5 35.75L26.5 37.25L26.5 33.75L29.5 32.25Z" fill="#0B2F2A" fillOpacity=".48" />
      <path d="M12.5 25.75L15.5 27.25L15.5 23.75L12.5 22.25Z" fill="#0B2F2A" fillOpacity=".48" />
      <path d="M35.5 25.75L32.5 27.25L32.5 23.75L35.5 22.25Z" fill="#0B2F2A" fillOpacity=".48" />
      <path d="M18.5 28.75L21.5 30.25L21.5 26.75L18.5 25.25Z" fill="#0B2F2A" fillOpacity=".48" />
      <path d="M29.5 28.75L26.5 30.25L26.5 26.75L29.5 25.25Z" fill="#0B2F2A" fillOpacity=".48" />
      <path d="M12.5 18.75L15.5 20.25L15.5 16.75L12.5 15.25Z" fill="#0B2F2A" fillOpacity=".48" />
      <path d="M35.5 18.75L32.5 20.25L32.5 16.75L35.5 15.25Z" fill="#0B2F2A" fillOpacity=".48" />
      <path d="M18.5 21.75L21.5 23.25L21.5 19.75L18.5 18.25Z" fill="#0B2F2A" fillOpacity=".48" />
      <path d="M29.5 21.75L26.5 23.25L26.5 19.75L29.5 18.25Z" fill="#0B2F2A" fillOpacity=".48" />
    </>
  ),
  'collections-invoice': (
    <>
      <path d="M30.5 28.25L12.5 37.25L12.5 14.25L30.5 5.25Z" fill="#F0A947" />
      <path d="M9.5 35.75L12.5 37.25L12.5 14.25L9.5 12.75Z" fill="#C47D1C" />
      <path d="M27.5 3.75L30.5 5.25L12.5 14.25L9.5 12.75Z" fill="#FCD9A8" />
      <path d="M27.5 12.75L15.5 18.75L15.5 15.75L27.5 9.75Z" fill="#0B2F2A" fillOpacity=".48" />
      <path d="M27.5 18.25L19.5 22.25L19.5 19.25L27.5 15.25Z" fill="#0B2F2A" fillOpacity=".48" />
      <path d="M20.5 36.25V39.75A9 4.5 0 0 0 29.5 44.25V36.25Z" fill="#17695D" />
      <path d="M29.5 36.25V44.25A9 4.5 0 0 0 38.5 39.75V36.25Z" fill="#2FA58F" />
      <ellipse cx="29.5" cy="36.25" rx="9" ry="4.5" fill="#A3E2D2" />
      <path d="M19.7 31.75V35.25A9 4.5 0 0 0 28.7 39.75V31.75Z" fill="#17695D" />
      <path d="M28.7 31.75V39.75A9 4.5 0 0 0 37.7 35.25V31.75Z" fill="#2FA58F" />
      <ellipse cx="28.7" cy="31.75" rx="9" ry="4.5" fill="#A3E2D2" />
    </>
  ),
  'site-visit-house': (
    <>
      <path d="M42 32.25L24 41.25L24 29.25L42 20.25Z" fill="#F0A947" />
      <path d="M6 32.25L24 41.25L24 29.25L6 20.25Z" fill="#C47D1C" />
      <path d="M24 11.25L42 20.25L24 29.25L6 20.25Z" fill="#FCD9A8" />
      <path d="M33 6.75L15 15.75L24 29.25L42 20.25Z" fill="#FCD9A8" />
      <path d="M6 20.25L24 29.25L15 15.75Z" fill="#C47D1C" />
      <path d="M9 33.75L14 36.25L14 28.25L9 25.75Z" fill="#0B2F2A" fillOpacity=".48" />
      <path d="M17 32.75L21 34.75L21 30.75L17 28.75Z" fill="#0B2F2A" fillOpacity=".48" />
      <path d="M38 30.25L33 32.75L33 28.25L38 25.75Z" fill="#0B2F2A" fillOpacity=".48" />
      <path d="M30.5 34L26 36.25L26 31.75L30.5 29.5Z" fill="#0B2F2A" fillOpacity=".48" />
    </>
  ),
  'escrow-safe': (
    <>
      <path d="M42 34L24 43L24 25L42 16Z" fill="#2FA58F" />
      <path d="M6 34L24 43L24 25L6 16Z" fill="#17695D" />
      <path d="M24 7L42 16L24 25L6 16Z" fill="#A3E2D2" />
      <path d="M39.5 32.75L26.5 39.25L26.5 26.25L39.5 19.75Z" fill="#0B2F2A" fillOpacity=".48" />
      <path
        d="M28.8 31.6L28.91 30.61L29.22 29.57L29.72 28.52L30.38 27.53L31.18 26.63L32.07 25.87L33 25.3L33.93 24.94L34.82 24.8L35.62 24.91L36.28 25.24L36.78 25.79L37.09 26.52L37.2 27.4L37.09 28.39L36.78 29.43L36.28 30.48L35.62 31.47L34.82 32.37L33.93 33.13L33 33.7L32.07 34.06L31.18 34.2L30.38 34.09L29.72 33.76L29.22 33.21L28.91 32.48Z"
        fill="#F0A947"
      />
      <path
        d="M31.4 30.3L31.48 29.77L31.71 29.21L32.06 28.68L32.51 28.23L33 27.9L33.49 27.73L33.94 27.74L34.29 27.91L34.52 28.24L34.6 28.7L34.52 29.23L34.29 29.79L33.94 30.32L33.49 30.77L33 31.1L32.51 31.27L32.06 31.26L31.71 31.09L31.48 30.76Z"
        fill="#C47D1C"
      />
    </>
  ),
}

export default function Iso3Icon({
  name,
  size = 40,
  className,
}: {
  name: Iso3Name
  size?: number
  className?: string
}) {
  return (
    <svg
      className={className ? `ico3 ${className}` : 'ico3'}
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 48 48"
    >
      {SHAPES[name]}
    </svg>
  )
}
