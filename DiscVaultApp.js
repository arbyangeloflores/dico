/**
 * DiscVault - CD Borrowing & Return Manager
 * React Native App
 *
 * Dependencies:
 *   npm install @react-native-async-storage/async-storage
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  TextInput, Modal, Alert, StatusBar, SafeAreaView,
  FlatList, Platform,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

// ─── Constants ───────────────────────────────────────────────────────────────
const PENALTY_RATE   = 2;    // PHP per day overdue
const BORROW_DAYS    = 7;    // loan period in days
const STORAGE_KEY    = 'disc_vault_v1';

const DEFAULT_CDS = [
  { id: 1, title: 'Thriller',              artist: 'Michael Jackson', totalCopies: 3, availableCopies: 3 },
  { id: 2, title: 'Abbey Road',            artist: 'The Beatles',     totalCopies: 2, availableCopies: 2 },
  { id: 3, title: 'Dark Side of the Moon', artist: 'Pink Floyd',      totalCopies: 4, availableCopies: 4 },
  { id: 4, title: 'Purple Rain',           artist: 'Prince',          totalCopies: 2, availableCopies: 2 },
  { id: 5, title: 'Back in Black',         artist: 'AC/DC',           totalCopies: 3, availableCopies: 3 },
  { id: 6, title: '21',                    artist: 'Adele',           totalCopies: 2, availableCopies: 2 },
  { id: 7, title: 'The Eminem Show',       artist: 'Eminem',          totalCopies: 2, availableCopies: 2 },
];

// ─── Helpers ─────────────────────────────────────────────────────────────────
function calcPenalty(dueDateStr) {
  const now  = new Date();
  const due  = new Date(dueDateStr);
  const diff = now - due;
  if (diff <= 0) return 0;
  return Math.ceil(diff / (1000 * 60 * 60 * 24)) * PENALTY_RATE;
}

function fmtDate(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });
}

function daysOverdue(dueDateStr) {
  const diff = new Date() - new Date(dueDateStr);
  if (diff <= 0) return 0;
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

// ─── Colours / Theme ─────────────────────────────────────────────────────────
const C = {
  bg:          '#1a1612',
  surface:     '#252018',
  card:        '#2e2820',
  amber:       '#d4891a',
  amberLight:  '#f5b041',
  amberDim:    '#7a4f0d',
  text:        '#f0e6d3',
  textMuted:   '#9e8e78',
  textDim:     '#5a4f42',
  danger:      '#c0392b',
  dangerLight: '#ff6b6b',
  dangerBg:    '#2e0d0d',
  success:     '#27ae60',
  successBg:   '#0d2e1a',
  border:      '#3a3228',
};

// ─── App Root ─────────────────────────────────────────────────────────────────
export default function App() {
  const [cds,               setCds]               = useState(DEFAULT_CDS);
  const [borrowed,          setBorrowed]           = useState([]);
  const [totalIncome,       setTotalIncome]        = useState(0);
  const [totalBorrowedCount,setTotalBorrowedCount] = useState(0);
  const [activeTab,         setActiveTab]          = useState('home');
  const [loaded,            setLoaded]             = useState(false);

  // ── Persistence ────────────────────────────────────────────────────────────
  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          const saved = JSON.parse(raw);
          if (saved.cds)               setCds(saved.cds);
          if (saved.borrowed)          setBorrowed(saved.borrowed);
          if (saved.totalIncome)       setTotalIncome(saved.totalIncome);
          if (saved.totalBorrowedCount) setTotalBorrowedCount(saved.totalBorrowedCount);
        }
      } catch (_) {}
      setLoaded(true);
    })();
  }, []);

  const save = useCallback(async (nextCds, nextBorrowed, nextIncome, nextCount) => {
    try {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({
        cds:               nextCds,
        borrowed:          nextBorrowed,
        totalIncome:       nextIncome,
        totalBorrowedCount: nextCount,
      }));
    } catch (_) {}
  }, []);

  // ── Borrow ─────────────────────────────────────────────────────────────────
  const borrowCD = useCallback((cdId, borrowerName) => {
    const cd = cds.find(c => c.id === cdId);
    if (!cd || cd.availableCopies <= 0) return false;

    const now = new Date();
    const due = new Date(now.getTime() + BORROW_DAYS * 24 * 60 * 60 * 1000);

    const nextCds      = cds.map(c => c.id === cdId ? { ...c, availableCopies: c.availableCopies - 1 } : c);
    const nextBorrowed = [...borrowed, {
      id:           Date.now(),
      cdId,
      borrowerName,
      borrowDate:   now.toISOString(),
      dueDate:      due.toISOString(),
    }];
    const nextCount = totalBorrowedCount + 1;

    setCds(nextCds);
    setBorrowed(nextBorrowed);
    setTotalBorrowedCount(nextCount);
    save(nextCds, nextBorrowed, totalIncome, nextCount);
    return true;
  }, [cds, borrowed, totalIncome, totalBorrowedCount, save]);

  // ── Return ─────────────────────────────────────────────────────────────────
  const returnCD = useCallback((borrowId) => {
    const record = borrowed.find(b => b.id === borrowId);
    if (!record) return;

    const penalty      = calcPenalty(record.dueDate);
    const nextCds      = cds.map(c => c.id === record.cdId ? { ...c, availableCopies: c.availableCopies + 1 } : c);
    const nextBorrowed = borrowed.filter(b => b.id !== borrowId);
    const nextIncome   = totalIncome + penalty;

    setCds(nextCds);
    setBorrowed(nextBorrowed);
    setTotalIncome(nextIncome);
    save(nextCds, nextBorrowed, nextIncome, totalBorrowedCount);
  }, [cds, borrowed, totalIncome, totalBorrowedCount, save]);

  if (!loaded) {
    return (
      <View style={[styles.flex1, styles.center, { backgroundColor: C.bg }]}>
        <Text style={{ color: C.amberLight, fontSize: 16 }}>Loading Disc Vault…</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar barStyle="light-content" backgroundColor={C.surface} />

      {/* ── Header ── */}
      <View style={styles.topBar}>
        <Text style={styles.appTitle}>● Disc Vault</Text>
        <Text style={styles.appSubtitle}>CD LIBRARY MANAGER</Text>
      </View>

      {/* ── Screens ── */}
      <View style={styles.flex1}>
        {activeTab === 'home'   && <HomeScreen   cds={cds} borrowed={borrowed} totalIncome={totalIncome} totalBorrowedCount={totalBorrowedCount} />}
        {activeTab === 'borrow' && <BorrowScreen cds={cds} borrowCD={borrowCD} />}
        {activeTab === 'return' && <ReturnScreen cds={cds} borrowed={borrowed} returnCD={returnCD} />}
      </View>

      {/* ── Bottom Nav ── */}
      <View style={styles.nav}>
        {[
          { key: 'home',   label: 'HOME',   icon: '●' },
          { key: 'borrow', label: 'BORROW', icon: '⊕' },
          { key: 'return', label: 'RETURN', icon: '⊖' },
        ].map(tab => (
          <TouchableOpacity
            key={tab.key}
            style={styles.navBtn}
            onPress={() => setActiveTab(tab.key)}
          >
            <Text style={[styles.navIcon, activeTab === tab.key && styles.navActive]}>
              {tab.icon}
            </Text>
            <Text style={[styles.navLabel, activeTab === tab.key && styles.navActive]}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </SafeAreaView>
  );
}

// ─── Home Screen ──────────────────────────────────────────────────────────────
function HomeScreen({ cds, borrowed, totalIncome, totalBorrowedCount }) {
  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ paddingBottom: 24 }}>
      {/* Stats */}
      <View style={styles.statRow}>
        <View style={styles.statCard}>
          <View style={styles.statAccent} />
          <Text style={styles.statLabel}>Total Income</Text>
          <Text style={styles.statValue}>₱{totalIncome.toFixed(2)}</Text>
          <Text style={styles.statSub}>from penalties</Text>
        </View>
        <View style={styles.statCard}>
          <View style={styles.statAccent} />
          <Text style={styles.statLabel}>All-Time Borrowed</Text>
          <Text style={styles.statValue}>{totalBorrowedCount}</Text>
          <Text style={styles.statSub}>CDs lent out</Text>
        </View>
      </View>

      {/* Available CDs */}
      <SectionHeader title="Available CDs" count={cds.length} />
      {cds.map(cd => (
        <View key={cd.id} style={styles.cdCard}>
          <View style={styles.cdDisc}>
            <View style={styles.cdDiscInner} />
          </View>
          <View style={styles.cdInfo}>
            <Text style={styles.cdTitle}>{cd.title}</Text>
            <Text style={styles.cdArtist}>{cd.artist}</Text>
          </View>
          <View style={styles.cdCopies}>
            {cd.availableCopies > 0 ? (
              <>
                <Text style={styles.copiesNum}>{cd.availableCopies}</Text>
                <Text style={styles.copiesOf}>of {cd.totalCopies}</Text>
              </>
            ) : (
              <Text style={styles.copiesNone}>NONE</Text>
            )}
          </View>
        </View>
      ))}

      {/* Borrowed CDs */}
      <SectionHeader title="Borrowed CDs" count={borrowed.length} style={{ marginTop: 8 }} />
      {borrowed.length === 0 ? (
        <EmptyMsg text="No CDs currently borrowed" />
      ) : borrowed.map(b => {
        const cd      = cds.find(c => c.id === b.cdId);
        const penalty = calcPenalty(b.dueDate);
        const over    = penalty > 0;
        return (
          <View key={b.id} style={[styles.borrowCard, over && styles.borrowCardOverdue]}>
            <View style={styles.borrowTop}>
              <View style={{ flex: 1 }}>
                <Text style={styles.borrowTitle}>{cd ? cd.title : 'Unknown'}</Text>
                <Text style={styles.borrowBorrower}>▲ {b.borrowerName}</Text>
              </View>
              {over && (
                <View style={styles.penaltyBadge}>
                  <Text style={styles.penaltyBadgeText}>₱{penalty.toFixed(2)}</Text>
                </View>
              )}
            </View>
            <View style={styles.borrowDates}>
              <Text style={styles.dateItem}><Text style={styles.dateLbl}>Borrowed: </Text>{fmtDate(b.borrowDate)}</Text>
              <Text style={styles.dateItem}><Text style={styles.dateLbl}>Due: </Text>{fmtDate(b.dueDate)}</Text>
            </View>
            {over && (
              <Text style={styles.overdueTag}>● {daysOverdue(b.dueDate)} day(s) overdue</Text>
            )}
          </View>
        );
      })}
    </ScrollView>
  );
}

