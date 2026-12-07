import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.3.1/firebase-app.js';
import { getAuth, signInAnonymously, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/11.3.1/firebase-auth.js';
import {
  getFirestore,
  collection,
  addDoc,
  updateDoc,
  deleteDoc,
  doc,
  getDocs,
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
const DOC_TYPE_LABELS = {
  prescreening: 'Form Prescreening FPPP',
  fppp_osc: 'Form FPPP (Verifikasi OSC)',
  fppp_pag: 'Form FPPP (Tanpa OSC)'
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

let currentUser = null;
let authReadyPromise = null;
let cachedRecords = [];
// Track last loaded/saved cloud doc ID per tab for convenient update
const activeCloudIds = {
  prescreening: null,
  fppp_osc: null,
  fppp_pag: null
};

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
  if (!num || !Number.isFinite(num)) return '-';
  return `Rp ${Math.round(num).toLocaleString('id-ID')}`;
}

function formatDate(ts) {
  if (!ts) return '-';
  const dt = typeof ts.toDate === 'function' ? ts.toDate() : new Date(ts);
  if (Number.isNaN(dt.getTime())) return '-';
  return dt.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

async function saveToCloud() {
  if (!window.KonektaApp) return;
  const saveBtn = document.getElementById('btn-cloud-save');
  const saveLbl = document.getElementById('btn-cloud-save-label');
  if (!saveBtn || !saveLbl) return;

  saveBtn.disabled = true;
  saveLbl.textContent = 'Menyimpan...';

  try {
    const user = await ensureSignedIn();
    const summary = window.KonektaApp.getActiveSummary();
    const existingEntry = activeCloudIds[summary.docType];

    if (existingEntry && existingEntry.authorUid === user.uid) {
      const shouldUpdate = window.confirm(
        'Perbarui arsip Cloud yang sedang dibuka?\n\nKlik OK untuk memperbarui arsip tersebut, atau Cancel untuk menyimpan sebagai arsip baru.'
      );
      if (shouldUpdate) {
        await updateDoc(doc(db, COLLECTION_NAME, existingEntry.id), {
          docType: summary.docType,
          title: summary.title,
          nomor: summary.nomor,
          vendorName: summary.vendorName,
          invoiceNo: summary.invoiceNo,
          totalAmount: summary.totalAmount,
          payloadJson: summary.payloadJson,
          authorUid: existingEntry.authorUid,
          createdAt: existingEntry.createdAt,
          updatedAt: serverTimestamp()
        });
        window.KonektaApp.announce('Arsip dokumen di Cloud Firestore berhasil diperbarui.');
        saveLbl.textContent = 'Tersimpan ✓';
        setTimeout(() => { saveLbl.textContent = 'Simpan Cloud'; }, 1800);
        return;
      }
    }

    const docRef = await addDoc(collection(db, COLLECTION_NAME), {
      docType: summary.docType,
      title: summary.title,
      nomor: summary.nomor,
      vendorName: summary.vendorName,
      invoiceNo: summary.invoiceNo,
      totalAmount: summary.totalAmount,
      payloadJson: summary.payloadJson,
      authorUid: user.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });

    // Fetch fresh list metadata on next history open; clear active link until reloaded with server timestamp
    activeCloudIds[summary.docType] = null;
    window.KonektaApp.announce(`Dokumen berhasil disimpan ke Cloud Firestore (${docRef.id}).`);
    saveLbl.textContent = 'Tersimpan ✓';
    setTimeout(() => { saveLbl.textContent = 'Simpan Cloud'; }, 1800);
  } catch (err) {
    console.error('Gagal menyimpan ke Cloud Firestore:', err);
    window.alert(`Gagal menyimpan ke Cloud Firestore: ${err.message || err}`);
    saveLbl.textContent = 'Simpan Cloud';
  } finally {
    saveBtn.disabled = false;
  }
}

function renderArchiveList() {
  const listEl = document.getElementById('cloud-archive-list');
  const statusEl = document.getElementById('cloud-status-banner');
  const filterType = document.getElementById('cloud-filter-type')?.value || 'all';
  const searchTerm = (document.getElementById('cloud-search-input')?.value || '').trim().toLowerCase();
  if (!listEl) return;

  listEl.replaceChildren();

  const filtered = cachedRecords.filter((rec) => {
    if (filterType !== 'all' && rec.docType !== filterType) return false;
    if (!searchTerm) return true;
    const haystack = `${rec.title} ${rec.vendorName} ${rec.nomor} ${rec.invoiceNo}`.toLowerCase();
    return haystack.includes(searchTerm);
  });

  if (statusEl) {
    statusEl.textContent = `Menampilkan ${filtered.length} dari ${cachedRecords.length} arsip tersimpan.`;
  }

  if (filtered.length === 0) {
    listEl.appendChild(
      el('div', 'cloud-empty', 'Belum ada arsip dokumen yang cocok. Klik tombol "Simpan Cloud" untuk menyimpan dokumen.')
    );
    return;
  }

  const dialog = document.getElementById('cloud-archive-dialog');

  filtered.forEach((rec) => {
    const card = el('div', 'cloud-card');
    const info = el('div', 'cloud-card-info');

    info.appendChild(el('span', 'cloud-badge', DOC_TYPE_LABELS[rec.docType] || rec.docType));
    info.appendChild(el('p', 'cloud-card-title', rec.title));

    const metaParts = [];
    if (rec.invoiceNo) metaParts.push(`Inv: ${rec.invoiceNo}`);
    if (rec.totalAmount > 0) metaParts.push(formatRupiah(rec.totalAmount));
    metaParts.push(`Diperbarui: ${formatDate(rec.updatedAt)}`);
    info.appendChild(el('p', 'cloud-card-meta', metaParts.join(' • ')));

    const actions = el('div', 'cloud-card-actions');
    const loadBtn = el('button', 'btn btn-primary', 'Muat ke Form');
    loadBtn.type = 'button';
    loadBtn.addEventListener('click', () => {
      try {
        window.KonektaApp.loadFromCloud(rec.docType, rec.payloadJson);
        activeCloudIds[rec.docType] = {
          id: rec.id,
          authorUid: rec.authorUid,
          createdAt: rec.createdAt
        };
        dialog?.close();
      } catch (err) {
        console.error('Gagal memuat arsip:', err);
        window.alert('Data arsip tidak dapat dibaca.');
      }
    });
    actions.appendChild(loadBtn);

    if (currentUser && rec.authorUid === currentUser.uid) {
      const delBtn = el('button', 'btn btn-outline-danger', 'Hapus');
      delBtn.type = 'button';
      delBtn.addEventListener('click', async () => {
        if (!window.confirm(`Hapus arsip "${rec.title}" dari Cloud Firestore?`)) return;
        delBtn.disabled = true;
        try {
          await deleteDoc(doc(db, COLLECTION_NAME, rec.id));
          cachedRecords = cachedRecords.filter((r) => r.id !== rec.id);
          if (activeCloudIds[rec.docType]?.id === rec.id) {
            activeCloudIds[rec.docType] = null;
          }
          renderArchiveList();
        } catch (err) {
          console.error('Gagal menghapus arsip:', err);
          window.alert(`Gagal menghapus arsip: ${err.message || err}`);
          delBtn.disabled = false;
        }
      });
      actions.appendChild(delBtn);
    }

    card.append(info, actions);
    listEl.appendChild(card);
  });
}

async function fetchArchives() {
  const statusEl = document.getElementById('cloud-status-banner');
  const listEl = document.getElementById('cloud-archive-list');
  if (statusEl) statusEl.textContent = 'Memuat data dari Cloud Firestore...';
  if (listEl) listEl.replaceChildren();

  try {
    await ensureSignedIn();
    const q = query(collection(db, COLLECTION_NAME), orderBy('updatedAt', 'desc'), limit(50));
    const snap = await getDocs(q);
    cachedRecords = snap.docs.map((d) => ({
      id: d.id,
      ...d.data()
    }));
    renderArchiveList();
  } catch (err) {
    console.error('Gagal mengambil arsip Cloud Firestore:', err);
    if (statusEl) {
      statusEl.textContent = `Gagal memuat arsip: ${err.message || err}`;
    }
  }
}

function initCloudDialog() {
  const dialog = document.getElementById('cloud-archive-dialog');
  const openBtn = document.getElementById('btn-cloud-history');
  const saveBtn = document.getElementById('btn-cloud-save');
  const refreshBtn = document.getElementById('btn-cloud-refresh');
  const filterSelect = document.getElementById('cloud-filter-type');
  const searchInput = document.getElementById('cloud-search-input');

  if (!dialog || !openBtn || !saveBtn) return;

  saveBtn.addEventListener('click', saveToCloud);

  openBtn.addEventListener('click', () => {
    dialog.showModal();
    fetchArchives();
  });

  dialog.addEventListener('close', () => {
    dialog.returnValue = '';
  });

  // Fallback light-dismiss for browsers where HTMLDialogElement.closedBy is not yet supported
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const isOutside = (e, dlg) => {
      const r = dlg.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (e) => {
      pressedOutside = isOutside(e, dialog);
    });
    dialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && isOutside(e, dialog)) dialog.close();
    });
  }

  refreshBtn?.addEventListener('click', fetchArchives);
  filterSelect?.addEventListener('change', renderArchiveList);
  searchInput?.addEventListener('input', renderArchiveList);

  // Warm up anonymous auth silently in background
  ensureSignedIn().catch(() => {});
}

initCloudDialog();
