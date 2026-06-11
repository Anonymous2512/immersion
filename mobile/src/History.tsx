import { useState } from 'react'
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native'
import type { Client, ScanResult } from './api'
import { Body, Button, color, Problem, useLive } from './ui'

const RESULTS: Record<ScanResult, string> = {
  SUCCESS: 'Redeemed', ALREADY_USED: 'Already used', INVALID: 'Invalid coupon', EXPIRED: 'Expired', REVOKED: 'Revoked', EVENT_INACTIVE: 'Event inactive',
}

export function History({ api, eventId, onSignedOut }: { api: Client; eventId: string; onSignedOut: () => void }) {
  const { data, error, loading, refresh } = useLive(() => api.history(eventId), onSignedOut, 10)
  const [all, setAll] = useState(false)
  return (
    <FlatList
      data={data?.filter((scan) => all || scan.result === 'SUCCESS')} keyExtractor={(scan) => scan.id} contentContainerStyle={{ padding: 20 }}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={refresh} />}
      ListHeaderComponent={<><Button quiet onPress={() => setAll(!all)}>{all ? 'Show redeemed only' : 'Show rejected scans too'}</Button><Problem>{error}</Problem></>}
      ListEmptyComponent={loading || error ? undefined : <Body>No coupons redeemed yet.</Body>}
      renderItem={({ item }) => (
        <View style={styles.row}>
          <View style={{ flex: 1 }}>
            <Body style={{ fontWeight: '600' }}>{item.student_name ?? 'Unknown code'}</Body>
            <Body style={{ color: color.soft }}>{[item.student_id, `scanned by ${item.admin_name}`].filter(Boolean).join(', ')}</Body>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Body style={{ fontWeight: '600', color: item.result === 'SUCCESS' ? color.good : color.red }}>{RESULTS[item.result]}</Body>
            <Body>{new Date(item.created_at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}</Body>
          </View>
        </View>
      )}
    />
  )
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', gap: 12, borderBottomWidth: 1, borderColor: color.line, paddingVertical: 10 } })
