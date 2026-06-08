import { FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native'
import type { Client, Event } from './api'
import { Body, Button, color, Heading, Problem, useLive } from './ui'

const LABEL = { open: 'Open now', upcoming: 'Upcoming', ended: 'Ended' }

export function Events({ api, name, onPick, onSignOut, onSignedOut }: { api: Client; name: string; onPick: (event: Event) => void; onSignOut: () => void; onSignedOut: () => void }) {
  const { data, error, loading, refresh } = useLive(api.events, onSignedOut)
  const openFirst = data && [...data].sort((a, b) => Number(b.active && b.phase === 'open') - Number(a.active && a.phase === 'open'))
  return (
    <FlatList
      data={openFirst} keyExtractor={(event) => event.id} contentContainerStyle={{ padding: 20, gap: 12 }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} />}
      ListHeaderComponent={<><Heading>Choose an event</Heading><Problem>{error}</Problem></>}
      ListEmptyComponent={loading || error ? undefined : <Body>No events yet. Create one in the web dashboard, then pull down to refresh.</Body>}
      ListFooterComponent={<Button quiet onPress={onSignOut}>{`Sign out ${name}`}</Button>}
      renderItem={({ item }) => (
        <Pressable accessibilityRole="button" onPress={() => onPick(item)} style={({ pressed }) => [styles.event, item.active && item.phase === 'open' && styles.open, pressed && { opacity: 0.7 }]}>
          <Heading style={{ fontSize: 23 }}>{item.name}</Heading>
          <View style={styles.row}><Body>{item.active ? LABEL[item.phase] : 'Turned off'}, {item.event_date}</Body><Body>{item.redeemed} of {item.total}</Body></View>
        </Pressable>
      )}
    />
  )
}

const styles = StyleSheet.create({
  event: { padding: 18, borderRadius: 6, backgroundColor: color.steel, gap: 6 },
  open: { backgroundColor: color.turmeric },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
})
