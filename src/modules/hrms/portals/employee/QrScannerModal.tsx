import { useEffect, useRef, useState } from 'react'
import jsQR from 'jsqr'
import { Camera } from 'lucide-react'
import { Button, Modal, Text } from '@shared/components'
import { extractQrToken } from './qrToken'

function cameraErrorMessage(error: unknown): string {
  if (error instanceof DOMException && error.name === 'NotAllowedError') {
    return 'Camera permission was denied. Allow camera access in your browser settings or enter the QR token manually.'
  }
  if (error instanceof DOMException && error.name === 'NotFoundError') {
    return 'No camera was found on this device. Enter the QR token manually.'
  }
  return 'Could not start the camera. Use HTTPS on mobile or enter the QR token manually.'
}

function QrScannerBody({
  onClose,
  onDetected,
}: {
  onClose: () => void
  onDetected: (token: string) => void
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const hasCamera =
    typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia)
  const [error, setError] = useState(
    hasCamera
      ? ''
      : 'Camera access is unavailable in this browser. Open over HTTPS or enter the QR token manually.',
  )
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (!hasCamera) return
    let active = true
    let frameId = 0
    let stream: MediaStream | null = null

    const stopAll = () => {
      if (frameId) cancelAnimationFrame(frameId)
      stream?.getTracks().forEach((t) => t.stop())
      stream = null
    }

    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        })
        if (!active) {
          stopAll()
          return
        }
        const video = videoRef.current
        if (!video) return
        video.srcObject = stream
        await video.play()
        if (!active) {
          stopAll()
          return
        }
        setReady(true)

        const scan = () => {
          if (!active) return
          const v = videoRef.current
          if (v && v.readyState >= HTMLMediaElement.HAVE_ENOUGH_DATA && v.videoWidth > 0) {
            const canvas = (canvasRef.current ??= document.createElement('canvas'))
            canvas.width = v.videoWidth
            canvas.height = v.videoHeight
            const ctx = canvas.getContext('2d', { willReadFrequently: true })
            if (ctx) {
              ctx.drawImage(v, 0, 0, canvas.width, canvas.height)
              const img = ctx.getImageData(0, 0, canvas.width, canvas.height)
              const code = jsQR(img.data, img.width, img.height, {
                inversionAttempts: 'dontInvert',
              })
              if (code?.data) {
                const token = extractQrToken(code.data)
                if (token) {
                  stopAll()
                  onDetected(token)
                  onClose()
                  return
                }
              }
            }
          }
          frameId = requestAnimationFrame(scan)
        }
        frameId = requestAnimationFrame(scan)
      } catch (err) {
        if (active) setError(cameraErrorMessage(err))
        stopAll()
      }
    })()

    return () => {
      active = false
      stopAll()
    }
  }, [hasCamera, onClose, onDetected])

  return (
    <div className="flex flex-col gap-3">
      {error ? (
        <p
          role="alert"
          className="rounded-control bg-danger-soft px-3 py-2 text-caption text-danger"
        >
          {error}
        </p>
      ) : (
        <div className="relative overflow-hidden rounded-control border border-line bg-black">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className="aspect-square w-full object-cover"
          />
          {!ready && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/70 text-white">
              <Camera size={24} aria-hidden="true" />
              <Text variant="caption" className="text-white">
                Starting camera…
              </Text>
            </div>
          )}
        </div>
      )}
      <Text variant="caption" tone="muted">
        Point your camera at the site attendance QR code. Your GPS location will be checked
        automatically.
      </Text>
      <div className="flex justify-end">
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </div>
  )
}

/**
 * Live camera QR scanner modal for mobile and desktop browsers. Stops the camera stream as soon as
 * a QR code is decoded or the modal closes.
 */
export default function QrScannerModal({
  open,
  onClose,
  onDetected,
}: {
  open: boolean
  onClose: () => void
  onDetected: (token: string) => void
}) {
  return (
    <Modal open={open} onClose={onClose} title="Scan site QR code">
      {open ? <QrScannerBody onClose={onClose} onDetected={onDetected} /> : null}
    </Modal>
  )
}
