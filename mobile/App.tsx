import { StatusBar } from 'expo-status-bar'
import { useEffect, useMemo, useState } from 'react'
import { BackHandler, Pressable, StatusBar as Bar, StyleSheet, Text, View } from 'react-native'
import { client, savedSession, signOut, type Client, type Event, type Session } from './src/api'
import { Events } from './src/Events'
import { History } from './src/History'
import { Login } from './src/Login'
import { Scanner } from './src/Scanner'
import { Stats } from './src/Stats'
import { Button, color, Heading } from './src/ui'

export default function App() {
  const [session, setSession] = useState<Session | null>()
  const [event, setEvent] = useState<Event | null>(null)
  const [notice, setNotice] = useState('')
  const api = useMemo(() => session && client(session), [session])
  useEffect(() => { savedSession().then(setSession) }, [])

  function leave(message = '') {
    if (session) signOut(session)
    setNotice(message)
    setEvent(null)
    setSession(null)
  }
  const onSignedOut = () => leave('Please sign in again.')

  return (
    <View style={styles.screen}>
      <StatusBar style="dark" />
      {session === null && <Login notice={notice} onDone={setSession} />}
      {session && api && !event && <Events api={api} name={session.name} onPick={setEvent} onSignOut={() => leave()} onSignedOut={onSignedOut} />}
      {api && event && <EventScreen api={api} event={event} onBack={() => setEvent(null)} onSignedOut={onSignedOut} />}
    </View>
  )
}

const TABS = ['Scan', 'Statistics', 'History'] as const

function EventScreen({ api, event, onBack, onSignedOut }: { api: Client; event: Event; onBack: () => void; onSignedOut: () => void }) {
  const [tab, setTab] = useState<(typeof TABS)[number]>('Scan')
  useEffect(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (tab === 'Scan') onBack()
      else setTab('Scan')
      return true
    })
    return () => back.remove()
  }, [tab, onBack])
  return (
    <>
      <View style={styles.header}>
        <Heading numberOfLines={1} style={{ fontSize: 22, flex: 1 }}>{event.name}</Heading>
        <Button quiet onPress={onBack}>Events</Button>
      </View>
      <View style={{ flex: 1 }}>
        {tab === 'Scan' && <Scanner api={api} eventId={event.id} onSignedOut={onSignedOut} />}
        {tab === 'Statistics' && <Stats api={api} event={event} onSignedOut={onSignedOut} />}
        {tab === 'History' && <History api={api} eventId={event.id} onSignedOut={onSignedOut} />}
      </View>
      <View style={styles.tabs}>
        {TABS.map((name) => (
          <Pressable key={name} accessibilityRole="tab" accessibilityState={{ selected: tab === name }} onPress={() => setTab(name)} style={[styles.tab, tab === name && styles.selected]}>
            <Text style={styles.tabText}>{name}</Text>
          </Pressable>
        ))}
      </View>
    </>
  )
}

const styles = StyleSheet.create({
  // Android draws the app behind its bars. 48 is the height of the tallest (three-button) navigation bar.
  screen: { flex: 1, backgroundColor: color.white, paddingTop: Bar.currentHeight, paddingBottom: 48 },
  header: { flexDirection: 'row', alignItems: 'center', paddingLeft: 20 },
  tabs: { flexDirection: 'row' },
  tab: { flex: 1, minHeight: 60, alignItems: 'center', justifyContent: 'center' },
  selected: { backgroundColor: color.turmeric },
  tabText: { fontSize: 17, fontWeight: '700', color: color.ink },
})
