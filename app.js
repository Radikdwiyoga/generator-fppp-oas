(() => {
  'use strict';

  const STORAGE_KEY = 'konekta_fppp_suite_v1';

  const PRESCREENING_DOCS = [
    'Asli Invoice/Kwitansi',
    'Asli Faktur Pajak Standar (PPN)',
    'Asli/Copy SPK/PKS/PO/Kontrak Lainnya',
    'Berita Acara Pekerjaan',
    'Berita Acara Kesepakatan',
    'Tanda Terima/Disposisi',
    'BA Serah Terima Personel/SIK',
    'Laporan Performansi SLA Layanan',
    'Jaminan',
    'Lampiran Restitusi',
    'MEMO',
    'Kep. Rekening',
    'KCTT',
    'Lainnya'
  ];

  const ROMAN_MONTHS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

  function createDefaultPrescreening() {
    return {
      no: '',
      namaPerusahaan: '',
      rekening: '',
      noSpk: '',
      perihalSpk: '',
      invoiceNo: '',
      nominalInvoice: '',
      pic1: '',
      pic2: '',
      docs: PRESCREENING_DOCS.map(() => ({
        jumlah: '1 set',
        vendor: '',
        keterangan: ''
      })),
      oscDiperiksa: '',
      oscDibuat: '',
      finDikonfirmasi: '',
      boxKeterangan: '',
      statusManager: '',
      tanggalVerifikasi: '',
      maker: ''
    };
  }

  function createDefaultFppp() {
    return {
      noUrut: '',
      namaGroup: '',
      namaTeam: '',
      romawiBulan: '',
      tahun: '',
      nomorManual: '',
      namaVendor: '',
      noSpk: '',
      jumlahManual: '',
      rekening: '',
      items: [
        {
          deskripsi: '',
          pilar: '',
          nomorInvoice: '',
          namaProject: '',
          periode: '',
          unitPrice: '',
          quantity: ''
        }
      ],
      ppn: '',
      pph: '',
      lampiran: {
        invoice: false,
        fakturPajak: false,
        ba: false,
        jaminan: false,
        po: false,
        spkPksBakp: false,
        recurring: false,
        b2bCheck: false,
        b2bText: '',
        jatuhTempoCheck: false,
        jatuhTempoText: '',
        dokumenLain: ''
      },
      oscDisetujuiNama: '',
      oscDisetujuiTgl: '',
      oscDiperiksaNama: '',
      oscDiperiksaTgl: '',
      pagSignerNama: '',
      pagSignerTgl: '',
      pagCheckerNama: '',
      pagCheckerTgl: '',
      pagMakerNama: '',
      pagMakerTgl: '',
      finBudgetStatus: '',
      finDiverifikasi: '',
      finKeterangan: ''
    };
  }

  function loadState() {
    const fallback = {
      activeDoc: 'dashboard',
      lastFormDoc: 'prescreening',
      showPlaceholders: true,
      prescreening: createDefaultPrescreening(),
      fppp_osc: createDefaultFppp(),
      fppp_pag: createDefaultFppp()
    };
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return {
        // Always open on Dashboard as the main landing page every time the website is opened
        activeDoc: 'dashboard',
        lastFormDoc: ['prescreening', 'fppp_osc', 'fppp_pag'].includes(parsed.lastFormDoc)
          ? parsed.lastFormDoc
          : 'prescreening',
        showPlaceholders: typeof parsed.showPlaceholders === 'boolean' ? parsed.showPlaceholders : true,
        prescreening: mergePrescreening(parsed.prescreening),
        fppp_osc: mergeFppp(parsed.fppp_osc),
        fppp_pag: mergeFppp(parsed.fppp_pag)
      };
    } catch {
      return fallback;
    }
  }

  function mergePrescreening(src) {
    const def = createDefaultPrescreening();
    if (!src || typeof src !== 'object') return def;
    const docs = PRESCREENING_DOCS.map((_, idx) => {
      const item = Array.isArray(src.docs) && src.docs[idx] ? src.docs[idx] : {};
      return {
        jumlah: typeof item.jumlah === 'string' ? item.jumlah : '1 set',
        vendor: typeof item.vendor === 'string' ? item.vendor : '',
        keterangan: typeof item.keterangan === 'string' ? item.keterangan : ''
      };
    });
    return { ...def, ...src, docs };
  }

  function mergeFppp(src) {
    const def = createDefaultFppp();
    if (!src || typeof src !== 'object') return def;
    const items = Array.isArray(src.items) && src.items.length > 0
      ? src.items.map((it) => ({
          deskripsi: it?.deskripsi || '',
          pilar: it?.pilar || '',
          nomorInvoice: it?.nomorInvoice || '',
          namaProject: it?.namaProject || '',
          periode: it?.periode || '',
          unitPrice: it?.unitPrice ?? '',
          quantity: it?.quantity ?? ''
        }))
      : def.items;
    return {
      ...def,
      ...src,
      items,
      lampiran: { ...def.lampiran, ...(src.lampiran || {}) }
    };
  }

  const state = loadState();

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota issues
    }
  }

  function announce(msg) {
    const region = document.getElementById('live-status');
    if (region) region.textContent = msg;
  }

  // =========================================================================
  // NUMBER & CURRENCY HELPERS
  // =========================================================================
  function parseNumber(val) {
    if (val === null || val === undefined) return 0;
    const str = String(val).trim();
    if (!str) return 0;
    const isNeg = str.startsWith('-') || (str.startsWith('(') && str.endsWith(')'));
    const digits = str.replace(/[^\d,]/g, '').replace(',', '.');
    const num = parseFloat(digits);
    if (Number.isNaN(num)) return 0;
    return isNeg ? -Math.abs(num) : num;
  }

  function formatIdNumber(num) {
    if (!Number.isFinite(num)) return '0';
    const rounded = Math.round(num);
    if (rounded < 0) {
      return `(${Math.abs(rounded).toLocaleString('id-ID')})`;
    }
    return rounded.toLocaleString('id-ID');
  }

  function computeFpppTotals(data) {
    const lineTotals = data.items.map((item) => {
      const up = parseNumber(item.unitPrice);
      const qty = parseNumber(item.quantity);
      const effectiveQty = String(item.quantity).trim() === '' && up > 0 ? 1 : qty;
      return up * effectiveQty;
    });
    const subTotal = lineTotals.reduce((acc, v) => acc + v, 0);
    const ppnVal = parseNumber(data.ppn);
    const pphVal = parseNumber(data.pph);
    const grandTotal = subTotal + ppnVal + pphVal;
    return { lineTotals, subTotal, ppnVal, pphVal, grandTotal };
  }

  // =========================================================================
  // SAFE DOM CREATION HELPERS
  // =========================================================================
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = text;
    return node;
  }

  // =========================================================================
  // TABBED INTERFACE (Accessible focusgroup + Roving Tabindex Fallback)
  // =========================================================================
  const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
  const panels = {
    prescreening: document.getElementById('panel-prescreening'),
    fppp_osc: document.getElementById('panel-fppp-osc'),
    fppp_pag: document.getElementById('panel-fppp-pag')
  };
  const sheets = {
    prescreening: document.getElementById('sheet-prescreening'),
    fppp_osc: document.getElementById('sheet-fppp-osc'),
    fppp_pag: document.getElementById('sheet-fppp-pag')
  };

  function selectDocTab(docKey, moveFocus = false) {
    const validKeys = ['dashboard', 'prescreening', 'fppp_osc', 'fppp_pag'];
    if (!validKeys.includes(docKey)) docKey = 'prescreening';
    state.activeDoc = docKey;
    if (docKey !== 'dashboard') {
      state.lastFormDoc = docKey;
    }
    saveState();

    for (const tab of tabs) {
      const isSelected = tab.dataset.doc === docKey;
      tab.setAttribute('aria-selected', String(isSelected));
      tab.toggleAttribute('focusgroupstart', isSelected);
      tab.tabIndex = isSelected ? 0 : -1;
      if (isSelected) {
        tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        if (moveFocus) tab.focus();
      }
    }

    const isDash = docKey === 'dashboard';
    const dashView = document.getElementById('dashboard-view');
    const formWorkspace = document.getElementById('form-workspace');
    const previewControls = document.getElementById('preview-controls-bar');
    const headerFormActions = document.getElementById('header-form-actions');
    const headerDashActions = document.getElementById('header-dash-actions');

    if (dashView) dashView.hidden = !isDash;
    if (formWorkspace) formWorkspace.hidden = isDash;
    if (previewControls) previewControls.hidden = isDash;
    if (headerFormActions) headerFormActions.hidden = isDash;
    if (headerDashActions) headerDashActions.hidden = !isDash;

    if (!isDash) {
      for (const [key, panel] of Object.entries(panels)) {
        if (key === docKey) {
          panel.removeAttribute('hidden');
        } else {
          panel.setAttribute('hidden', 'until-found');
        }
      }

      for (const [key, sheet] of Object.entries(sheets)) {
        sheet.classList.toggle('is-active-sheet', key === docKey);
      }

      applyPreviewScale();
    }

    if (window.KonektaCloud?.onTabChanged) {
      window.KonektaCloud.onTabChanged(docKey);
    }
  }

  function initTabs() {
    for (const tab of tabs) {
      tab.addEventListener('click', () => selectDocTab(tab.dataset.doc, false));
    }

    // Fallback arrow-key roving navigation where native focusgroup is not yet supported
    if (!Object.hasOwn(HTMLElement.prototype, 'focusGroup')) {
      const tablist = document.querySelector('[role="tablist"]');
      tablist.addEventListener('keydown', (e) => {
        const currentIdx = tabs.indexOf(document.activeElement);
        if (currentIdx === -1) return;
        let nextIdx = -1;
        if (e.key === 'ArrowRight') nextIdx = (currentIdx + 1) % tabs.length;
        else if (e.key === 'ArrowLeft') nextIdx = (currentIdx - 1 + tabs.length) % tabs.length;
        else if (e.key === 'Home') nextIdx = 0;
        else if (e.key === 'End') nextIdx = tabs.length - 1;

        if (nextIdx !== -1) {
          e.preventDefault();
          selectDocTab(tabs[nextIdx].dataset.doc, true);
        }
      });
    }

    // Sync selection if find-in-page reveals a hidden="until-found" panel
    for (const [key, panel] of Object.entries(panels)) {
      panel.addEventListener('beforematch', () => selectDocTab(key, false));
    }
  }

  // =========================================================================
  // FORM 1: PRESCREENING EDITOR & RENDERER
  // =========================================================================
  function buildPrescreeningEditor() {
    const form = document.getElementById('form-prescreening');
    const docsContainer = document.getElementById('pre-docs-editor');
    docsContainer.replaceChildren();

    PRESCREENING_DOCS.forEach((docTitle, idx) => {
      const itemData = state.prescreening.docs[idx];
      const card = el('div', 'doc-item-card');

      const top = el('div', 'doc-item-top');
      top.appendChild(el('span', 'doc-item-title', `${idx + 1}. ${docTitle}`));

      const radiosWrap = el('div', 'vendor-radios');
      const options = [
        { val: '', label: 'Kosong' },
        { val: '√', label: '√' },
        { val: '-', label: '-' }
      ];

      options.forEach((opt, optIdx) => {
        const optWrap = el('span', 'vendor-radio-opt');
        const radioId = `pre-doc-${idx}-v-${optIdx}`;
        const radio = document.createElement('input');
        radio.type = 'radio';
        radio.name = `pre_doc_vendor_${idx}`;
        radio.id = radioId;
        radio.value = opt.val;
        radio.checked = itemData.vendor === opt.val;
        radio.addEventListener('change', () => {
          state.prescreening.docs[idx].vendor = opt.val;
          saveState();
          renderPrescreeningSheet();
        });

        const lbl = el('label', '', opt.label);
        lbl.htmlFor = radioId;
        optWrap.append(radio, lbl);
        radiosWrap.appendChild(optWrap);
      });

      top.appendChild(radiosWrap);
      card.appendChild(top);

      const inputsRow = el('div', 'doc-item-inputs');

      const jmlInput = document.createElement('input');
      jmlInput.type = 'text';
      jmlInput.id = `pre-doc-jml-${idx}`;
      jmlInput.name = `pre_doc_jml_${idx}`;
      jmlInput.value = itemData.jumlah;
      jmlInput.setAttribute('aria-label', `Jumlah untuk ${docTitle}`);
      jmlInput.addEventListener('input', () => {
        state.prescreening.docs[idx].jumlah = jmlInput.value;
        saveState();
        renderPrescreeningSheet();
      });

      const ketInput = document.createElement('input');
      ketInput.type = 'text';
      ketInput.id = `pre-doc-ket-${idx}`;
      ketInput.name = `pre_doc_ket_${idx}`;
      ketInput.value = itemData.keterangan;
      ketInput.placeholder = 'Keterangan (opsional)';
      ketInput.setAttribute('aria-label', `Keterangan untuk ${docTitle}`);
      ketInput.addEventListener('input', () => {
        state.prescreening.docs[idx].keterangan = ketInput.value;
        saveState();
        renderPrescreeningSheet();
      });

      inputsRow.append(jmlInput, ketInput);
      card.appendChild(inputsRow);
      docsContainer.appendChild(card);
    });

    const fieldMap = [
      ['pre-no', 'no'],
      ['pre-perusahaan', 'namaPerusahaan'],
      ['pre-rekening', 'rekening'],
      ['pre-no-spk', 'noSpk'],
      ['pre-perihal-spk', 'perihalSpk'],
      ['pre-invoice-no', 'invoiceNo'],
      ['pre-nominal', 'nominalInvoice'],
      ['pre-pic1', 'pic1'],
      ['pre-pic2', 'pic2'],
      ['pre-osc-diperiksa', 'oscDiperiksa'],
      ['pre-osc-dibuat', 'oscDibuat'],
      ['pre-fin-dikonfirmasi', 'finDikonfirmasi'],
      ['pre-box-keterangan', 'boxKeterangan'],
      ['pre-status-mgr', 'statusManager'],
      ['pre-tgl-verif', 'tanggalVerifikasi'],
      ['pre-maker', 'maker']
    ];

    for (const [id, key] of fieldMap) {
      const input = document.getElementById(id);
      if (!input) continue;
      input.value = state.prescreening[key] || '';
      input.addEventListener('input', () => {
        state.prescreening[key] = input.value;
        saveState();
        renderPrescreeningSheet();
      });
    }

    document.querySelectorAll('[data-pre-bulk]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.getAttribute('data-pre-bulk') || '';
        state.prescreening.docs.forEach((d) => { d.vendor = val; });
        saveState();
        buildPrescreeningEditor();
        renderPrescreeningSheet();
        announce('Kolom VENDOR pada Form Prescreening diperbarui.');
      });
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      triggerPrintAndRecord();
    });
  }

  function syncPrescreeningInputsFromState() {
    const fieldMap = [
      ['pre-no', 'no'],
      ['pre-perusahaan', 'namaPerusahaan'],
      ['pre-rekening', 'rekening'],
      ['pre-no-spk', 'noSpk'],
      ['pre-perihal-spk', 'perihalSpk'],
      ['pre-invoice-no', 'invoiceNo'],
      ['pre-nominal', 'nominalInvoice'],
      ['pre-pic1', 'pic1'],
      ['pre-pic2', 'pic2'],
      ['pre-osc-diperiksa', 'oscDiperiksa'],
      ['pre-osc-dibuat', 'oscDibuat'],
      ['pre-fin-dikonfirmasi', 'finDikonfirmasi'],
      ['pre-box-keterangan', 'boxKeterangan'],
      ['pre-status-mgr', 'statusManager'],
      ['pre-tgl-verif', 'tanggalVerifikasi'],
      ['pre-maker', 'maker']
    ];
    for (const [id, key] of fieldMap) {
      const input = document.getElementById(id);
      if (input) input.value = state.prescreening[key] || '';
    }
    state.prescreening.docs.forEach((doc, idx) => {
      const jml = document.getElementById(`pre-doc-jml-${idx}`);
      const ket = document.getElementById(`pre-doc-ket-${idx}`);
      if (jml) jml.value = doc.jumlah;
      if (ket) ket.value = doc.keterangan;
      document.querySelectorAll(`input[name="pre_doc_vendor_${idx}"]`).forEach((r) => {
        r.checked = r.value === doc.vendor;
      });
    });
  }

  function formatPrescreeningMeta(val) {
    const trimmed = (val || '').trim();
    if (!trimmed) return '';
    return trimmed.startsWith(':') ? trimmed : `: ${trimmed}`;
  }

  function renderPrescreeningSheet() {
    const d = state.prescreening;
    document.getElementById('out-pre-no').textContent = formatPrescreeningMeta(d.no);
    document.getElementById('out-pre-perusahaan').textContent = formatPrescreeningMeta(d.namaPerusahaan);
    document.getElementById('out-pre-rekening').textContent = formatPrescreeningMeta(d.rekening);
    document.getElementById('out-pre-no-spk').textContent = formatPrescreeningMeta(d.noSpk);
    document.getElementById('out-pre-perihal-spk').textContent = formatPrescreeningMeta(d.perihalSpk);
    document.getElementById('out-pre-invoice-no').textContent = formatPrescreeningMeta(d.invoiceNo);
    document.getElementById('out-pre-nominal').textContent = formatPrescreeningMeta(d.nominalInvoice);
    document.getElementById('out-pre-pic1').textContent = formatPrescreeningMeta(d.pic1);
    document.getElementById('out-pre-pic2').textContent = formatPrescreeningMeta(d.pic2);

    const tbody = document.getElementById('out-pre-tbody');
    tbody.replaceChildren();
    PRESCREENING_DOCS.forEach((docTitle, idx) => {
      const rowData = d.docs[idx] || { jumlah: '1 set', vendor: '', keterangan: '' };
      const tr = document.createElement('tr');
      tr.append(
        el('td', 'pre-td-center', String(idx + 1)),
        el('td', 'pre-td-left', docTitle),
        el('td', 'pre-td-center', rowData.jumlah),
        el('td', 'pre-td-center', rowData.vendor),
        el('td', 'pre-td-left', rowData.keterangan)
      );
      tbody.appendChild(tr);
    });

    document.getElementById('out-pre-osc-diperiksa').textContent = d.oscDiperiksa || '';
    document.getElementById('out-pre-osc-dibuat').textContent = d.oscDibuat || '';
    document.getElementById('out-pre-fin-dikonfirmasi').textContent = d.finDikonfirmasi || '';
    document.getElementById('out-pre-box-keterangan').textContent = d.boxKeterangan || '';

    const setStatusUnderline = (id, val) => {
      const node = document.getElementById(id);
      const trimmed = (val || '').trim();
      if (trimmed) {
        node.textContent = trimmed;
        node.classList.add('has-val');
      } else {
        node.textContent = '__________';
        node.classList.remove('has-val');
      }
    };
    setStatusUnderline('out-pre-status-mgr', d.statusManager);
    setStatusUnderline('out-pre-tgl-verif', d.tanggalVerifikasi);
    setStatusUnderline('out-pre-maker', d.maker);
  }

  // =========================================================================
  // FORM 2 & 3: FPPP EDITOR & EXACT EXCEL TABLE RENDERER
  // =========================================================================
  function buildFpppEditor(docKey, mountId, headingId, hasOsc) {
    const mount = document.getElementById(mountId);
    mount.replaceChildren();
    const d = state[docKey];
    const pfx = docKey;

    const form = document.createElement('form');
    form.id = `form-${pfx}`;
    form.setAttribute('aria-labelledby', headingId);
    form.action = '#';
    form.method = 'post';
    form.noValidate = true;

    const makeTextField = (labelTxt, propObj, propKey, opts = {}) => {
      const wrap = el('div', 'field');
      const id = `${pfx}-${propKey}-${Math.random().toString(36).slice(2, 7)}`;
      const lbl = el('label', '', labelTxt);
      lbl.htmlFor = id;
      const input = opts.multiline ? document.createElement('textarea') : document.createElement('input');
      if (!opts.multiline) input.type = 'text';
      else input.rows = opts.rows || 2;
      input.id = id;
      input.name = propKey;
      input.value = propObj[propKey] ?? '';
      if (opts.code) {
        input.setAttribute('autocorrect', 'off');
        input.setAttribute('autocapitalize', 'none');
        input.spellcheck = false;
      }
      if (opts.numeric) {
        input.inputMode = 'numeric';
      }
      if (opts.placeholder) {
        input.placeholder = opts.placeholder;
      }
      input.addEventListener('input', () => {
        propObj[propKey] = input.value;
        saveState();
        renderFpppSheet(docKey);
      });
      wrap.append(lbl, input);
      if (opts.hint) {
        const hintId = `${id}-hint`;
        const hintEl = el('span', 'field-hint', opts.hint);
        hintEl.id = hintId;
        input.setAttribute('aria-describedby', hintId);
        wrap.appendChild(hintEl);
      }
      return wrap;
    };

    // 1. Nomor Dokumen Section
    const fsNomor = el('fieldset', 'form-section');
    fsNomor.appendChild(el('legend', '', 'Nomor Dokumen FPPP'));

    const rowNo1 = el('div', 'field-grid-3');
    rowNo1.append(
      makeTextField('No. Urut', d, 'noUrut', { code: true, placeholder: '........' }),
      makeTextField('Nama Group', d, 'namaGroup', { placeholder: 'Misal: PAG / OSC' }),
      makeTextField('Nama Team', d, 'namaTeam', { placeholder: 'Misal: OAS' })
    );

    const rowNo2 = el('div', 'field-grid-2');
    // Bulan Romawi Select + Custom
    const blnWrap = el('div', 'field');
    const blnId = `${pfx}-romawiBulan`;
    const blnLbl = el('label', '', 'Romawi Bulan');
    blnLbl.htmlFor = blnId;
    const blnSel = document.createElement('select');
    blnSel.id = blnId;
    blnSel.name = 'romawiBulan';
    const emptyOpt = document.createElement('option');
    emptyOpt.value = '';
    emptyOpt.textContent = '-- Pilih Bulan --';
    blnSel.appendChild(emptyOpt);
    const monthNames = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    ROMAN_MONTHS.forEach((rom, idx) => {
      const opt = document.createElement('option');
      opt.value = rom;
      opt.textContent = `${rom} (${monthNames[idx]})`;
      if (d.romawiBulan === rom) opt.selected = true;
      blnSel.appendChild(opt);
    });
    blnSel.addEventListener('change', () => {
      d.romawiBulan = blnSel.value;
      saveState();
      renderFpppSheet(docKey);
    });
    blnWrap.append(blnLbl, blnSel);

    rowNo2.append(
      blnWrap,
      makeTextField('Tahun', d, 'tahun', { numeric: true, placeholder: '2026' })
    );

    fsNomor.append(
      rowNo1,
      rowNo2,
      makeTextField('Override Nomor Lengkap (Opsional)', d, 'nomorManual', {
        code: true,
        hint: 'Biarkan kosong untuk menyusun otomatis dari 5 kolom di atas.'
      })
    );
    form.appendChild(fsNomor);

    // 2. Identitas Vendor & Pembayaran
    const fsVendor = el('fieldset', 'form-section');
    fsVendor.appendChild(el('legend', '', 'Data Vendor & Rekening Tujuan'));
    fsVendor.append(
      makeTextField('Nama Vendor/Penerima', d, 'namaVendor'),
      makeTextField('No.SPK/PKS/PO/Keterangan (Jika Non Project)', d, 'noSpk', { code: true, placeholder: '-' }),
      makeTextField('Jumlah (Rp.) Override Manual (Opsional)', d, 'jumlahManual', {
        numeric: true,
        hint: 'Kosongkan agar otomatis mengikuti nilai TOTAL tabel di bawah.'
      }),
      makeTextField('Nomor Rekening & a.n', d, 'rekening', {
        code: true,
        hint: 'Contoh: BCA 1234567890 a.n PT Contoh'
      })
    );
    form.appendChild(fsVendor);

    // 3. Tabel Rincian Item & Pajak
    const fsItems = el('fieldset', 'form-section');
    fsItems.appendChild(el('legend', '', 'Rincian Tagihan / Invoice'));

    const itemsListWrap = el('div', '');
    const renderItemsEditor = () => {
      itemsListWrap.replaceChildren();
      d.items.forEach((item, idx) => {
        const card = el('div', 'item-row-card');
        const head = el('div', 'item-row-card-head');
        head.appendChild(el('span', '', `Baris Item #${idx + 1}`));
        if (d.items.length > 1) {
          const delBtn = el('button', 'btn-chip', 'Hapus Baris');
          delBtn.type = 'button';
          delBtn.addEventListener('click', () => {
            d.items.splice(idx, 1);
            saveState();
            renderItemsEditor();
            renderFpppSheet(docKey);
          });
          head.appendChild(delBtn);
        }
        card.appendChild(head);

        card.appendChild(makeTextField('Deskripsi', item, 'deskripsi', { multiline: true, rows: 2 }));

        const g1 = el('div', 'field-grid-2');
        g1.append(
          makeTextField('Pilar', item, 'pilar'),
          makeTextField('Nomor Invoice', item, 'nomorInvoice', { code: true })
        );
        card.appendChild(g1);

        const g2 = el('div', 'field-grid-2');
        g2.append(
          makeTextField('Nama Project / Non Project', item, 'namaProject'),
          makeTextField('Periode', item, 'periode')
        );
        card.appendChild(g2);

        const g3 = el('div', 'field-grid-2');
        g3.append(
          makeTextField('Unit Price (Rp.)', item, 'unitPrice', { numeric: true, placeholder: '0' }),
          makeTextField('Quantity (Unit)', item, 'quantity', { numeric: true, placeholder: '1' })
        );
        card.appendChild(g3);

        itemsListWrap.appendChild(card);
      });
    };
    renderItemsEditor();

    const addRowBtn = el('button', 'btn btn-secondary', '+ Tambah Baris Item');
    addRowBtn.type = 'button';
    addRowBtn.style.marginBlockEnd = '0.85rem';
    addRowBtn.addEventListener('click', () => {
      d.items.push({
        deskripsi: '',
        pilar: '',
        nomorInvoice: '',
        namaProject: '',
        periode: '',
        unitPrice: '',
        quantity: ''
      });
      saveState();
      renderItemsEditor();
      renderFpppSheet(docKey);
    });

    const taxGrid = el('div', 'field-grid-2');
    const ppnField = makeTextField('PPN (Rp.)', d, 'ppn', { numeric: true, placeholder: 'Opsional' });
    const pphField = makeTextField('PPh (Rp. / gunakan minus utk potongan)', d, 'pph', { numeric: true, placeholder: 'Misal: -200000' });
    taxGrid.append(ppnField, pphField);

    const taxQuickBar = el('div', 'bulk-actions');
    taxQuickBar.style.marginBlockTop = '0.4rem';
    const btnPpn11 = el('button', 'btn-chip', 'Hitung PPN 11% Otomatis');
    btnPpn11.type = 'button';
    btnPpn11.addEventListener('click', () => {
      const { subTotal } = computeFpppTotals(d);
      d.ppn = String(Math.round(subTotal * 0.11));
      saveState();
      buildFpppEditor(docKey, mountId, headingId, hasOsc);
      renderFpppSheet(docKey);
    });
    const btnClearTax = el('button', 'btn-chip', 'Kosongkan PPN & PPh');
    btnClearTax.type = 'button';
    btnClearTax.addEventListener('click', () => {
      d.ppn = '';
      d.pph = '';
      saveState();
      buildFpppEditor(docKey, mountId, headingId, hasOsc);
      renderFpppSheet(docKey);
    });
    taxQuickBar.append(btnPpn11, btnClearTax);

    fsItems.append(itemsListWrap, addRowBtn, taxGrid, taxQuickBar);
    form.appendChild(fsItems);

    // 4. Lampiran Dokumen
    const fsLampiran = el('fieldset', 'form-section');
    fsLampiran.appendChild(el('legend', '', 'Lampiran Dokumen (Tanda √)'));

    const checkGrid = el('div', 'check-grid-2');
    const checkDefs = [
      ['invoice', 'Invoice'],
      ['spkPksBakp', 'SPK/PKS/BAKP'],
      ['fakturPajak', 'Faktur Pajak'],
      ['recurring', 'Recurring'],
      ['ba', 'BA'],
      ['b2bCheck', 'B2B (Tanda √)'],
      ['jaminan', 'Jaminan'],
      ['jatuhTempoCheck', 'Jatuh Tempo (Tanda √)'],
      ['po', 'PO']
    ];

    checkDefs.forEach(([key, labelTxt]) => {
      const itemWrap = el('div', 'check-item');
      const cid = `${pfx}-chk-${key}`;
      const chk = document.createElement('input');
      chk.type = 'checkbox';
      chk.id = cid;
      chk.name = key;
      chk.checked = Boolean(d.lampiran[key]);
      chk.addEventListener('change', () => {
        d.lampiran[key] = chk.checked;
        saveState();
        renderFpppSheet(docKey);
      });
      const lbl = el('label', '', labelTxt);
      lbl.htmlFor = cid;
      itemWrap.append(chk, lbl);
      checkGrid.appendChild(itemWrap);
    });
    fsLampiran.appendChild(checkGrid);

    const extraLampGrid = el('div', 'field-grid-2');
    extraLampGrid.style.marginBlockStart = '0.75rem';
    extraLampGrid.append(
      makeTextField('Isi Kotak B2B (Opsional Tgl)', d.lampiran, 'b2bText', { placeholder: 'Atau centang √ di atas' }),
      makeTextField('Isi Kotak Jatuh Tempo (Opsional)', d.lampiran, 'jatuhTempoText', { placeholder: 'Atau centang √ di atas' })
    );
    fsLampiran.append(
      extraLampGrid,
      makeTextField('Dokumen Lain-lain', d.lampiran, 'dokumenLain')
    );
    form.appendChild(fsLampiran);

    // 5. Verifikasi OSC (Only if hasOsc === true)
    if (hasOsc) {
      const fsOsc = el('fieldset', 'form-section');
      fsOsc.appendChild(el('legend', '', 'Verifikasi Operation Support Center (OSC)'));
      fsOsc.appendChild(el('p', 'section-note', 'Opsional — kosongkan bila diisi manual setelah dicetak.'));
      const gOsc1 = el('div', 'field-grid-2');
      gOsc1.append(
        makeTextField('Disetujui Oleh (Nama)', d, 'oscDisetujuiNama'),
        makeTextField('Tanggal Disetujui', d, 'oscDisetujuiTgl')
      );
      const gOsc2 = el('div', 'field-grid-2');
      gOsc2.append(
        makeTextField('Diperiksa Oleh (Nama)', d, 'oscDiperiksaNama'),
        makeTextField('Tanggal Diperiksa', d, 'oscDiperiksaTgl')
      );
      fsOsc.append(gOsc1, gOsc2);
      form.appendChild(fsOsc);
    }

    // 6. PAG Signature Section
    const fsPag = el('fieldset', 'form-section');
    fsPag.appendChild(el('legend', '', 'Kolom PAG (Signer, Checker, Maker)'));
    fsPag.appendChild(el('p', 'section-note', 'Opsional — isi Nama Jelas & Tanggal bila ingin langsung tercetak.'));

    const gPag1 = el('div', 'field-grid-2');
    gPag1.append(
      makeTextField('Nama Signer', d, 'pagSignerNama'),
      makeTextField('Tanggal Signer', d, 'pagSignerTgl')
    );
    const gPag2 = el('div', 'field-grid-2');
    gPag2.append(
      makeTextField('Nama Checker', d, 'pagCheckerNama'),
      makeTextField('Tanggal Checker', d, 'pagCheckerTgl')
    );
    const gPag3 = el('div', 'field-grid-2');
    gPag3.append(
      makeTextField('Nama Maker', d, 'pagMakerNama'),
      makeTextField('Tanggal Maker', d, 'pagMakerTgl')
    );
    fsPag.append(gPag1, gPag2, gPag3);
    form.appendChild(fsPag);

    // 7. Finance Team Section
    const fsFin = el('fieldset', 'form-section');
    fsFin.appendChild(el('legend', '', 'Finance Team (Opsional)'));

    const finRadios = [
      ['', 'Belum dipilih (Kosong)'],
      ['dana_project', 'Ketersediaan Dana (Project)'],
      ['anggaran_cukup', 'Anggaran Cukup'],
      ['anggaran_tidak_cukup', 'Anggaran Tidak Cukup'],
      ['tidak_dianggarkan', 'Tidak Dianggarkan']
    ];
    const finRadioList = el('div', 'checklist-editor');
    finRadioList.style.marginBlockEnd = '0.75rem';
    finRadios.forEach(([val, labelTxt], idx) => {
      const wrap = el('div', 'check-item');
      const rid = `${pfx}-fin-rad-${idx}`;
      const rad = document.createElement('input');
      rad.type = 'radio';
      rad.name = `${pfx}_fin_budget`;
      rad.id = rid;
      rad.value = val;
      rad.checked = (d.finBudgetStatus || '') === val;
      rad.addEventListener('change', () => {
        d.finBudgetStatus = val;
        saveState();
        renderFpppSheet(docKey);
      });
      const lbl = el('label', '', labelTxt);
      lbl.htmlFor = rid;
      wrap.append(rad, lbl);
      finRadioList.appendChild(wrap);
    });
    fsFin.append(
      finRadioList,
      makeTextField('Diverifikasi Oleh', d, 'finDiverifikasi'),
      makeTextField('Keterangan Finance', d, 'finKeterangan', { multiline: true, rows: 2 })
    );
    form.appendChild(fsFin);

    const submitBar = el('div', 'form-submit-bar form-submit-grid');
    const dlBtn = el('button', 'btn btn-success btn-full js-download-pdf-btn', 'Save / Download PDF');
    dlBtn.type = 'button';
    dlBtn.addEventListener('click', downloadActivePdf);

    const submitBtn = el('button', 'btn btn-primary btn-full', 'Cetak Langsung');
    submitBtn.type = 'submit';
    submitBar.append(dlBtn, submitBtn);
    form.appendChild(submitBar);

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      triggerPrintAndRecord();
    });

    mount.appendChild(form);
  }

  function formatNomorHeader(d, showPlaceholders) {
    if (d.nomorManual && d.nomorManual.trim()) {
      const manual = d.nomorManual.trim();
      return manual.toLowerCase().startsWith('nomor') ? manual : `Nomor  :${manual}`;
    }
    const anyFilled = [d.noUrut, d.namaGroup, d.namaTeam, d.romawiBulan, d.tahun].some((x) => (x || '').trim() !== '');
    if (!anyFilled && showPlaceholders) {
      return 'Nomor  :......../(Nama Group)/(Nama Team)/(Romawi Bulan)/(Tahun)';
    }
    const p1 = (d.noUrut || '').trim() || '........';
    const p2 = (d.namaGroup || '').trim() || (showPlaceholders ? '(Nama Group)' : '........');
    const p3 = (d.namaTeam || '').trim() || (showPlaceholders ? '(Nama Team)' : '........');
    const p4 = (d.romawiBulan || '').trim() || (showPlaceholders ? '(Romawi Bulan)' : '....');
    const p5 = (d.tahun || '').trim() || (showPlaceholders ? '(Tahun)' : '....');
    return `Nomor  :${p1}/${p2}/${p3}/${p4}/${p5}`;
  }

  function renderFpppSheet(docKey) {
    const hasOsc = docKey === 'fppp_osc';
    const container = document.getElementById(hasOsc ? 'render-fppp-osc' : 'render-fppp-pag');
    if (!container) return;

    const d = state[docKey];
    const showPh = state.showPlaceholders;
    const { lineTotals, subTotal, ppnVal, pphVal, grandTotal } = computeFpppTotals(d);

    const table = el('table', 'fppp-grid-table');

    // Exact 10-column Excel B..K proportions
    const colgroup = document.createElement('colgroup');
    ['b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k'].forEach((colLetter) => {
      colgroup.appendChild(el('col', `fppp-col-${colLetter}`));
    });
    table.appendChild(colgroup);

    const tbody = document.createElement('tbody');

    // Row 1: Title + Konekta Logo at B1:C2
    const tr1 = document.createElement('tr');
    const tdTitle = el('td', 'fppp-title-cell', '');
    tdTitle.colSpan = 10;
    const headerWrap = el('div', 'fppp-header-wrap');
    const logoImg = document.createElement('img');
    logoImg.src = 'assets/konekta-logo.png';
    logoImg.alt = 'Konekta';
    logoImg.width = 1024;
    logoImg.height = 288;
    logoImg.className = 'fppp-header-logo';
    const titleSpan = el('span', '', 'FORM PENGAJUAN PEMBAYARAN & PEMBUKUAN');
    headerWrap.append(logoImg, titleSpan);
    tdTitle.appendChild(headerWrap);
    tr1.appendChild(tdTitle);
    tbody.appendChild(tr1);

    // Row 2: Nomor
    const tr2 = document.createElement('tr');
    const tdNomor = el('td', 'fppp-nomor-cell', formatNomorHeader(d, showPh));
    tdNomor.colSpan = 10;
    tr2.appendChild(tdNomor);
    tbody.appendChild(tr2);

    // Row 3: Spacer
    const makeSpacer = (cls = 'fppp-spacer-sm') => {
      const tr = el('tr', cls);
      const td = document.createElement('td');
      td.colSpan = 10;
      tr.appendChild(td);
      return tr;
    };
    tbody.appendChild(makeSpacer('fppp-spacer-sm'));

    // Row 4: Nama Vendor/Penerima
    const tr4 = document.createElement('tr');
    const tdLbl4 = el('td', 'fppp-meta-lbl', 'Nama Vendor/Penerima');
    tdLbl4.colSpan = 3;
    const vendorTxt = (d.namaVendor || '').trim()
      ? `: ${d.namaVendor.trim()}`
      : (showPh ? ': (Nama Vendor / Penerima )' : ': ');
    const tdVal4 = el('td', 'fppp-meta-val', vendorTxt);
    tdVal4.colSpan = 6;
    tr4.append(tdLbl4, tdVal4, el('td', '', ''));
    tbody.appendChild(tr4);

    // Row 5 & 6: No.SPK/PKS/PO/Keterangan (Jika Non Project)
    const tr5 = document.createElement('tr');
    const tdLbl5 = el('td', 'fppp-meta-lbl-top', 'No.SPK/PKS/PO/Keterangan (Jika Non Project)');
    tdLbl5.colSpan = 3;
    tdLbl5.rowSpan = 2;
    const spkTxt = (d.noSpk || '').trim() ? `: ${d.noSpk.trim()}` : ': -';
    const tdVal5 = el('td', 'fppp-meta-val', spkTxt);
    tdVal5.colSpan = 6;
    tr5.append(tdLbl5, tdVal5, el('td', '', ''));
    tbody.appendChild(tr5);

    const tr6 = document.createElement('tr');
    const tdVal6 = el('td', '', '');
    tdVal6.colSpan = 6;
    tdVal6.style.blockSize = '3.2mm';
    tr6.append(tdVal6, el('td', '', ''));
    tbody.appendChild(tr6);

    // Row 7: Jumlah (Rp.)
    const tr7 = document.createElement('tr');
    const tdLbl7 = el('td', 'fppp-meta-lbl', 'Jumlah (Rp.)');
    tdLbl7.colSpan = 3;
    let jumlahDisplay = '';
    if ((d.jumlahManual || '').trim()) {
      const rawJml = d.jumlahManual.trim();
      const parsedManual = parseNumber(rawJml);
      jumlahDisplay = rawJml.toLowerCase().includes('rp')
        ? `: ${rawJml}`
        : `: Rp ${ parsedManual ? formatIdNumber(parsedManual) : rawJml }`;
    } else if (grandTotal !== 0) {
      jumlahDisplay = `: Rp ${formatIdNumber(grandTotal)}`;
    } else {
      jumlahDisplay = showPh ? ': Rp X.000.000' : ': Rp ';
    }
    const tdVal7 = el('td', 'fppp-meta-val-jumlah', jumlahDisplay);
    tdVal7.colSpan = 6;
    tr7.append(tdLbl7, tdVal7, el('td', '', ''));
    tbody.appendChild(tr7);

    // Row 8: Nomor Rekening & a.n
    const tr8 = document.createElement('tr');
    const tdLbl8 = el('td', 'fppp-meta-lbl', 'Nomor Rekening & a.n');
    tdLbl8.colSpan = 3;
    const rekTxt = (d.rekening || '').trim()
      ? `: ${d.rekening.trim()}`
      : (showPh ? ': Rekening Tujuan & Atas Nama' : ': ');
    const tdVal8 = el('td', 'fppp-meta-val', rekTxt);
    tdVal8.colSpan = 6;
    tr8.append(tdLbl8, tdVal8, el('td', '', ''));
    tbody.appendChild(tr8);

    // Row 9: Spacer
    tbody.appendChild(makeSpacer('fppp-spacer-md'));

    // Row 10 & 11: Blue Table Header
    const tr10 = document.createElement('tr');
    const makeTh = (txt, colSpan, rowSpan, extraCls = '') => {
      const th = el('th', `fppp-th ${extraCls}`.trim(), txt);
      if (colSpan > 1) th.colSpan = colSpan;
      if (rowSpan > 1) th.rowSpan = rowSpan;
      return th;
    };
    tr10.append(
      makeTh('NO.', 1, 2, 'bd-l-med bd-r-med bd-t-med bd-b-med'),
      makeTh('DESKRIPSI', 1, 2, 'bd-l-med bd-r-med bd-t-med bd-b-thin'),
      makeTh('PILAR', 1, 2, 'bd-l-med bd-r-med bd-t-med bd-b-thin'),
      makeTh('NOMOR INVOICE', 1, 2, 'bd-l-med bd-r-med bd-t-med bd-b-thin'),
      makeTh('NAMA PROJECT /NON PROJECT', 2, 2, 'bd-l-med bd-r-med bd-t-med bd-b-thin'),
      makeTh('PERIODE', 1, 2, 'bd-l-med bd-r-med bd-t-med bd-b-med'),
      makeTh('UNIT PRICE', 1, 1, 'bd-l-med bd-r-med bd-t-med bd-b-med'),
      makeTh('QUANTITY', 1, 1, 'bd-l-med bd-r-med bd-t-med bd-b-med'),
      makeTh('TOTAL', 1, 1, 'bd-l-med bd-r-med bd-t-med bd-b-med')
    );
    tbody.appendChild(tr10);

    const tr11 = document.createElement('tr');
    tr11.append(
      makeTh('(Rp.)', 1, 1, 'bd-l-med bd-r-med bd-t-med bd-b-med'),
      makeTh('(Unit)', 1, 1, 'bd-l-med bd-r-med bd-t-med bd-b-med'),
      makeTh('( Rp )', 1, 1, 'bd-l-med bd-r-med bd-t-med bd-b-med')
    );
    tbody.appendChild(tr11);

    // Row 12+: Item Rows
    const compactHeight = d.items.length > 1 ? `${Math.max(6.5, 13.5 / d.items.length)}mm` : '';
    d.items.forEach((item, idx) => {
      const trItem = el('tr', 'fppp-item-row');
      const tdNo = el('td', 'bd-l-med bd-r-med bd-t-med bd-b-med fppp-center', String(idx + 1));
      const tdDesc = el('td', 'bd-l-med bd-r-med bd-t-thin bd-b-med fppp-left', item.deskripsi);
      const tdPilar = el('td', 'bd-l-med bd-r-med bd-t-thin bd-b-med fppp-center', item.pilar);
      const tdInv = el('td', 'bd-l-med bd-r-med bd-t-thin bd-b-med fppp-center', item.nomorInvoice);
      const tdProj = el('td', 'bd-l-med bd-r-med bd-t-thin bd-b-med fppp-project-cell', item.namaProject);
      tdProj.colSpan = 2;
      const tdPer = el('td', 'bd-l-med bd-r-med bd-t-med bd-b-med fppp-center', item.periode);

      const upNum = parseNumber(item.unitPrice);
      const upStr = String(item.unitPrice).trim() !== '' ? formatIdNumber(upNum) : '';
      const tdUp = el('td', `bd-l-med bd-r-med bd-t-med bd-b-med ${upStr ? 'fppp-num-right' : 'fppp-center'}`, upStr);

      const tdQty = el('td', 'bd-l-med bd-r-med bd-t-med bd-b-med fppp-center', String(item.quantity).trim());

      const lt = lineTotals[idx] || 0;
      const tdTot = el(
        'td',
        `bd-l-med bd-r-med bd-t-med bd-b-med ${lt !== 0 ? 'fppp-num-right' : 'fppp-center'}`,
        formatIdNumber(lt)
      );

      if (compactHeight) {
        [tdNo, tdDesc, tdPilar, tdInv, tdProj, tdPer, tdUp, tdQty, tdTot].forEach((cell) => {
          cell.style.blockSize = compactHeight;
          cell.style.minBlockSize = compactHeight;
        });
      }

      trItem.append(tdNo, tdDesc, tdPilar, tdInv, tdProj, tdPer, tdUp, tdQty, tdTot);
      tbody.appendChild(trItem);
    });

    // Summary Rows: SUB TOTAL, PPN, PPh, TOTAL
    const makeSummaryRow = (labelTxt, valTxt, isLast = false) => {
      const tr = document.createElement('tr');
      const bCls = isLast ? 'bd-l-med bd-r-med bd-b-med' : 'bd-l-med bd-r-med';
      const midCls = isLast ? 'bd-b-med' : '';
      const jCls = `fppp-bold fppp-center ${isLast ? 'bd-b-med' : ''}`.trim();
      const hasNonZero = valTxt !== '' && valTxt !== '0';
      const kCls = `bd-l-med bd-r-med ${isLast ? 'bd-b-med fppp-bold' : ''} ${hasNonZero ? 'fppp-num-right' : 'fppp-center'}`.trim();

      const tdB = el('td', bCls, '');
      const tdMid = el('td', midCls, '');
      tdMid.colSpan = 7;
      const tdJ = el('td', jCls, labelTxt);
      const tdK = el('td', kCls, valTxt);
      tr.append(tdB, tdMid, tdJ, tdK);
      return tr;
    };

    tbody.appendChild(makeSummaryRow(' SUB TOTAL ', formatIdNumber(subTotal), false));
    tbody.appendChild(makeSummaryRow('PPN', String(d.ppn).trim() !== '' ? formatIdNumber(ppnVal) : '', false));
    tbody.appendChild(makeSummaryRow('PPh', String(d.pph).trim() !== '' ? formatIdNumber(pphVal) : '', false));
    tbody.appendChild(makeSummaryRow('TOTAL ', formatIdNumber(grandTotal), true));

    // Spacer Row 17
    tbody.appendChild(makeSpacer('fppp-spacer-sm'));

    // Row 18: Lampiran Dokumen Heading
    const tr18 = document.createElement('tr');
    const tdLampTitle = el('td', 'fppp-bold', 'Lampiran Dokumen');
    tdLampTitle.colSpan = 3;
    const tdLampRest = el('td', '', '');
    tdLampRest.colSpan = 7;
    tr18.append(tdLampTitle, tdLampRest);
    tbody.appendChild(tr18);

    // Rows 19..23: Checklist
    const makeLampRow = (leftNote, col1Text, col1Checked, col2Text, col2BoxCls, col2Val, isLastRow = false) => {
      const tr = document.createElement('tr');
      const tdLeft = el('td', '', leftNote);
      tdLeft.colSpan = 3;
      const tdE = el('td', '', col1Text);
      const tdF = el('td', 'fppp-check-box-blue', col1Checked ? '√' : '');
      const tdG = el('td', '', '');
      const tdHI = el('td', '', col2Text);
      tdHI.colSpan = 2;

      if (isLastRow) {
        const tdJK = el('td', '', col2Val);
        tdJK.colSpan = 2;
        tr.append(tdLeft, tdE, tdF, tdG, tdHI, tdJK);
      } else {
        const tdJ = el('td', col2BoxCls, col2Val);
        const tdK = el('td', '', '');
        tr.append(tdLeft, tdE, tdF, tdG, tdHI, tdJ, tdK);
      }
      return tr;
    };

    const b2bVal = (d.lampiran.b2bText || '').trim() || (d.lampiran.b2bCheck ? '√' : '');
    const jtVal = (d.lampiran.jatuhTempoText || '').trim() || (d.lampiran.jatuhTempoCheck ? '√' : '');

    tbody.appendChild(makeLampRow(
      '(Berikan tanda (√) utk dokumen',
      ': - Invoice', d.lampiran.invoice,
      ' - SPK/PKS/BAKP', 'fppp-check-box-blue', d.lampiran.spkPksBakp ? '√' : ''
    ));
    tbody.appendChild(makeLampRow(
      'yang dilampirkan)',
      '  - Faktur Pajak', d.lampiran.fakturPajak,
      ' - Recurring', 'fppp-check-box-blue', d.lampiran.recurring ? '√' : ''
    ));
    tbody.appendChild(makeLampRow(
      '',
      ' - BA', d.lampiran.ba,
      ' - B2B (tgl bayar client)', 'fppp-check-box-white', b2bVal
    ));
    tbody.appendChild(makeLampRow(
      '',
      ' - Jaminan', d.lampiran.jaminan,
      ' - Jatuh Tempo Bayar', 'fppp-check-box-white', jtVal
    ));
    tbody.appendChild(makeLampRow(
      '',
      ' - PO', d.lampiran.po,
      ' - Dokumen Lain-lain :', '', d.lampiran.dokumenLain || '', true
    ));

    // Optional Verifikasi Operation Support Center (OSC) Block
    if (hasOsc) {
      tbody.appendChild(makeSpacer('fppp-spacer-sm'));

      const trOscHead = document.createElement('tr');
      const tdOscHead = el('td', 'fppp-bg-blue bd-thin-all fppp-bold', 'Verifikasi Operation Support Center (OSC)');
      tdOscHead.colSpan = 4;
      const tdOscEmpty1 = el('td', '', '');
      tdOscEmpty1.colSpan = 6;
      trOscHead.append(tdOscHead, tdOscEmpty1);
      tbody.appendChild(trOscHead);

      const trOscSub = document.createElement('tr');
      const tdOscDis = el('td', 'fppp-bg-blue bd-thin-all fppp-bold fppp-center', 'Disetujui Oleh :');
      tdOscDis.colSpan = 2;
      const tdOscDip = el('td', 'fppp-bg-blue bd-thin-all fppp-bold fppp-center', 'Diperiksa Oleh :');
      tdOscDip.colSpan = 2;
      const tdOscEmpty2 = el('td', '', '');
      tdOscEmpty2.colSpan = 6;
      trOscSub.append(tdOscDis, tdOscDip, tdOscEmpty2);
      tbody.appendChild(trOscSub);

      const trOscSign = document.createElement('tr');
      const tdOscSign1 = el('td', 'bd-thin-all fppp-osc-sign-space', d.oscDisetujuiNama || '');
      tdOscSign1.colSpan = 2;
      const tdOscSign2 = el('td', 'bd-thin-all fppp-osc-sign-space', d.oscDiperiksaNama || '');
      tdOscSign2.colSpan = 2;
      const tdOscEmpty3 = el('td', '', '');
      tdOscEmpty3.colSpan = 6;
      trOscSign.append(tdOscSign1, tdOscSign2, tdOscEmpty3);
      tbody.appendChild(trOscSign);

      const trOscDate = document.createElement('tr');
      const tdOscTgl1 = el('td', 'bd-thin-all', `Tanggal : ${d.oscDisetujuiTgl || ''}`);
      tdOscTgl1.colSpan = 2;
      const tdOscTgl2 = el('td', 'bd-thin-all', `Tanggal : ${d.oscDiperiksaTgl || ''}`);
      tdOscTgl2.colSpan = 2;
      const tdOscEmpty4 = el('td', '', '');
      tdOscEmpty4.colSpan = 6;
      trOscDate.append(tdOscTgl1, tdOscTgl2, tdOscEmpty4);
      tbody.appendChild(trOscDate);
    }

    // PAG Signature Block
    const trPagNote = document.createElement('tr');
    const tdPagNote = el('td', 'fppp-center fppp-bold-italic', '(TANDA TANGAN, NAMA JELAS, DAN TANGGAL)');
    tdPagNote.colSpan = 10;
    tdPagNote.style.fontSize = '7.8pt';
    tdPagNote.style.paddingBlock = '1.2mm 0.6mm';
    trPagNote.appendChild(tdPagNote);
    tbody.appendChild(trPagNote);

    const trPagBar = document.createElement('tr');
    // Preserve exact spelling in each template: 'Asset' (with OSC) vs 'Aset' (without OSC)
    const pagTitleText = hasOsc
      ? 'Procurement, Asset Management & General Affair Group(PAG)'
      : 'Procurement, Aset Management & General Affair Group(PAG)';
    const tdPagBar = el('td', 'fppp-bg-blue bd-thin-all fppp-bold-italic', pagTitleText);
    tdPagBar.colSpan = 10;
    trPagBar.appendChild(tdPagBar);
    tbody.appendChild(trPagBar);

    const trPagRoles = document.createElement('tr');
    const tdRoleSigner = el('td', 'fppp-bg-blue bd-thin-all fppp-bold fppp-center', 'Signer');
    tdRoleSigner.colSpan = 3;
    const tdRoleChecker = el('td', 'fppp-bg-blue bd-thin-all fppp-bold fppp-center', 'Checker');
    tdRoleChecker.colSpan = 4;
    const tdRoleMaker = el('td', 'fppp-bg-blue bd-thin-all fppp-bold fppp-center', 'Maker');
    tdRoleMaker.colSpan = 3;
    trPagRoles.append(tdRoleSigner, tdRoleChecker, tdRoleMaker);
    tbody.appendChild(trPagRoles);

    const trPagSpace = document.createElement('tr');
    const tdSp1 = el('td', 'bd-thin-all fppp-pag-sign-space', '');
    tdSp1.colSpan = 3;
    const tdSp2 = el('td', 'bd-thin-all fppp-pag-sign-space', '');
    tdSp2.colSpan = 4;
    const tdSp3 = el('td', 'bd-thin-all fppp-pag-sign-space', '');
    tdSp3.colSpan = 3;
    if (!hasOsc) {
      tdSp1.style.blockSize = '21mm';
      tdSp2.style.blockSize = '21mm';
      tdSp3.style.blockSize = '21mm';
    }
    trPagSpace.append(tdSp1, tdSp2, tdSp3);
    tbody.appendChild(trPagSpace);

    const trPagNames = document.createElement('tr');
    const tdNm1 = el('td', 'bd-thin-all fppp-pag-name-cell', d.pagSignerNama || '');
    tdNm1.colSpan = 3;
    const tdNm2 = el('td', 'bd-thin-all fppp-pag-name-cell', d.pagCheckerNama || '');
    tdNm2.colSpan = 4;
    const tdNm3 = el('td', 'bd-thin-all fppp-pag-name-cell', d.pagMakerNama || '');
    tdNm3.colSpan = 3;
    trPagNames.append(tdNm1, tdNm2, tdNm3);
    tbody.appendChild(trPagNames);

    const trPagDates = document.createElement('tr');
    const tdDt1 = el('td', 'bd-thin-all', `Tanggal: ${d.pagSignerTgl || ''}`);
    tdDt1.colSpan = 3;
    const tdDt2 = el('td', 'bd-thin-all', `Tanggal: ${d.pagCheckerTgl || ''}`);
    tdDt2.colSpan = 4;
    const tdDt3 = el('td', 'bd-thin-all', `Tanggal: ${d.pagMakerTgl || ''}`);
    tdDt3.colSpan = 3;
    trPagDates.append(tdDt1, tdDt2, tdDt3);
    tbody.appendChild(trPagDates);

    // Dashed Cut Line Row
    const trCut = document.createElement('tr');
    const tdCut = el(
      'td',
      'fppp-cut-line',
      '----------------------------------------------------------------------------------------------------------------------------------'
    );
    tdCut.colSpan = 10;
    trCut.appendChild(tdCut);
    tbody.appendChild(trCut);

    // Finance Team Header (Columns B..I, leaving J..K blank)
    const trFinHead = document.createElement('tr');
    const tdFinTitle = el('td', 'fppp-bg-blue bd-l-med bd-t-med bd-b-thin fppp-bold', 'Finance Team');
    tdFinTitle.colSpan = 2;
    const tdFinVerif = el('td', 'fppp-bg-blue bd-l-thin bd-r-med bd-t-med bd-b-thin fppp-bold', 'Diverifikasi Oleh :');
    tdFinVerif.colSpan = 3;
    const tdFinKet = el('td', 'fppp-bg-blue bd-l-med bd-r-med bd-t-med bd-b-thin fppp-bold fppp-center', 'Keterangan :');
    tdFinKet.colSpan = 3;
    const tdFinRest = el('td', '', '');
    tdFinRest.colSpan = 2;
    trFinHead.append(tdFinTitle, tdFinVerif, tdFinKet, tdFinRest);
    tbody.appendChild(trFinHead);

    // Finance Team Body (9 sub-rows matching Excel rows 42..50 / 36..44)
    const trFinSub1 = el('tr', 'fppp-fin-top-gap');
    const tdFinGapTop = el('td', 'bd-l-med', '');
    tdFinGapTop.colSpan = 2;

    const tdFinVerifBody = el('td', 'bd-l-thin bd-r-med bd-t-thin bd-b-med fppp-fin-verif-cell', d.finDiverifikasi || '');
    tdFinVerifBody.colSpan = 3;
    tdFinVerifBody.rowSpan = 9;

    const tdFinKetBody = el('td', 'bd-l-med bd-r-med bd-t-thin bd-b-med fppp-fin-ket-cell', d.finKeterangan || '');
    tdFinKetBody.colSpan = 3;
    tdFinKetBody.rowSpan = 9;

    const tdFinRightBlank = el('td', '', '');
    tdFinRightBlank.colSpan = 2;
    tdFinRightBlank.rowSpan = 9;

    trFinSub1.append(tdFinGapTop, tdFinVerifBody, tdFinKetBody, tdFinRightBlank);
    tbody.appendChild(trFinSub1);

    const finOptions = [
      ['dana_project', ' Ketersediaan Dana (Project)'],
      ['anggaran_cukup', ' Anggaran Cukup'],
      ['anggaran_tidak_cukup', ' Anggaran Tidak Cukup'],
      ['tidak_dianggarkan', ' Tidak Dianggarkan']
    ];

    finOptions.forEach(([val, lblTxt], idx) => {
      const trOpt = document.createElement('tr');
      const tdBox = el('td', 'fppp-fin-box', d.finBudgetStatus === val ? '√' : '');
      const tdLbl = el('td', 'fppp-fin-lbl', lblTxt);
      trOpt.append(tdBox, tdLbl);
      tbody.appendChild(trOpt);

      const isBottom = idx === finOptions.length - 1;
      const trGap = el('tr', 'fppp-fin-gap');
      const tdGap = el('td', isBottom ? 'bd-l-med bd-b-med' : 'bd-l-med', '');
      tdGap.colSpan = 2;
      trGap.appendChild(tdGap);
      tbody.appendChild(trGap);
    });

    table.appendChild(tbody);
    container.replaceChildren(table);
  }

  // =========================================================================
  // PREVIEW SCALING, CROSS-FORM SYNC, RESET & PRINT CONTROLS
  // =========================================================================
  function applyPreviewScale() {
    const zoomSelect = document.getElementById('preview-zoom');
    const viewport = document.getElementById('paper-viewport');
    const stage = document.getElementById('paper-stage');
    const pane = document.querySelector('.preview-pane');
    const activeSheet = sheets[state.activeDoc];
    if (!zoomSelect || !viewport || !stage || !pane || !activeSheet) return;

    const mode = zoomSelect.value;
    const isMobileLayout = window.matchMedia('(max-width: 1024px)').matches;
    const padAllowance = isMobileLayout ? 24 : 48;
    const availableWidth = Math.max(280, pane.clientWidth - padAllowance);

    // Unscaled A4 dimensions in CSS px (~794 x 1123)
    const sheetW = activeSheet.offsetWidth || 794;
    const sheetH = activeSheet.offsetHeight || 1123;

    let scale = 1;
    if (mode === 'fit') {
      scale = Math.min(1, Math.max(0.32, availableWidth / sheetW));
    } else {
      scale = parseFloat(mode) || 1;
    }

    stage.style.transform = scale === 1 ? 'none' : `scale(${scale})`;
    viewport.style.inlineSize = `${Math.ceil(sheetW * scale)}px`;
    viewport.style.blockSize = `${Math.ceil(sheetH * scale)}px`;
  }

  function syncCommonDataToActiveForm() {
    const target = state.activeDoc;

    // Pick best populated source among the other two documents
    const pre = state.prescreening;
    const osc = state.fppp_osc;
    const pag = state.fppp_pag;

    if (target === 'prescreening') {
      const src = (osc.namaVendor || osc.rekening || osc.noSpk || osc.items[0]?.nomorInvoice) ? osc : pag;
      const { grandTotal } = computeFpppTotals(src);
      if (src.namaVendor) pre.namaPerusahaan = src.namaVendor;
      if (src.rekening) pre.rekening = src.rekening;
      if (src.noSpk) pre.noSpk = src.noSpk;
      if (src.items[0]?.nomorInvoice) pre.invoiceNo = src.items[0].nomorInvoice;
      if (src.items[0]?.deskripsi && !pre.perihalSpk) pre.perihalSpk = src.items[0].deskripsi;
      if (grandTotal > 0) pre.nominalInvoice = `Rp ${formatIdNumber(grandTotal)}`;
      else if (src.jumlahManual) pre.nominalInvoice = src.jumlahManual;

      saveState();
      syncPrescreeningInputsFromState();
      renderPrescreeningSheet();
      announce('Data umum berhasil disalin ke Form Prescreening FPPP.');
    } else {
      const dst = state[target];
      const otherFppp = target === 'fppp_osc' ? pag : osc;
      const hasOtherFppp = Boolean(otherFppp.namaVendor || otherFppp.rekening || otherFppp.items[0]?.deskripsi);

      if (hasOtherFppp) {
        dst.noUrut = dst.noUrut || otherFppp.noUrut;
        dst.namaGroup = dst.namaGroup || otherFppp.namaGroup;
        dst.namaTeam = dst.namaTeam || otherFppp.namaTeam;
        dst.romawiBulan = dst.romawiBulan || otherFppp.romawiBulan;
        dst.tahun = dst.tahun || otherFppp.tahun;
        dst.namaVendor = otherFppp.namaVendor || dst.namaVendor;
        dst.noSpk = otherFppp.noSpk || dst.noSpk;
        dst.rekening = otherFppp.rekening || dst.rekening;
        dst.items = otherFppp.items.map((it) => ({ ...it }));
        dst.ppn = otherFppp.ppn;
        dst.pph = otherFppp.pph;
        dst.lampiran = { ...otherFppp.lampiran };
      } else {
        if (pre.namaPerusahaan) dst.namaVendor = pre.namaPerusahaan;
        if (pre.rekening) dst.rekening = pre.rekening;
        if (pre.noSpk) dst.noSpk = pre.noSpk;
        if (pre.invoiceNo) dst.items[0].nomorInvoice = pre.invoiceNo;
        if (pre.perihalSpk && !dst.items[0].deskripsi) dst.items[0].deskripsi = pre.perihalSpk;
        if (pre.nominalInvoice && !dst.items[0].unitPrice) {
          const nom = parseNumber(pre.nominalInvoice);
          if (nom > 0) {
            dst.items[0].unitPrice = String(nom);
            dst.items[0].quantity = dst.items[0].quantity || '1';
          }
        }
      }

      saveState();
      if (target === 'fppp_osc') {
        buildFpppEditor('fppp_osc', 'mount-fppp-osc', 'heading-form-osc', true);
      } else {
        buildFpppEditor('fppp_pag', 'mount-fppp-pag', 'heading-form-pag', false);
      }
      renderFpppSheet(target);
      announce('Data umum berhasil disalin ke form aktif.');
    }
  }

  function hasMeaningfulInput(docKey) {
    if (docKey === 'prescreening') {
      const d = state.prescreening;
      const textFields = [
        d.no, d.namaPerusahaan, d.rekening, d.noSpk, d.perihalSpk,
        d.invoiceNo, d.nominalInvoice, d.pic1, d.pic2,
        d.oscDiperiksa, d.oscDibuat, d.finDikonfirmasi, d.boxKeterangan,
        d.statusManager, d.tanggalVerifikasi, d.maker
      ];
      if (textFields.some((v) => String(v || '').trim() !== '')) return true;
      return d.docs.some((it) => it.vendor !== '' || (it.keterangan || '').trim() !== '');
    }
    if (docKey === 'fppp_osc' || docKey === 'fppp_pag') {
      const d = state[docKey];
      const textFields = [
        d.noUrut, d.namaGroup, d.namaTeam, d.romawiBulan, d.tahun, d.nomorManual,
        d.namaVendor, d.noSpk, d.jumlahManual, d.rekening, d.ppn, d.pph,
        d.oscDisetujuiNama, d.oscDiperiksaNama, d.pagSignerNama, d.pagCheckerNama, d.pagMakerNama,
        d.finBudgetStatus, d.finDiverifikasi, d.finKeterangan
      ];
      if (textFields.some((v) => String(v || '').trim() !== '')) return true;
      if (d.items.some((it) => Object.values(it).some((v) => String(v || '').trim() !== ''))) return true;
      return Object.values(d.lampiran).some((v) => v === true || (typeof v === 'string' && v.trim() !== ''));
    }
    return false;
  }

  let lastAutoPrintRecordTs = 0;

  function triggerPrintAndRecord() {
    if (state.activeDoc === 'dashboard') {
      selectDocTab(state.lastFormDoc || 'prescreening', false);
    }
    lastAutoPrintRecordTs = Date.now();
    if (window.KonektaCloud?.recordProcessedDocument) {
      window.KonektaCloud.recordProcessedDocument('printed', { silent: true });
    }
    window.print();
  }

  function resetActiveForm(skipConfirm = false) {
    const active = state.activeDoc === 'dashboard' ? (state.lastFormDoc || 'prescreening') : state.activeDoc;
    const docLabel = active === 'prescreening'
      ? 'Form Prescreening FPPP'
      : active === 'fppp_osc'
        ? 'Form FPPP (Dengan Verifikasi OSC)'
        : 'Form FPPP (Tanpa Verifikasi OSC)';

    if (!skipConfirm && !window.confirm(`Kosongkan isian pada ${docLabel} untuk mulai dokumen baru?`)) return;

    if (active === 'prescreening') {
      state.prescreening = createDefaultPrescreening();
      saveState();
      syncPrescreeningInputsFromState();
      renderPrescreeningSheet();
    } else if (active === 'fppp_osc') {
      state.fppp_osc = createDefaultFppp();
      saveState();
      buildFpppEditor('fppp_osc', 'mount-fppp-osc', 'heading-form-osc', true);
      renderFpppSheet('fppp_osc');
    } else {
      state.fppp_pag = createDefaultFppp();
      saveState();
      buildFpppEditor('fppp_pag', 'mount-fppp-pag', 'heading-form-pag', false);
      renderFpppSheet('fppp_pag');
    }

    if (window.KonektaCloud?.clearActiveLink) {
      window.KonektaCloud.clearActiveLink(active);
    }
    announce(`${docLabel} siap diisi untuk dokumen baru.`);
  }

  function buildPdfFilename() {
    const sanitize = (str) =>
      String(str || '')
        .trim()
        .replace(/[\\/:*?"<>|]+/g, '')
        .replace(/\s+/g, '_')
        .slice(0, 48);

    if (state.activeDoc === 'prescreening') {
      const suffix = sanitize(state.prescreening.namaPerusahaan || state.prescreening.invoiceNo);
      return suffix ? `Form_Prescreening_FPPP_${suffix}.pdf` : 'Form_Prescreening_FPPP.pdf';
    }
    if (state.activeDoc === 'fppp_osc') {
      const suffix = sanitize(state.fppp_osc.namaVendor || state.fppp_osc.items[0]?.nomorInvoice);
      return suffix ? `Form_FPPP_OSC_${suffix}.pdf` : 'Form_FPPP_Verifikasi_OSC.pdf';
    }
    const suffix = sanitize(state.fppp_pag.namaVendor || state.fppp_pag.items[0]?.nomorInvoice);
    return suffix ? `Form_FPPP_PAG_${suffix}.pdf` : 'Form_FPPP_Tanpa_OSC.pdf';
  }

  let isGeneratingPdf = false;

  async function downloadActivePdf() {
    if (isGeneratingPdf) return;
    const activeSheet = sheets[state.activeDoc];
    if (!activeSheet) return;

    if (typeof window.html2canvas !== 'function' || !window.jspdf?.jsPDF) {
      announce('Pustaka PDF belum siap, membuka dialog cetak sebagai alternatif.');
      window.print();
      return;
    }

    isGeneratingPdf = true;
    const topBtn = document.getElementById('btn-download-pdf');
    const topSpinner = topBtn?.querySelector('.loading-spinner');
    const topIcon = topBtn?.querySelector('.btn-pdf-icon');
    const topLabel = topBtn?.querySelector('.btn-pdf-label');
    const allPdfBtns = document.querySelectorAll('#btn-download-pdf, .js-download-pdf-btn');

    allPdfBtns.forEach((b) => { b.disabled = true; });
    if (topSpinner) topSpinner.hidden = false;
    if (topIcon) topIcon.style.display = 'none';
    if (topLabel) topLabel.textContent = 'Menyiapkan PDF...';
    announce('Sedang menyiapkan file PDF...');

    const sandbox = document.createElement('div');
    sandbox.style.cssText = 'position:fixed;left:-10000px;top:0;width:210mm;background:#ffffff;z-index:-1;pointer-events:none;';

    try {
      const clone = activeSheet.cloneNode(true);
      clone.removeAttribute('id');
      clone.classList.add('is-active-sheet');
      clone.style.boxShadow = 'none';
      clone.style.margin = '0';

      // Swap logo images to embedded data URI if available so canvas never taints even on file://
      const imgs = Array.from(clone.querySelectorAll('img'));
      await Promise.all(
        imgs.map(async (img) => {
          if (window.KONEKTA_LOGO_DATA_URI && img.getAttribute('src')?.includes('konekta-logo')) {
            img.src = window.KONEKTA_LOGO_DATA_URI;
          }
          try {
            if (img.decode) await img.decode();
          } catch {
            // Continue if decode resolves immediately
          }
        })
      );

      sandbox.appendChild(clone);
      document.body.appendChild(sandbox);

      const canvas = await window.html2canvas(clone, {
        scale: 3,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false,
        windowWidth: 1200
      });

      const imgData = canvas.toDataURL('image/jpeg', 0.96);
      const { jsPDF } = window.jspdf;
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
        compress: true
      });

      const pageW = 210;
      const pageH = 297;
      let renderW = pageW;
      let renderH = (canvas.height * pageW) / canvas.width;
      let offsetX = 0;

      // Fit cleanly onto 1 A4 page even if many item rows slightly exceed 297mm
      if (renderH > pageH + 0.5) {
        renderH = pageH;
        renderW = (canvas.width * pageH) / canvas.height;
        offsetX = (pageW - renderW) / 2;
      }

      pdf.addImage(imgData, 'JPEG', offsetX, 0, renderW, renderH, undefined, 'FAST');
      const filename = buildPdfFilename();
      pdf.save(filename);
      if (window.KonektaCloud?.recordProcessedDocument) {
        window.KonektaCloud.recordProcessedDocument('pdf', { silent: true });
      }
      announce(`File ${filename} berhasil diunduh dan dicatat ke Dashboard.`);
    } catch (err) {
      console.error('Gagal membuat PDF:', err);
      announce('Terjadi kendala saat membuat PDF.');
      window.alert('Gagal mengunduh PDF secara otomatis. Silakan gunakan tombol Cetak Dokumen -> Save as PDF.');
    } finally {
      if (sandbox.parentNode) sandbox.parentNode.removeChild(sandbox);
      allPdfBtns.forEach((b) => { b.disabled = false; });
      if (topSpinner) topSpinner.hidden = true;
      if (topIcon) topIcon.style.display = '';
      if (topLabel) topLabel.textContent = 'Save / Download PDF';
      isGeneratingPdf = false;
    }
  }

  // =========================================================================
  // INITIALIZATION
  // =========================================================================
  function init() {
    initTabs();

    const phToggle = document.getElementById('toggle-placeholders');
    phToggle.checked = state.showPlaceholders;
    phToggle.addEventListener('change', () => {
      state.showPlaceholders = phToggle.checked;
      saveState();
      renderFpppSheet('fppp_osc');
      renderFpppSheet('fppp_pag');
    });

    document.getElementById('preview-zoom').addEventListener('change', applyPreviewScale);
    window.addEventListener('resize', applyPreviewScale);

    // Ensure scale is reset right before browser print dialog captures layout
    window.addEventListener('beforeprint', () => {
      const viewport = document.getElementById('paper-viewport');
      const stage = document.getElementById('paper-stage');
      stage.style.transform = 'none';
      if (viewport) {
        viewport.style.inlineSize = '';
        viewport.style.blockSize = '';
      }
      // Also record keyboard Ctrl+P prints if form has meaningful input
      if (
        state.activeDoc !== 'dashboard' &&
        Date.now() - lastAutoPrintRecordTs > 3000 &&
        hasMeaningfulInput(state.activeDoc) &&
        window.KonektaCloud?.recordProcessedDocument
      ) {
        lastAutoPrintRecordTs = Date.now();
        window.KonektaCloud.recordProcessedDocument('printed', { silent: true });
      }
    });
    window.addEventListener('afterprint', applyPreviewScale);

    document.getElementById('btn-download-pdf').addEventListener('click', downloadActivePdf);
    document.querySelectorAll('.js-download-pdf-btn').forEach((btn) => {
      btn.addEventListener('click', downloadActivePdf);
    });
    document.getElementById('btn-print').addEventListener('click', triggerPrintAndRecord);
    document.getElementById('btn-sync-data').addEventListener('click', syncCommonDataToActiveForm);
    document.getElementById('btn-reset-form').addEventListener('click', () => resetActiveForm(false));

    const btnDashNew = document.getElementById('btn-dash-new-doc');
    if (btnDashNew) {
      btnDashNew.addEventListener('click', () => {
        const target = state.lastFormDoc || 'prescreening';
        selectDocTab(target, false);
        if (window.KonektaCloud?.hasActiveLink?.(target)) {
          resetActiveForm(true);
        }
      });
    }

    buildPrescreeningEditor();
    buildFpppEditor('fppp_osc', 'mount-fppp-osc', 'heading-form-osc', true);
    buildFpppEditor('fppp_pag', 'mount-fppp-pag', 'heading-form-pag', false);

    renderPrescreeningSheet();
    renderFpppSheet('fppp_osc');
    renderFpppSheet('fppp_pag');

    // Always direct initial page load to Dashboard as main home page
    selectDocTab('dashboard', false);
  }

  // Expose safe bridge for Cloud Firestore & Dashboard module
  window.KonektaApp = {
    getActiveDocKey() {
      return state.activeDoc;
    },

    getActiveSummary(overrideDocKey) {
      const docType = overrideDocKey || (state.activeDoc === 'dashboard' ? state.lastFormDoc : state.activeDoc) || 'prescreening';
      const hasInput = hasMeaningfulInput(docType);

      if (docType === 'prescreening') {
        const d = state.prescreening;
        const vendorName = (d.namaPerusahaan || '').trim();
        const nomor = (d.no || '').trim();
        const invoiceNo = (d.invoiceNo || '').trim();
        const totalAmount = Math.max(0, parseNumber(d.nominalInvoice));
        const title = vendorName
          ? `Prescreening — ${vendorName}`
          : (invoiceNo ? `Prescreening — Inv ${invoiceNo}` : 'Form Prescreening FPPP');
        return {
          docType,
          hasInput,
          title: title.slice(0, 200),
          nomor: nomor.slice(0, 150),
          vendorName: vendorName.slice(0, 200),
          invoiceNo: invoiceNo.slice(0, 150),
          totalAmount: Math.min(1000000000000, totalAmount),
          payloadJson: JSON.stringify(d)
        };
      }

      const d = state[docType];
      const { grandTotal } = computeFpppTotals(d);
      const manualAmt = parseNumber(d.jumlahManual);
      const totalAmount = Math.max(0, (d.jumlahManual || '').trim() ? manualAmt : grandTotal);
      const vendorName = (d.namaVendor || '').trim();
      const invoiceNo = (d.items[0]?.nomorInvoice || '').trim();
      const rawNomor = formatNomorHeader(d, false).replace(/^Nomor\s*:\s*/i, '').trim();
      const nomor = rawNomor.includes('......../........') ? '' : rawNomor;
      const prefix = docType === 'fppp_osc' ? 'FPPP (OSC)' : 'FPPP (PAG)';
      const title = vendorName
        ? `${prefix} — ${vendorName}`
        : (invoiceNo ? `${prefix} — Inv ${invoiceNo}` : `Form ${prefix}`);

      return {
        docType,
        hasInput,
        title: title.slice(0, 200),
        nomor: nomor.slice(0, 150),
        vendorName: vendorName.slice(0, 200),
        invoiceNo: invoiceNo.slice(0, 150),
        totalAmount: Math.min(1000000000000, totalAmount),
        payloadJson: JSON.stringify(d)
      };
    },

    loadFromCloud(docType, rawPayloadJson) {
      const parsed = JSON.parse(rawPayloadJson);
      if (docType === 'prescreening') {
        state.prescreening = mergePrescreening(parsed);
        saveState();
        syncPrescreeningInputsFromState();
        renderPrescreeningSheet();
        selectDocTab('prescreening', false);
      } else if (docType === 'fppp_osc') {
        state.fppp_osc = mergeFppp(parsed);
        saveState();
        buildFpppEditor('fppp_osc', 'mount-fppp-osc', 'heading-form-osc', true);
        renderFpppSheet('fppp_osc');
        selectDocTab('fppp_osc', false);
      } else if (docType === 'fppp_pag') {
        state.fppp_pag = mergeFppp(parsed);
        saveState();
        buildFpppEditor('fppp_pag', 'mount-fppp-pag', 'heading-form-pag', false);
        renderFpppSheet('fppp_pag');
        selectDocTab('fppp_pag', false);
      }
      announce('Dokumen dari Dashboard berhasil dimuat ke form.');
    },

    selectDocTab,
    resetActiveForm,
    announce
  };

  init();
})();
