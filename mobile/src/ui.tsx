import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Pressable, StyleSheet, Text, type TextProps, type ViewStyle } from 'react-native'
import { ApiError } from './api'

export const color = { turmeric: '#ffc42e', ink: '#25215e', action: '#2f2b85', good: '#0a6b45', steel: '#eff1f8', line: '#d2d6e6', soft: '#555978', red: '#a82315', white: '#fff' }

export const Heading = (props: TextProps) => <Text accessibilityRole="header" {...props} style={[styles.heading, props.style]} />
export const Body = (props: TextProps) => <Text {...props} style={[styles.body, props.style]} />
export const Problem = ({ children }: { children?: string }) => (children ? <Text accessibilityLiveRegion="polite" style={styles.problem}>{children}</Text> : null)

type ButtonProps = { onPress: () => void; children: ReactNode; quiet?: boolean; disabled?: boolean; style?: ViewStyle }
export function Button({ onPress, children, quiet, disabled, style }: ButtonProps) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.button, quiet && styles.quiet, (pressed || disabled) && { opacity: 0.6 }, style]}>
      <Text style={[styles.buttonText, quiet && { color: color.ink }]}>{children}</Text>
    </Pressable>
  )
}

/** Loads data now, again every `seconds`, and on demand. A failed refresh keeps the last good data on screen. */
export function useLive<T>(load: () => Promise<T>, onSignedOut: () => void, seconds = 0) {
  const [data, setData] = useState<T>()
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const latest = useRef({ load, onSignedOut })
  latest.current = { load, onSignedOut }

  const refresh = useCallback(async () => {
    try {
      setData(await latest.current.load())
      setError('')
    } catch (e) {
      if ((e as ApiError).status === 401) latest.current.onSignedOut()
      setError((e as Error).message)
    }
    setLoading(false)
  }, [])
  useEffect(() => {
    refresh()
    if (!seconds) return
    const timer = setInterval(refresh, seconds * 1000)
    return () => clearInterval(timer)
  }, [refresh, seconds])
  return { data, error, loading, refresh: () => { setLoading(true); refresh() } }
}

const styles = StyleSheet.create({
  heading: { fontFamily: 'sans-serif-condensed', fontWeight: '700', fontSize: 30, color: color.ink },
  body: { fontSize: 16, lineHeight: 23, color: color.ink },
  problem: { fontSize: 16, lineHeight: 22, color: color.red, fontWeight: '600' },
  button: { minHeight: 52, paddingHorizontal: 20, borderRadius: 6, backgroundColor: color.action, alignItems: 'center', justifyContent: 'center' },
  quiet: { backgroundColor: 'transparent' },
  buttonText: { color: color.white, fontSize: 18, fontWeight: '700' },
})
