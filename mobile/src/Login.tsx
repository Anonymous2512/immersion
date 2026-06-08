import { useEffect, useState } from 'react'
import { Image, KeyboardAvoidingView, ScrollView, StyleSheet, Text, TextInput, type TextInputProps, View } from 'react-native'
import { savedServer, signIn, type Session } from './api'
import { Body, Button, color, Heading, Problem } from './ui'

const DEFAULT_SERVER = process.env.EXPO_PUBLIC_API_URL ?? ''

export function Login({ notice, onDone }: { notice: string; onDone: (session: Session) => void }) {
  const [server, setServer] = useState(DEFAULT_SERVER)
  const [editServer, setEditServer] = useState(!DEFAULT_SERVER)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(notice)
  const [busy, setBusy] = useState(false)
  useEffect(() => { savedServer().then((saved) => saved && setServer(saved)) }, [])

  async function submit() {
    setBusy(true)
    setError('')
    try {
      onDone(await signIn(server, email, password))
    } catch (e) {
      setError((e as Error).message)
      setBusy(false)
    }
  }
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <View style={styles.brand}><Image source={require('../assets/bits-wilp-logo.png')} style={styles.logo} accessibilityLabel="BITS Pilani, Work Integrated Learning Programmes" /></View>
        <Body>Penetration Testing Centre (PTC)</Body>
        <Heading style={{ fontSize: 36, marginTop: -8 }}>Lunch scanner</Heading>
        {editServer && <Field label="Website address" value={server} onChangeText={setServer} placeholder="https://your-site.vercel.app" keyboardType="url" autoCapitalize="none" autoCorrect={false} />}
        <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" />
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoComplete="password" onSubmitEditing={submit} />
        <Problem>{error}</Problem>
        <Button onPress={submit} disabled={busy || !server || !email || !password}>{busy ? 'Signing in…' : 'Sign in'}</Button>
        {!editServer && <Button quiet onPress={() => setEditServer(true)}>Change website address</Button>}
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

function Field({ label, ...props }: TextInputProps & { label: string }) {
  return <><Text style={styles.label}>{label}</Text><TextInput accessibilityLabel={label} placeholderTextColor={color.soft} {...props} style={styles.input} /></>
}

const styles = StyleSheet.create({
  page: { padding: 24, gap: 12, flexGrow: 1, justifyContent: 'center' },
  brand: { backgroundColor: color.ink, borderRadius: 6, padding: 16, alignItems: 'center' },
  logo: { width: 234, height: 90 },
  label: { fontSize: 16, fontWeight: '600', color: color.ink, marginTop: 6, marginBottom: -6 },
  input: { minHeight: 52, borderWidth: 1, borderColor: color.soft, borderRadius: 6, paddingHorizontal: 14, fontSize: 18, color: color.ink, backgroundColor: color.white },
})
