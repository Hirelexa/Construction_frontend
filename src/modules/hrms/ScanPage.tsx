import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CheckCircle2, LogIn, LogOut, MapPin } from 'lucide-react'
import { Button, Card, Text } from '@shared/components'
import { errorMessage } from '@shared/api/client'
import { useAsync } from '@shared/api/useAsync'
import { loadMyAttendance, punch, type PunchResult } from './api'
import { Problem } from './ui'
import { timeOf } from './helpers'

/** Where the phone is, asked for on a tap (the browser asks the person to allow it). */
function currentPosition(): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('This browser cannot tell where you are.'))
      return
    }
    navigator.geolocation.getCurrentPosition(resolve, () => reject(new Error('place')), {
      enableHighAccuracy: true,
      timeout: 15000,
      maximumAge: 0,
    })
  })
}

/**
 * The page a site's QR code opens. One tap checks the person in, or out when they are already in.
 * The phone only reports where it is; the server decides whether that is on site.
 */
export default function ScanPage() {
  const { token = '' } = useParams()
  const [busy, setBusy] = useState<'locating' | 'sending' | null>(null)
  const [result, setResult] = useState<PunchResult>()
  const [error, setError] = useState<string>()
  const mine = useAsync(
    `hrms:me:scan:${result?.record.id ?? ''}:${result?.action ?? ''}`,
    loadMyAttendance,
  )
  const checkedIn = result ? result.action === 'check_in' : Boolean(mine.data?.open_record)

  const go = async () => {
    setError(undefined)
    setResult(undefined)
    setBusy('locating')
    try {
      const position = await currentPosition()
      setBusy('sending')
      setResult(
        await punch(token, {
          latitude: position.coords.latitude.toFixed(6),
          longitude: position.coords.longitude.toFixed(6),
          accuracy_m: position.coords.accuracy.toFixed(1),
        }),
      )
    } catch (e) {
      setError(
        e instanceof Error && e.message === 'place'
          ? 'Could not get your position. Allow location access for this site and try again.'
          : e instanceof Error && !('status' in e)
            ? e.message
            : errorMessage(e),
      )
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="mx-auto flex max-w-[460px] flex-col gap-4 py-6">
      <Card className="flex flex-col items-center gap-4 text-center">
        <MapPin size={30} className="text-brand" />
        <Text as="h1" variant="heading">
          {checkedIn ? 'Check out' : 'Check in'}
        </Text>
        <Text variant="body" tone="muted">
          {mine.data?.employee_name ? `${mine.data.employee_name}, ` : ''}
          you must be at the site. Your phone shares where it is, and the server checks it.
        </Text>
        {error && <Problem>{error}</Problem>}
        {result && (
          <div
            role="status"
            className="flex w-full flex-col items-center gap-1 rounded-control bg-success-soft px-3 py-3 text-success"
          >
            <CheckCircle2 size={22} />
            <span className="text-subheading">
              {result.action === 'check_in' ? 'Checked in' : 'Checked out'} at{' '}
              {timeOf(
                result.action === 'check_in'
                  ? result.record.check_in_at
                  : result.record.check_out_at,
              )}
            </span>
            <span className="text-caption">
              {result.site_name} · {result.distance_m} m from the marker
            </span>
          </div>
        )}
        <Button
          variant="primary"
          size="xl"
          className="w-full"
          disabled={busy !== null}
          onClick={go}
        >
          {checkedIn ? <LogOut size={16} className="mr-2" /> : <LogIn size={16} className="mr-2" />}
          {busy === 'locating'
            ? 'Finding your position…'
            : busy === 'sending'
              ? 'Checking…'
              : checkedIn
                ? 'Check out now'
                : 'Check in now'}
        </Button>
        <Link to="/hrms/attendance" className="text-caption text-brand">
          My attendance
        </Link>
      </Card>
    </div>
  )
}