// ─── Borrow Screen ────────────────────────────────────────────────────────────
function BorrowScreen({ cds, borrowCD }) {
  const [selectedId,   setSelectedId]   = useState(null);
  const [borrowerName, setBorrowerName] = useState('');
  const [alertMsg,     setAlertMsg]     = useState(null); // { type, text }

  const showAlert = (type, text) => {
    setAlertMsg({ type, text });
    setTimeout(() => setAlertMsg(null), 4000);
  };

  const handleBorrow = () => {
    if (!selectedId)       { showAlert('error', 'Please select a CD.'); return; }
    if (!borrowerName.trim()) { showAlert('error', "Please enter the borrower's name."); return; }
    const cd = cds.find(c => c.id === selectedId);
    if (!cd || cd.availableCopies <= 0) { showAlert('error', 'CD not available.'); return; }

    const due = new Date(Date.now() + BORROW_DAYS * 24 * 60 * 60 * 1000);
    borrowCD(selectedId, borrowerName.trim());
    showAlert('success', `"${cd.title}" borrowed by ${borrowerName.trim()}. Due: ${fmtDate(due.toISOString())}`);
    setSelectedId(null);
    setBorrowerName('');
  };

  return (
    <ScrollView style={styles.screen} keyboardShouldPersistTaps="handled">
      {alertMsg && (
        <View style={[styles.alert, alertMsg.type === 'success' ? styles.alertSuccess : styles.alertError]}>
          <Text style={alertMsg.type === 'success' ? styles.alertSuccessText : styles.alertErrorText}>
            {alertMsg.text}
          </Text>
        </View>
      )}

      <Text style={styles.formLabel}>Select CD</Text>
      {cds.map(cd => {
        const avail    = cd.availableCopies > 0;
        const selected = selectedId === cd.id;
        return (
          <TouchableOpacity
            key={cd.id}
            style={[styles.cdPickRow, selected && styles.cdPickRowSelected, !avail && styles.cdPickRowDisabled]}
            onPress={() => avail && setSelectedId(cd.id)}
            activeOpacity={avail ? 0.7 : 1}
          >
            <View style={styles.cdPickLeft}>
              <Text style={[styles.cdPickTitle, !avail && { color: C.textDim }]}>{cd.title}</Text>
              <Text style={styles.cdPickArtist}>{cd.artist}</Text>
            </View>
            <View style={[styles.cdPickBadge, avail ? styles.cdPickBadgeAvail : styles.cdPickBadgeNone]}>
              <Text style={[styles.cdPickBadgeText, avail ? { color: C.success } : { color: C.dangerLight }]}>
                {avail ? `${cd.availableCopies} avail.` : 'NONE'}
              </Text>
            </View>
          </TouchableOpacity>
        );
      })}

      <Text style={[styles.formLabel, { marginTop: 20 }]}>Borrower Name</Text>
      <TextInput
        style={styles.formInput}
        placeholder="Enter full name"
        placeholderTextColor={C.textDim}
        value={borrowerName}
        onChangeText={setBorrowerName}
      />

      <View style={styles.infoBox}>
        <Text style={styles.infoText}>● Loan period: <Text style={{ color: C.amberLight }}>{BORROW_DAYS} days</Text></Text>
        <Text style={[styles.infoText, { marginTop: 4 }]}>● Overdue penalty: <Text style={{ color: C.dangerLight }}>₱{PENALTY_RATE}/day</Text></Text>
      </View>

      <TouchableOpacity style={styles.btnPrimary} onPress={handleBorrow}>
        <Text style={styles.btnPrimaryText}>Borrow CD</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

// ─── Return Screen ────────────────────────────────────────────────────────────
function ReturnScreen({ cds, borrowed, returnCD }) {
  const [modalRecord, setModalRecord] = useState(null);

  const handleConfirmReturn = () => {
    if (!modalRecord) return;
    returnCD(modalRecord.id);
    setModalRecord(null);
  };

  if (borrowed.length === 0) {
    return (
      <View style={[styles.screen, styles.center]}>
        <EmptyMsg text="No CDs are currently borrowed" />
      </View>
    );
  }

  return (
    <View style={styles.flex1}>
      <FlatList
        data={borrowed}
        keyExtractor={item => String(item.id)}
        contentContainerStyle={{ padding: 16, paddingBottom: 24 }}
        ListHeaderComponent={
          <Text style={[styles.infoText, { marginBottom: 14 }]}>
            Tap "Return" to process a return. Penalty: ₱{PENALTY_RATE}/day overdue.
          </Text>
        }
        renderItem={({ item: b }) => {
          const cd      = cds.find(c => c.id === b.cdId);
          const penalty = calcPenalty(b.dueDate);
          const over    = penalty > 0;
          return (
            <View style={[styles.returnCard, over && styles.returnCardOverdue]}>
              <View style={styles.returnHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.returnTitle}>{cd ? cd.title : 'Unknown'}</Text>
                  <Text style={styles.borrowBorrower}>▲ {b.borrowerName}</Text>
                </View>
                {over ? (
                  <View style={{ alignItems: 'flex-end' }}>
                    <Text style={styles.overdueTag}>OVERDUE {daysOverdue(b.dueDate)}d</Text>
                    <Text style={styles.penaltyLarge}>₱{penalty.toFixed(2)}</Text>
                  </View>
                ) : (
                  <Text style={{ color: C.success, fontSize: 12, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' }}>✓ On time</Text>
                )}
              </View>
              <View style={[styles.borrowDates, { marginTop: 8 }]}>
                <Text style={styles.dateItem}><Text style={styles.dateLbl}>Borrowed: </Text>{fmtDate(b.borrowDate)}</Text>
                <Text style={styles.dateItem}><Text style={styles.dateLbl}>Due: </Text>{fmtDate(b.dueDate)}</Text>
              </View>
              <TouchableOpacity style={styles.btnReturn} onPress={() => setModalRecord(b)}>
                <Text style={styles.btnReturnText}>
                  {over ? `Return & Collect ₱${penalty.toFixed(2)}` : 'Return CD'}
                </Text>
              </TouchableOpacity>
            </View>
          );
        }}
      />

      {/* Confirmation Modal */}
      <Modal
        visible={!!modalRecord}
        transparent
        animationType="fade"
        onRequestClose={() => setModalRecord(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modal}>
            {modalRecord && (() => {
              const cd      = cds.find(c => c.id === modalRecord.cdId);
              const penalty = calcPenalty(modalRecord.dueDate);
              const over    = penalty > 0;
              const days    = daysOverdue(modalRecord.dueDate);
              return (
                <>
                  <Text style={styles.modalTitle}>Return CD</Text>
                  <Text style={styles.modalRow}><Text style={{ color: C.text }}>CD: </Text>{cd ? cd.title : 'Unknown'}</Text>
                  <Text style={styles.modalRow}><Text style={{ color: C.text }}>Borrower: </Text>{modalRecord.borrowerName}</Text>
                  <Text style={styles.modalRow}><Text style={{ color: C.text }}>Due: </Text>{fmtDate(modalRecord.dueDate)}</Text>
                  {over ? (
                    <>
                      <Text style={[styles.modalRow, { color: C.dangerLight, marginTop: 8 }]}>● {days} day(s) overdue</Text>
                      <Text style={styles.modalPenalty}>₱{penalty.toFixed(2)}</Text>
                      <Text style={styles.modalPenaltySub}>{days} days × ₱{PENALTY_RATE}/day</Text>
                    </>
                  ) : (
                    <Text style={{ color: C.success, fontSize: 15, marginTop: 14, marginBottom: 4, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' }}>
                      ✓ Returned on time — No penalty
                    </Text>
                  )}
                  <View style={styles.modalBtns}>
                    <TouchableOpacity style={[styles.modalBtn, styles.modalBtnCancel]} onPress={() => setModalRecord(null)}>
                      <Text style={{ color: C.textMuted, fontSize: 14 }}>Cancel</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[styles.modalBtn, styles.modalBtnConfirm]} onPress={handleConfirmReturn}>
                      <Text style={{ color: '#fff', fontSize: 14, fontWeight: '600' }}>Confirm Return</Text>
                    </TouchableOpacity>
                  </View>
                </>
              );
            })()}
          </View>
        </View>
      </Modal>
    </View>
  );
}

// ─── Shared Sub-components ────────────────────────────────────────────────────
function SectionHeader({ title, count, style }) {
  return (
    <View style={[styles.sectionHeader, style]}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.sectionBadge}>
        <Text style={styles.sectionBadgeText}>{count}</Text>
      </View>
    </View>
  );
}

function EmptyMsg({ text }) {
  return (
    <View style={styles.emptyMsg}>
      <Text style={styles.emptyIcon}>○</Text>
      <Text style={styles.emptyText}>{text}</Text>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  flex1:         { flex: 1 },
  center:        { justifyContent: 'center', alignItems: 'center' },
  safeArea:      { flex: 1, backgroundColor: C.bg },
  screen:        { flex: 1, backgroundColor: C.bg, paddingHorizontal: 16, paddingTop: 16 },

  // Top Bar
  topBar:        { backgroundColor: C.surface, borderBottomWidth: 1, borderBottomColor: C.border, paddingHorizontal: 20, paddingVertical: 12 },
  appTitle:      { fontSize: 18, color: C.amberLight, fontStyle: 'italic', fontWeight: '600' },
  appSubtitle:   { fontSize: 10, color: C.textMuted, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace', marginTop: 2, letterSpacing: 1 },

  // Nav
  nav:           { flexDirection: 'row', backgroundColor: C.surface, borderTopWidth: 1, borderTopColor: C.border },
  navBtn:        { flex: 1, alignItems: 'center', paddingVertical: 12 },
  navIcon:       { fontSize: 20, color: C.textDim },
  navLabel:      { fontSize: 9, color: C.textDim, letterSpacing: 0.5, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace', marginTop: 2 },
  navActive:     { color: C.amber },

  // Stats
  statRow:       { flexDirection: 'row', gap: 10, marginBottom: 18 },
  statCard:      { flex: 1, backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: 10, padding: 14, overflow: 'hidden' },
  statAccent:    { position: 'absolute', top: 0, left: 0, right: 0, height: 3, backgroundColor: C.amberDim },
  statLabel:     { fontSize: 10, color: C.textMuted, letterSpacing: 1, textTransform: 'uppercase', fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace', marginBottom: 6, marginTop: 6 },
  statValue:     { fontSize: 26, color: C.amberLight, fontWeight: 'bold' },
  statSub:       { fontSize: 11, color: C.textMuted, marginTop: 2 },

  // Section Header
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 },
  sectionTitle:  { fontSize: 11, letterSpacing: 1.5, textTransform: 'uppercase', color: C.textMuted, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' },
  sectionBadge:  { backgroundColor: C.amberDim, borderRadius: 10, paddingHorizontal: 7, paddingVertical: 2 },
  sectionBadgeText: { fontSize: 11, color: C.amberLight, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' },

  // CD Card (Available)
  cdCard:        { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: 10, padding: 14, marginBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 12 },
  cdDisc:        { width: 44, height: 44, borderRadius: 22, backgroundColor: C.surface, borderWidth: 2, borderColor: C.amberDim, alignItems: 'center', justifyContent: 'center' },
  cdDiscInner:   { width: 10, height: 10, borderRadius: 5, backgroundColor: C.amber, opacity: 0.7 },
  cdInfo:        { flex: 1 },
  cdTitle:       { fontSize: 15, color: C.text, fontStyle: 'italic' },
  cdArtist:      { fontSize: 12, color: C.textMuted, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace', marginTop: 2 },
  cdCopies:      { alignItems: 'center' },
  copiesNum:     { fontSize: 22, color: C.amberLight, fontWeight: 'bold', lineHeight: 26 },
  copiesOf:      { fontSize: 9, color: C.textDim, textTransform: 'uppercase', letterSpacing: 0.5, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' },
  copiesNone:    { fontSize: 11, color: C.danger, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' },

  // Borrow Card (Borrowed list)
  borrowCard:       { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderLeftWidth: 3, borderLeftColor: C.amber, borderRadius: 10, padding: 14, marginBottom: 10 },
  borrowCardOverdue:{ borderLeftColor: C.danger },
  borrowTop:        { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 },
  borrowTitle:      { fontSize: 15, color: C.text, fontStyle: 'italic' },
  borrowBorrower:   { fontSize: 12, color: C.amberLight, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace', marginTop: 2 },
  penaltyBadge:     { backgroundColor: '#4a0f0f', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  penaltyBadgeText: { color: C.dangerLight, fontSize: 12, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace', fontWeight: 'bold' },
  borrowDates:      { flexDirection: 'row', gap: 16 },
  dateItem:         { fontSize: 11, color: C.textMuted, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' },
  dateLbl:          { color: C.textDim },
  overdueTag:       { fontSize: 11, color: C.dangerLight, marginTop: 6, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' },

  // Return Card
  returnCard:        { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: 10, padding: 14, marginBottom: 10 },
  returnCardOverdue: { borderColor: 'rgba(192,57,43,0.4)' },
  returnHeader:      { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  returnTitle:       { fontSize: 15, color: C.text, fontStyle: 'italic' },
  penaltyLarge:      { fontSize: 16, color: C.dangerLight, fontWeight: 'bold', fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' },
  btnReturn:         { marginTop: 10, borderWidth: 1, borderColor: C.success, borderRadius: 8, paddingVertical: 10, alignItems: 'center' },
  btnReturnText:     { color: '#2ecc71', fontSize: 13, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' },

  // Borrow Form
  formLabel:     { fontSize: 11, color: C.textMuted, textTransform: 'uppercase', letterSpacing: 1, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace', marginBottom: 8 },
  cdPickRow:     { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: 8, padding: 12, marginBottom: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  cdPickRowSelected: { borderColor: C.amber, backgroundColor: '#2a2010' },
  cdPickRowDisabled: { opacity: 0.5 },
  cdPickLeft:    { flex: 1 },
  cdPickTitle:   { fontSize: 14, color: C.text, fontStyle: 'italic' },
  cdPickArtist:  { fontSize: 11, color: C.textMuted, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace', marginTop: 2 },
  cdPickBadge:   { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  cdPickBadgeAvail: { backgroundColor: C.successBg },
  cdPickBadgeNone:  { backgroundColor: C.dangerBg },
  cdPickBadgeText:  { fontSize: 11, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' },
  formInput:     { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: 8, padding: 12, color: C.text, fontSize: 14, marginBottom: 4 },
  infoBox:       { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: 8, padding: 12, marginTop: 16, marginBottom: 20 },
  infoText:      { fontSize: 12, color: C.textMuted, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' },
  btnPrimary:    { backgroundColor: C.amber, borderRadius: 10, paddingVertical: 14, alignItems: 'center', marginBottom: 24 },
  btnPrimaryText:{ fontSize: 15, color: '#1a0f00', fontStyle: 'italic', fontWeight: 'bold', letterSpacing: 0.5 },

  // Alert
  alert:         { borderRadius: 8, padding: 12, marginBottom: 14 },
  alertSuccess:  { backgroundColor: C.successBg, borderWidth: 1, borderColor: C.success },
  alertError:    { backgroundColor: C.dangerBg, borderWidth: 1, borderColor: C.danger },
  alertSuccessText: { color: '#2ecc71', fontSize: 13, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' },
  alertErrorText:   { color: C.dangerLight, fontSize: 13, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace' },

  // Modal
  modalOverlay:  { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modal:         { backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, borderRadius: 14, padding: 24, width: '100%', maxWidth: 340 },
  modalTitle:    { fontSize: 17, color: C.amberLight, fontStyle: 'italic', marginBottom: 16 },
  modalRow:      { fontSize: 13, color: C.textMuted, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace', marginBottom: 4 },
  modalPenalty:  { fontSize: 28, color: C.dangerLight, fontWeight: 'bold', marginTop: 12 },
  modalPenaltySub: { fontSize: 11, color: C.textDim, fontFamily: Platform.OS === 'ios' ? 'Courier' : 'monospace', marginTop: 2, marginBottom: 4 },
  modalBtns:     { flexDirection: 'row', gap: 10, marginTop: 20 },
  modalBtn:      { flex: 1, paddingVertical: 11, borderRadius: 8, alignItems: 'center' },
  modalBtnCancel: { backgroundColor: C.card, borderWidth: 1, borderColor: C.border },
  modalBtnConfirm:{ backgroundColor: C.success },

  // Empty
  emptyMsg:      { alignItems: 'center', paddingVertical: 32 },
  emptyIcon:     { fontSize: 32, color: C.textDim, marginBottom: 8, opacity: 0.4 },
  emptyText:     { fontSize: 14, color: C.textDim, fontStyle: 'italic' },
});
