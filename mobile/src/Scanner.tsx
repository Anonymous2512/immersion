import { useAudioPlayer } from 'expo-audio'
import { CameraView, useCameraPermissions } from 'expo-camera'
import { randomUUID } from 'expo-crypto'
import { useKeepAwake } from 'expo-keep-awake'
import { useEffect, useRef, useState } from 'react'
import { Linking, Pressable, StyleSheet, Text, Vibration, View } from 'react-native'
import { ApiError, type Client, type Redemption, type ScanResult } from './api'
import { Body, Button, color, Heading } from './ui'

type Outcome = Omit<Redemption, 'result'> & { result: ScanResult | 'CONNECTION_ERROR' }

const TITLES: Record<Outcome['result'], string> = {
  SUCCESS: 'Coupon redeemed', ALREADY_USED: 'Already used', INVALID: 'Invalid coupon', EXPIRED: 'Expired', REVOKED: 'Revoked',
  EVENT_INACTIVE: 'Event inactive', CONNECTION_ERROR: 'Connection error',
}
const SUCCESS_MS = 1400
const REJECTED_MS = 3000
const SAME_CODE_MS = 1500

const clock = (iso?: string) => (iso ? new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '')

export function Scanner({ api, eventId, onSignedOut }: { api: Client; eventId: string; onSignedOut: () => void }) {
  useKeepAwake()
  const [permission, ask] = useCameraPermissions()
  const [torch, setTorch] = useState(false)
  const [checking, setChecking] = useState(false)
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const accepted = useAudioPlayer(require('../assets/accepted.wav'))
  const rejected = useAudioPlayer(require('../assets/rejected.wav'))

  // The camera reports the same code many times a second. Refs change at once, unlike state, so
  // `busy` lets exactly one report through, and `last` ignores a code until it has left the frame.
  const busy = useRef(false)
  const last = useRef({ token: '', seen: 0 })
  // Scans whose reply never arrived. Repeating one under the same ID tells us how it really ended.
  const unanswered = useRef(new Map<string, string>())

  useEffect(() => {
    if (!outcome || outcome.result === 'CONNECTION_ERROR') return
    const timer = setTimeout(next, outcome.result === 'SUCCESS' ? SUCCESS_MS : REJECTED_MS)
    return () => clearTimeout(timer)
  }, [outcome])

  function next() {
    last.current.seen = Date.now()
    busy.current = false
    setOutcome(null)
  }

  function onCode(token: string) {
    if (busy.current || !token) return
    const now = Date.now()
    const repeated = token === last.current.token && now - last.current.seen < SAME_CODE_MS
    last.current = { token, seen: now }
    if (!repeated) redeem(token)
  }

  async function redeem(token: string) {
    busy.current = true
    setChecking(true)
    setOutcome(null)
    const scanId = unanswered.current.get(token) ?? randomUUID()
    unanswered.current.set(token, scanId)
    let result: Outcome
    try {
      result = await api.redeem(eventId, token, scanId)
      unanswered.current.delete(token)
    } catch (e) {
      const { status, message } = e as ApiError
      if (status === 401) return onSignedOut()
      result = { result: 'CONNECTION_ERROR', message: status ? message : 'Not confirmed yet. Check the internet, then try again.' }
    }
    setChecking(false)
    setOutcome(result)
    const good = result.result === 'SUCCESS'
    Vibration.vibrate(good ? 80 : [0, 200, 100, 200])
    const sound = good ? accepted : rejected
    sound.seekTo(0).catch(() => {})
    sound.play()
  }

  if (!permission) return <View style={styles.fill} />
  if (!permission.granted) {
    return (
      <View style={styles.permission}>
        <Heading>Allow the camera</Heading>
        <Body>The camera is needed to scan students' coupons.</Body>
        <Button onPress={() => (permission.canAskAgain ? ask() : Linking.openSettings())}>{permission.canAskAgain ? 'Allow camera' : 'Open phone settings'}</Button>
      </View>
    )
  }
  return (
    <View style={styles.fill}>
      <CameraView style={StyleSheet.absoluteFill} facing="back" enableTorch={torch} barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={({ data }) => onCode(data)} />
      <View style={styles.overlay} pointerEvents="box-none">
        <Text style={styles.hint}>{checking ? 'Checking…' : 'Point at a lunch coupon'}</Text>
        <View style={[styles.frame, checking && { borderColor: color.white }]} pointerEvents="none" />
        <Pressable accessibilityRole="switch" accessibilityState={{ checked: torch }} onPress={() => setTorch(!torch)} style={[styles.torch, torch && { backgroundColor: color.turmeric }]}>
          <Text style={[styles.torchText, torch && { color: color.ink }]}>{torch ? 'Torch on' : 'Torch off'}</Text>
        </Pressable>
      </View>
      {outcome && <Verdict outcome={outcome} onNext={next} onRetry={() => redeem(last.current.token)} />}
    </View>
  )
}

function Verdict({ outcome, onNext, onRetry }: { outcome: Outcome; onNext: () => void; onRetry: () => void }) {
  const good = outcome.result === 'SUCCESS'
  const offline = outcome.result === 'CONNECTION_ERROR'
  const detail = outcome.message ?? (outcome.redeemedAt && !good ? `Redeemed at ${clock(outcome.redeemedAt)}${outcome.redeemedBy ? ` by ${outcome.redeemedBy}` : ''}` : '')
  const text = offline ? color.ink : color.white
  return (
    <Pressable accessibilityLiveRegion="assertive" onPress={offline ? undefined : onNext}
      style={[StyleSheet.absoluteFill, styles.verdict, { backgroundColor: good ? color.good : offline ? color.turmeric : color.red }]}>
      <Text style={[styles.mark, { color: text }]}>{good ? '✓' : offline ? '!' : '✕'}</Text>
      <Text style={[styles.title, { color: text }]}>{TITLES[outcome.result]}</Text>
      {outcome.student && <Text style={[styles.name, { color: text }]}>{outcome.student.name}</Text>}
      {!!detail && <Text style={[styles.detail, { color: text }]}>{detail}</Text>}
      {offline && <><Button onPress={onRetry} style={{ alignSelf: 'stretch', marginTop: 16 }}>Try again</Button><Button quiet onPress={onNext}>Back to scanner</Button></>}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: '#000' },
  permission: { flex: 1, padding: 24, gap: 16, justifyContent: 'center' },
  overlay: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: 28 },
  hint: { color: color.white, fontSize: 20, fontWeight: '700', backgroundColor: '#000a', paddingHorizontal: 16, paddingVertical: 8, borderRadius: 6, overflow: 'hidden' },
  frame: { width: '74%', aspectRatio: 1, borderWidth: 5, borderColor: color.turmeric, borderRadius: 18 },
  torch: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 22, borderRadius: 24, backgroundColor: '#000a' },
  torchText: { color: color.white, fontSize: 17, fontWeight: '700' },
  verdict: { alignItems: 'center', justifyContent: 'center', padding: 28, gap: 10 },
  mark: { fontSize: 110, lineHeight: 130, fontWeight: '700' },
  title: { fontFamily: 'sans-serif-condensed', fontSize: 42, fontWeight: '700', textAlign: 'center' },
  name: { fontSize: 28, fontWeight: '600', textAlign: 'center' },
  detail: { fontSize: 19, lineHeight: 26, textAlign: 'center' },
})
