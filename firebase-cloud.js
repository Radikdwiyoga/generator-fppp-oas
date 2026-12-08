import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.3.1/firebase-app.js';
import { getAuth, signInAnonymously, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/11.3.1/firebase-auth.js';
import {
  getFirestore,
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  orderBy,
  limit,
  serverTimestamp
} from 'https://www.gstatic.com/firebasejs/11.3.1/firebase-firestore.js';

const firebaseConfig = {
  apiKey: 'AIzaSyDw8jlmUZcJWLYC7pQxkWSFSYU_6SlWqS8',
  authDomain: 'fppp-osc-oas.firebaseapp.com',
  projectId: 'fppp-osc-oas',
  storageBucket: 'fppp-osc-oas.firebasestorage.app',
  messagingSenderId: '453797083071',
  appId: '1:453797083071:web:989a7af75846275112130a'
};

const COLLECTION_NAME = 'fppp_submissions';
const LOCAL_CACHE_KEY = 'konekta_dashboard_cache_v1';

const DOC_TYPE_LABELS = {
  prescreening: 'Form Prescreening FPPP',
  fppp_osc: 'Form FPPP (Verifikasi OSC)',
  fppp_pag: 'Form FPPP (Tanpa OSC)'
};

const ACTION_LABELS = {
  printed: 'Selesai Dicetak',
  pdf: 'Disimpan PDF',
  saved: 'Disimpan Cloud'
};

const PAYMENT_STATUS_META = {
  diproses: { label: 'Sedang Diproses', cls: 'status-diproses' },
  verifikasi_finance: { label: 'Verifikasi Finance', cls: 'status-verifikasi_finance' },
  terbayarkan: { label: '✓ Sudah Terbayarkan', cls: 'status-terbayarkan' },
  dikembalikan: { label: 'Dikembalikan / Revisi', cls: 'status-dikembalikan' }
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

let currentUser = null;
let authReadyPromise = null;
let unsubscribeSnapshot = null;
let records = loadLocalCache();
let editingFinanceRecordId = null;

// Track currently open cloud document ID per form tab so sequential Save PDF -> Print updates the same row
const activeCloudIds = {
  prescreening: null,
  fppp_osc: null,
  fppp_pag: null
};

function normalizeRecord(id, raw) {
  const validActions = ['saved', 'printed', 'pdf'];
  const validStatuses = ['diproses', 'verifikasi_finance', 'terbayarkan', 'dikembalikan'];
  return {
    id,
    docType: ['prescreening', 'fppp_osc', 'fppp_pag'].includes(raw.docType) ? raw.docType : 'prescreening',
    title: String(raw.title || 'Dokumen FPPP').slice(0, 200),
    nomor: String(raw.nomor || '').slice(0, 150),
    vendorName: String(raw.vendorName || '').slice(0, 200),
    invoiceNo: String(raw.invoiceNo || '').slice(0, 150),
    totalAmount: Number.isFinite(Number(raw.totalAmount)) ? Math.max(0, Number(raw.totalAmount)) : 0,
    payloadJson: String(raw.payloadJson || '{}'),
    lastAction: validActions.includes(raw.lastAction) ? raw.lastAction : 'saved',
    paymentStatus: validStatuses.includes(raw.paymentStatus) ? raw.paymentStatus : 'diproses',
    paidDate: String(raw.paidDate || '').slice(0, 40),
    paidBy: String(raw.paidBy || '').slice(0, 120),
    paymentNote: String(raw.paymentNote || '').slice(0, 300),
    authorUid: String(raw.authorUid || ''),
    createdAt: raw.createdAt || null,
    updatedAt: raw.updatedAt || null,
    updatedAtMs: toMillis(raw.updatedAt) || toMillis(raw.createdAt) || Date.now()
  };
}

function toMillis(ts) {
  if (!ts) return 0;
  if (typeof ts.toMillis === 'function') return ts.toMillis();
  if (typeof ts.seconds === 'number') return ts.seconds * 1000;
  if (typeof ts === 'number') return ts;
  const parsed = Date.parse(ts);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function loadLocalCache() {
  try {
    const raw = localStorage.getItem(LOCAL_CACHE_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr.map((r) => normalizeRecord(r.id, r));
  } catch {
    return [];
  }
}

function saveLocalCache() {
  try {
    const serializable = records.map((r) => ({
      ...r,
      createdAt: r.updatedAtMs,
      updatedAt: r.updatedAtMs
    }));
    localStorage.setItem(LOCAL_CACHE_KEY, JSON.stringify(serializable.slice(0, 100)));
  } catch {
    // Ignore storage quota errors
  }
}

function ensureSignedIn() {
  if (currentUser) return Promise.resolve(currentUser);
  if (authReadyPromise) return authReadyPromise;

  authReadyPromise = new Promise((resolve, reject) => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      unsub();
      if (user) {
        currentUser = user;
        resolve(user);
        return;
      }
      try {
        const cred = await signInAnonymously(auth);
        currentUser = cred.user;
        resolve(cred.user);
      } catch (err) {
        authReadyPromise = null;
        reject(err);
      }
    });
  });

  return authReadyPromise;
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

function formatRupiah(num) {
  if (!Number.isFinite(num) || num <= 0) return 'Rp 0';
  return `Rp ${Math.round(num).toLocaleString('id-ID')}`;
}

function formatDateTime(ts, fallbackMs) {
  const ms = toMillis(ts) || fallbackMs;
  if (!ms) return '-';
  const dt = new Date(ms);
  if (Number.isNaN(dt.getTime())) return '-';
  return dt.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function formatPaidDateLabel(isoDate) {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length === 3) {
    const dt = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    if (!Number.isNaN(dt.getTime())) {
      return dt.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
    }
  }
  return isoDate;
}

function todayIsoDate() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// ============================================================================
// REAL-TIME FIRESTORE SUBSCRIPTION
// ============================================================================
async function startRealtimeSubscription() {
  const connBadge = document.getElementById('dash-connection-status');
  try {
    await ensureSignedIn();
    if (unsubscribeSnapshot) return;

    const q = query(collection(db, COLLECTION_NAME), orderBy('updatedAt', 'desc'), limit(100));
    unsubscribeSnapshot = onSnapshot(
      q,
      (snap) => {
        records = snap.docs.map((d) => normalizeRecord(d.id, d.data()));
        saveLocalCache();
        renderAllDashboardViews();
        if (connBadge) connBadge.textContent = 'Sinkron Cloud Real-Time Aktif';
      },
      (err) => {
        console.error('Gagal berlangganan pembaruan Firestore:', err);
        if (connBadge) connBadge.textContent = 'Mode Cache Lokal';
        renderAllDashboardViews();
      }
    );
  } catch (err) {
    console.error('Gagal inisialisasi koneksi Cloud Firestore:', err);
    if (connBadge) connBadge.textContent = 'Mode Offline / Lokal';
    renderAllDashboardViews();
  }
}

async function manualRefreshArchives() {
  const connBadge = document.getElementById('dash-connection-status');
  if (connBadge) connBadge.textContent = 'Memuat ulang...';
  try {
    await ensureSignedIn();
    const q = query(collection(db, COLLECTION_NAME), orderBy('updatedAt', 'desc'), limit(100));
    const snap = await getDocs(q);
    records = snap.docs.map((d) => normalizeRecord(d.id, d.data()));
    saveLocalCache();
    renderAllDashboardViews();
    if (connBadge) connBadge.textContent = 'Sinkron Cloud Real-Time Aktif';
    window.KonektaApp?.announce('Data Dashboard berhasil dimuat ulang.');
  } catch (err) {
    console.error('Gagal memuat ulang:', err);
    if (connBadge) connBadge.textContent = 'Gagal memuat ulang Cloud';
  }
}

// ============================================================================
// AUTOMATIC & MANUAL DOCUMENT RECORDING INTO DASHBOARD
// ============================================================================
let saveQueuePromise = Promise.resolve();

function recordProcessedDocument(actionType = 'saved', opts = {}) {
  // Serialize rapid sequential calls (e.g. Download PDF followed immediately by Print)
  saveQueuePromise = saveQueuePromise
    .then(() => performRecordProcessedDocument(actionType, opts))
    .catch((err) => console.error('Error recording processed document:', err));
  return saveQueuePromise;
}

async function performRecordProcessedDocument(actionType = 'saved', opts = {}) {
  if (!window.KonektaApp) return;
  const summary = window.KonektaApp.getActiveSummary();

  // If triggered silently by Print/PDF on a 100% untouched blank template, don't pollute dashboard with empty rows
  if (opts.silent && !summary.hasInput && !activeCloudIds[summary.docType]) {
    return;
  }

  const saveBtn = document.getElementById('btn-cloud-save');
  const saveLbl = document.getElementById('btn-cloud-save-label');
  if (!opts.silent && saveBtn && saveLbl) {
    saveBtn.disabled = true;
    saveLbl.textContent = 'Menyimpan...';
  }

  try {
    const user = await ensureSignedIn();
    const linkedId = activeCloudIds[summary.docType];
    const existingRec = linkedId ? records.find((r) => r.id === linkedId) : null;

    if (existingRec && existingRec.authorUid === user.uid) {
      let createdAtTs = existingRec.createdAt;
      // Ensure createdAt is a true Firestore Timestamp object before updateDoc
      if (!createdAtTs || typeof createdAtTs.toMillis !== 'function') {
        const freshSnap = await getDoc(doc(db, COLLECTION_NAME, existingRec.id));
        if (freshSnap.exists()) {
          createdAtTs = freshSnap.data().createdAt;
        }
      }

      if (createdAtTs && typeof createdAtTs.toMillis === 'function') {
        await updateDoc(doc(db, COLLECTION_NAME, existingRec.id), {
          docType: summary.docType,
          title: summary.title,
          nomor: summary.nomor,
          vendorName: summary.vendorName,
          invoiceNo: summary.invoiceNo,
          totalAmount: summary.totalAmount,
          payloadJson: summary.payloadJson,
          lastAction: actionType,
          paymentStatus: existingRec.paymentStatus || 'diproses',
          paidDate: existingRec.paidDate || '',
          paidBy: existingRec.paidBy || '',
          paymentNote: existingRec.paymentNote || '',
          authorUid: existingRec.authorUid,
          createdAt: createdAtTs,
          updatedAt: serverTimestamp()
        });

        if (!opts.silent && saveLbl) {
          saveLbl.textContent = 'Tersimpan ✓';
          setTimeout(() => { saveLbl.textContent = 'Simpan Dokumen'; }, 1800);
        }
        window.KonektaApp.announce('Dokumen berhasil diperbarui di Dashboard.');
        return;
      }
    }

    // Otherwise create a brand-new processed document entry in Dashboard
    const docRef = await addDoc(collection(db, COLLECTION_NAME), {
      docType: summary.docType,
      title: summary.title,
      nomor: summary.nomor,
      vendorName: summary.vendorName,
      invoiceNo: summary.invoiceNo,
      totalAmount: summary.totalAmount,
      payloadJson: summary.payloadJson,
      lastAction: actionType,
      paymentStatus: 'diproses',
      paidDate: '',
      paidBy: '',
      paymentNote: '',
      authorUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });

    activeCloudIds[summary.docType] = docRef.id;

    // Fetch server snapshot once so immediate subsequent Print/Save has exact server createdAt Timestamp
    try {
      const createdSnap = await getDoc(docRef);
      if (createdSnap.exists()) {
        const norm = normalizeRecord(createdSnap.id, createdSnap.data());
        const existingIdx = records.findIndex((r) => r.id === norm.id);
        if (existingIdx >= 0) records[existingIdx] = norm;
        else records.unshift(norm);
        saveLocalCache();
        renderAllDashboardViews();
      }
    } catch {
      // onSnapshot will populate momentarily
    }

    if (!opts.silent && saveLbl) {
      saveLbl.textContent = 'Tersimpan ✓';
      setTimeout(() => { saveLbl.textContent = 'Simpan Dokumen'; }, 1800);
    }
    window.KonektaApp.announce('Dokumen telah tercatat di Dashboard Dokumen.');
  } catch (err) {
    console.error('Gagal menyimpan dokumen ke Dashboard Cloud:', err);
    if (!opts.silent) {
      window.alert(`Gagal menyimpan ke Cloud Firestore: ${err.message || err}`);
      if (saveLbl) saveLbl.textContent = 'Simpan Dokumen';
    }
  } finally {
    if (!opts.silent && saveBtn) {
      saveBtn.disabled = false;
    }
  }
}

// ============================================================================
// FINANCE TEAM PAYMENT STATUS UPDATE
// ============================================================================
function openFinanceStatusModal(recordId) {
  const rec = records.find((r) => r.id === recordId);
  const dialog = document.getElementById('finance-status-dialog');
  if (!rec || !dialog) return;

  editingFinanceRecordId = rec.id;

  const summaryEl = document.getElementById('fin-dialog-doc-summary');
  if (summaryEl) {
    const parts = [DOC_TYPE_LABELS[rec.docType] || rec.docType, rec.title];
    if (rec.totalAmount > 0) parts.push(formatRupiah(rec.totalAmount));
    summaryEl.textContent = parts.join(' • ');
  }

  const radios = document.querySelectorAll('input[name="paymentStatus"]');
  radios.forEach((r) => {
    r.checked = r.value === (rec.paymentStatus || 'diproses');
  });

  const dateInput = document.getElementById('fin-paid-date');
  const byInput = document.getElementById('fin-paid-by');
  const noteInput = document.getElementById('fin-payment-note');

  if (dateInput) dateInput.value = rec.paidDate || '';
  if (byInput) byInput.value = rec.paidBy || '';
  if (noteInput) noteInput.value = rec.paymentNote || '';

  dialog.showModal();
}

async function submitFinanceStatusUpdate(overrideStatus = null) {
  if (!editingFinanceRecordId) return;
  const rec = records.find((r) => r.id === editingFinanceRecordId);
  if (!rec) return;

  const saveBtn = document.getElementById('btn-fin-save');
  const quickPaidBtn = document.getElementById('btn-fin-quick-paid');
  if (saveBtn) saveBtn.disabled = true;
  if (quickPaidBtn) quickPaidBtn.disabled = true;

  try {
    await ensureSignedIn();

    const selectedRadio = document.querySelector('input[name="paymentStatus"]:checked');
    const paymentStatus = overrideStatus || selectedRadio?.value || 'diproses';

    const dateInput = document.getElementById('fin-paid-date');
    const byInput = document.getElementById('fin-paid-by');
    const noteInput = document.getElementById('fin-payment-note');

    let paidDate = (dateInput?.value || '').trim().slice(0, 40);
    if (paymentStatus === 'terbayarkan' && !paidDate) {
      paidDate = todayIsoDate();
    }
    const paidBy = (byInput?.value || '').trim().slice(0, 120);
    const paymentNote = (noteInput?.value || '').trim().slice(0, 300);

    // Reuse live onSnapshot server fields directly when createdAt is already a Firestore Timestamp, falling back to getDoc only if needed
    const docRef = doc(db, COLLECTION_NAME, rec.id);
    let baseData = rec;
    if (!rec.createdAt || typeof rec.createdAt.toMillis !== 'function') {
      const freshSnap = await getDoc(docRef);
      if (!freshSnap.exists()) {
        throw new Error('Dokumen tidak ditemukan di server.');
      }
      baseData = freshSnap.data();
    }

    await updateDoc(docRef, {
      docType: baseData.docType,
      title: baseData.title,
      nomor: baseData.nomor || '',
      vendorName: baseData.vendorName || '',
      invoiceNo: baseData.invoiceNo || '',
      totalAmount: Number(baseData.totalAmount) || 0,
      payloadJson: baseData.payloadJson,
      lastAction: ['saved', 'printed', 'pdf'].includes(baseData.lastAction) ? baseData.lastAction : 'saved',
      paymentStatus,
      paidDate,
      paidBy,
      paymentNote,
      authorUid: baseData.authorUid,
      createdAt: baseData.createdAt,
      updatedAt: serverTimestamp()
    });

    document.getElementById('finance-status-dialog')?.close();
    window.KonektaApp?.announce(
      paymentStatus === 'terbayarkan'
        ? `Dokumen "${rec.title}" telah ditandai SUDAH TERBAYARKAN oleh Tim Finance.`
        : `Status pembayaran "${rec.title}" berhasil diperbarui.`
    );
  } catch (err) {
    console.error('Gagal memperbarui status pembayaran Finance:', err);
    window.alert(`Gagal memperbarui status pembayaran: ${err.message || err}`);
  } finally {
    if (saveBtn) saveBtn.disabled = false;
    if (quickPaidBtn) quickPaidBtn.disabled = false;
  }
}

// ============================================================================
// DASHBOARD & ACTIVE EDITOR BANNER RENDERING
// ============================================================================
function renderAllDashboardViews() {
  renderTabBadgeAndKpis();
  renderDashboardTable();
  renderActiveEditorStatusBanner();
}

function renderTabBadgeAndKpis() {
  const badge = document.getElementById('dashboard-count-badge');
  if (badge) badge.textContent = String(records.length);

  let totalAmt = 0;
  let unpaidCount = 0;
  let unpaidAmt = 0;
  let paidCount = 0;
  let paidAmt = 0;
  let returnedCount = 0;
  let returnedAmt = 0;

  for (const r of records) {
    const amt = r.totalAmount || 0;
    totalAmt += amt;
    if (r.paymentStatus === 'terbayarkan') {
      paidCount += 1;
      paidAmt += amt;
    } else if (r.paymentStatus === 'dikembalikan') {
      returnedCount += 1;
      returnedAmt += amt;
    } else {
      unpaidCount += 1;
      unpaidAmt += amt;
    }
  }

  const setTxt = (id, txt) => {
    const node = document.getElementById(id);
    if (node) node.textContent = txt;
  };

  setTxt('kpi-total-count', String(records.length));
  setTxt('kpi-total-amount', formatRupiah(totalAmt));
  setTxt('kpi-unpaid-count', String(unpaidCount));
  setTxt('kpi-unpaid-amount', formatRupiah(unpaidAmt));
  setTxt('kpi-paid-count', String(paidCount));
  setTxt('kpi-paid-amount', formatRupiah(paidAmt));
  setTxt('kpi-returned-count', String(returnedCount));
  setTxt('kpi-returned-amount', formatRupiah(returnedAmt));
}

function renderDashboardTable() {
  const tbody = document.getElementById('dash-table-tbody');
  if (!tbody) return;

  const payFilter = document.getElementById('dash-filter-payment')?.value || 'all';
  const typeFilter = document.getElementById('dash-filter-type')?.value || 'all';
  const searchTerm = (document.getElementById('dash-search-input')?.value || '').trim().toLowerCase();

  const filtered = records.filter((rec) => {
    if (payFilter === 'unpaid') {
      if (rec.paymentStatus !== 'diproses' && rec.paymentStatus !== 'verifikasi_finance') return false;
    } else if (payFilter !== 'all' && rec.paymentStatus !== payFilter) {
      return false;
    }

    if (typeFilter !== 'all' && rec.docType !== typeFilter) return false;

    if (searchTerm) {
      const hay = `${rec.title} ${rec.vendorName} ${rec.nomor} ${rec.invoiceNo} ${rec.paidBy} ${rec.paymentNote}`.toLowerCase();
      if (!hay.includes(searchTerm)) return false;
    }
    return true;
  });

  tbody.replaceChildren();

  if (filtered.length === 0) {
    const tr = document.createElement('tr');
    const td = el(
      'td',
      'dash-empty-cell',
      records.length === 0
        ? 'Belum ada dokumen yang diproses. Setiap dokumen yang selesai Anda cetak, unduh PDF, atau simpan akan otomatis muncul di Dashboard ini.'
        : 'Tidak ada dokumen yang cocok dengan filter pencarian saat ini.'
    );
    td.colSpan = 5;
    tr.appendChild(td);
    tbody.appendChild(tr);
    return;
  }

  filtered.forEach((rec) => {
    const tr = document.createElement('tr');
    if (rec.paymentStatus === 'terbayarkan') {
      tr.classList.add('is-row-paid');
    }

    // Col 1 (Row Header <th>): Vendor / Document
    const thDoc = document.createElement('th');
    thDoc.scope = 'row';
    thDoc.appendChild(el('span', 'cloud-badge', DOC_TYPE_LABELS[rec.docType] || rec.docType));
    thDoc.appendChild(el('span', 'dash-doc-vendor', rec.vendorName || rec.title));
    if (rec.nomor) {
      thDoc.appendChild(el('span', 'dash-doc-nomor', `No: ${rec.nomor}`));
    }

    // Col 2: Invoice & Nominal
    const tdAmt = document.createElement('td');
    tdAmt.appendChild(el('span', 'dash-amount', rec.totalAmount > 0 ? formatRupiah(rec.totalAmount) : '-'));
    tdAmt.appendChild(el('span', 'dash-inv-sub', rec.invoiceNo ? `Invoice: ${rec.invoiceNo}` : 'Tanpa No. Invoice'));

    // Col 3: Last Process Action & Timestamp
    const tdProc = document.createElement('td');
    const actCls = rec.lastAction === 'printed'
      ? 'action-tag action-tag-printed'
      : rec.lastAction === 'pdf'
        ? 'action-tag action-tag-pdf'
        : 'action-tag';
    tdProc.appendChild(el('span', actCls, ACTION_LABELS[rec.lastAction] || 'Disimpan'));
    tdProc.appendChild(el('span', 'dash-time-sub', formatDateTime(rec.updatedAt, rec.updatedAtMs)));

    // Col 4: Finance Payment Status & Details
    const tdFin = document.createElement('td');
    const stMeta = PAYMENT_STATUS_META[rec.paymentStatus] || PAYMENT_STATUS_META.diproses;
    tdFin.appendChild(el('span', `status-pill ${stMeta.cls}`, stMeta.label));

    if (rec.paymentStatus === 'terbayarkan' || rec.paidDate || rec.paidBy || rec.paymentNote) {
      const infoCls = rec.paymentStatus === 'terbayarkan'
        ? 'fin-payment-info'
        : 'fin-payment-info fin-payment-info-neutral';
      const detailBox = el('div', infoCls);
      const lines = [];
      if (rec.paymentStatus === 'terbayarkan') {
        const tglStr = rec.paidDate ? formatPaidDateLabel(rec.paidDate) : 'Sudah dibayarkan';
        lines.push(`Terbayarkan: ${tglStr}`);
      } else if (rec.paidDate) {
        lines.push(`Tanggal: ${formatPaidDateLabel(rec.paidDate)}`);
      }
      if (rec.paidBy) lines.push(`Tim Finance: ${rec.paidBy}`);
      if (rec.paymentNote) lines.push(`Info: ${rec.paymentNote}`);
      detailBox.textContent = lines.length > 0
        ? lines.join(' • ')
        : 'Telah dikonfirmasi terbayarkan oleh Tim Finance.';
      tdFin.appendChild(detailBox);
    }

    // Col 5: Actions
    const tdAct = document.createElement('td');
    const actWrap = el('div', 'dash-row-actions');

    const finBtn = el(
      'button',
      `btn btn-sm ${rec.paymentStatus === 'terbayarkan' ? 'btn-secondary' : 'btn-success'}`,
      rec.paymentStatus === 'terbayarkan' ? 'Edit Info Bayar' : 'Status Finance'
    );
    finBtn.type = 'button';
    finBtn.addEventListener('click', () => openFinanceStatusModal(rec.id));
    actWrap.appendChild(finBtn);

    const openBtn = el('button', 'btn btn-sm btn-primary', 'Buka / Cetak');
    openBtn.type = 'button';
    openBtn.addEventListener('click', () => {
      try {
        activeCloudIds[rec.docType] = rec.id;
        window.KonektaApp.loadFromCloud(rec.docType, rec.payloadJson);
        renderActiveEditorStatusBanner(rec.docType);
      } catch (err) {
        console.error('Gagal membuka dokumen:', err);
        window.alert('Data dokumen tidak dapat dimuat.');
      }
    });
    actWrap.appendChild(openBtn);

    if (currentUser && rec.authorUid === currentUser.uid) {
      const delBtn = el('button', 'btn btn-sm btn-outline-danger', 'Hapus');
      delBtn.type = 'button';
      delBtn.addEventListener('click', async () => {
        if (!window.confirm(`Hapus dokumen "${rec.title}" dari Dashboard?`)) return;
        delBtn.disabled = true;
        try {
          await deleteDoc(doc(db, COLLECTION_NAME, rec.id));
          if (activeCloudIds[rec.docType] === rec.id) {
            activeCloudIds[rec.docType] = null;
          }
        } catch (err) {
          console.error('Gagal menghapus dokumen:', err);
          window.alert(`Gagal menghapus dokumen: ${err.message || err}`);
          delBtn.disabled = false;
        }
      });
      actWrap.appendChild(delBtn);
    }

    tdAct.appendChild(actWrap);
    tr.append(thDoc, tdAmt, tdProc, tdFin, tdAct);
    tbody.appendChild(tr);
  });
}

function renderActiveEditorStatusBanner(docKeyOverride) {
  const banner = document.getElementById('active-doc-status-bar');
  if (!banner || !window.KonektaApp) return;

  const activeKey = docKeyOverride || window.KonektaApp.getActiveDocKey();
  if (activeKey === 'dashboard') {
    banner.hidden = true;
    return;
  }

  const linkedId = activeCloudIds[activeKey];
  const rec = linkedId ? records.find((r) => r.id === linkedId) : null;
  if (!rec) {
    banner.hidden = true;
    banner.replaceChildren();
    return;
  }

  banner.hidden = false;
  banner.classList.toggle('is-paid', rec.paymentStatus === 'terbayarkan');
  banner.replaceChildren();

  const textWrap = document.createElement('div');
  if (rec.paymentStatus === 'terbayarkan') {
    const paidParts = ['✓ SUDAH TERBAYARKAN OLEH TIM FINANCE'];
    if (rec.paidDate) paidParts.push(`Tgl: ${formatPaidDateLabel(rec.paidDate)}`);
    if (rec.paidBy) paidParts.push(`Oleh: ${rec.paidBy}`);
    if (rec.paymentNote) paidParts.push(`Catatan: ${rec.paymentNote}`);
    const strong = el('strong', '', paidParts.join(' • '));
    textWrap.appendChild(strong);
  } else {
    const stMeta = PAYMENT_STATUS_META[rec.paymentStatus] || PAYMENT_STATUS_META.diproses;
    textWrap.appendChild(el('strong', '', `Tercatat di Dashboard (${stMeta.label})`));
  }

  const btnGroup = el('div', 'dash-row-actions');
  const finBtn = el('button', 'btn btn-sm btn-secondary', 'Update Finance');
  finBtn.type = 'button';
  finBtn.addEventListener('click', () => openFinanceStatusModal(rec.id));

  const newBtn = el('button', 'btn btn-sm btn-outline-danger', '+ Form Baru');
  newBtn.type = 'button';
  newBtn.addEventListener('click', () => {
    window.KonektaApp.resetActiveForm(false);
  });

  btnGroup.append(finBtn, newBtn);
  banner.append(textWrap, btnGroup);
}

// ============================================================================
// INITIALIZATION & WINDOW BRIDGE
// ============================================================================
function initDashboardAndCloud() {
  renderAllDashboardViews();

  document.getElementById('btn-cloud-save')?.addEventListener('click', () => {
    recordProcessedDocument('saved', { silent: false });
  });

  document.getElementById('btn-dash-refresh')?.addEventListener('click', manualRefreshArchives);
  document.getElementById('dash-filter-payment')?.addEventListener('change', renderDashboardTable);
  document.getElementById('dash-filter-type')?.addEventListener('change', renderDashboardTable);
  document.getElementById('dash-search-input')?.addEventListener('input', renderDashboardTable);

  // Finance modal events
  const finDialog = document.getElementById('finance-status-dialog');
  const finForm = document.getElementById('finance-status-form');
  const quickPaidBtn = document.getElementById('btn-fin-quick-paid');

  if (finDialog) {
    finDialog.addEventListener('close', () => {
      finDialog.returnValue = '';
    });

    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const isOutside = (e, dlg) => {
        const r = dlg.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      finDialog.addEventListener('pointerdown', (e) => { pressedOutside = isOutside(e, finDialog); });
      finDialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && isOutside(e, finDialog)) finDialog.close();
      });
    }
  }

  // Auto-fill today's date when user selects "Sudah Terbayarkan" radio
  document.querySelectorAll('input[name="paymentStatus"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      const dateInput = document.getElementById('fin-paid-date');
      if (radio.value === 'terbayarkan' && dateInput && !dateInput.value) {
        dateInput.value = todayIsoDate();
      }
    });
  });

  finForm?.addEventListener('submit', (e) => {
    e.preventDefault();
    submitFinanceStatusUpdate(null);
  });

  quickPaidBtn?.addEventListener('click', () => {
    submitFinanceStatusUpdate('terbayarkan');
  });

  window.KonektaCloud = {
    recordProcessedDocument,
    onTabChanged(docKey) {
      if (docKey === 'dashboard') {
        renderAllDashboardViews();
      } else {
        renderActiveEditorStatusBanner(docKey);
      }
    },
    clearActiveLink(docKey) {
      if (docKey && Object.hasOwn(activeCloudIds, docKey)) {
        activeCloudIds[docKey] = null;
      }
      renderActiveEditorStatusBanner(docKey);
    },
    hasActiveLink(docKey) {
      return Boolean(activeCloudIds[docKey]);
    }
  };

  startRealtimeSubscription();
}

initDashboardAndCloud();
