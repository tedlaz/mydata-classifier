// Κοινή συμπεριφορά όλων των σελίδων. Τα επιμέρους scripts μένουν στο template τους.
(function () {
  const root = document.documentElement;

  // ---- Θέμα (μενού #theme-menu). Οι παλέτες πατάνε σε light/dark βάση. ----
  const PALETTE_BASE = { tokyo: 'dark', nord: 'dark', neon: 'dark', paper: 'light', solar: 'light', neonl: 'light', art: 'dark', artl: 'light', ted: 'dark', hn: 'light', hnd: 'dark' };
  function currentTheme() {
    return root.dataset.theme ||
      (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  }
  function syncTheme() {
    root.dataset.themeNow = currentTheme();
    const active = root.dataset.palette || root.dataset.themeNow;
    document.querySelectorAll('[data-theme-pick]').forEach(b =>
      b.setAttribute('aria-pressed', b.dataset.themePick === active));
  }
  syncTheme();
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', syncTheme);
  document.addEventListener('click', e => {
    const pick = e.target.closest('[data-theme-pick]');
    if (!pick) return;
    const next = pick.dataset.themePick;
    root.dataset.theme = PALETTE_BASE[next] || next;
    if (PALETTE_BASE[next]) root.dataset.palette = next; else delete root.dataset.palette;
    try { localStorage.setItem('theme', next); } catch (_) {}
    syncTheme();
    pick.closest('[popover]').hidePopover();
  });

  // ---- Μενού: μάζεμα/ξεδίπλωμα (desktop) με κλικ στο εικονίδιο της εφαρμογής ----
  document.addEventListener('click', e => {
    if (!e.target.closest('.sidebar [data-nav-mini]') || matchMedia('(max-width:1023px)').matches) return;
    e.preventDefault();
    const mini = !('navMini' in root.dataset);
    if (mini) root.dataset.navMini = ''; else delete root.dataset.navMini;
    try { mini ? localStorage.setItem('navMini', '1') : localStorage.removeItem('navMini'); } catch (_) {}
  });

  // ---- Εταιρεία: υποχρεωτικός λογιστής → η «Χρήση credentials λογιστή» ακολουθεί την «Αποστολή»·
  //      χωρίς υποχρεωτικό λογιστή μένει κλειστή· ακυρώσεις/απορρίψεις μόνο με «Αποστολή» (ίδιους κανόνες κρατά και ο server) ----
  function syncAcc(form) {
    const req = form.querySelector('[name=accountant_required]'), acc = form.querySelector('[name=use_accountant]'),
      send = form.querySelector('[name=allow_send]'), cancel = form.querySelector('[name=allow_cancel]');
    if (!req || !acc || !send || !cancel) return;
    acc.checked = req.checked && send.checked;  // μόνο με υποχρεωτικό λογιστή, μαζί με την αποστολή
    acc.disabled = true;
    if (!send.checked) cancel.checked = false;
    cancel.disabled = !send.checked;
  }
  document.querySelectorAll('form').forEach(syncAcc);
  document.addEventListener('change', e => {
    if (e.target.form && ['accountant_required', 'allow_send'].includes(e.target.name)) syncAcc(e.target.form);
  });

  // ---- Ημερομηνίες: εμφάνιση dd/mm/yyyy, υποβολή ISO (yyyy-mm-dd) όπως πριν ----
  // Καλείται ξανά για περιεχόμενο που φορτώνεται με AJAX (καρτέλες βιβλίων).
  window.initDates = root => {
    if (!window.flatpickr) return;
    flatpickr(root.querySelectorAll('input[type=date]'), {
      locale: 'gr', dateFormat: 'Y-m-d', altInput: true, altFormat: 'd/m/Y',
      allowInput: true, disableMobile: true,
      onReady(_, __, fp) {
        // Το <label for> να δείχνει στο ορατό πεδίο.
        if (fp.input.id) { fp.altInput.id = fp.input.id; fp.input.removeAttribute('id'); }
        fp.altInput.placeholder = 'ηη/μμ/εεεε';
      },
    });
  };
  initDates(document);

  // ---- Βιβλία: οι επικεφαλίδες στηλών κολλάνε ακριβώς κάτω από το σταθερό toolbar ----
  const toolbar = document.querySelector('.ledger-toolbar');
  if (toolbar && window.ResizeObserver) {
    new ResizeObserver(() => root.style.setProperty('--toolbar-h', toolbar.offsetHeight + 'px'))
      .observe(toolbar);
  }

  // ---- Βιβλία: κλικ οπουδήποτε στη γραμμή (data-href) = άνοιγμα παραστατικού· Enter στη γραμμή το ίδιο ----
  // Τα στοιχεία ελέγχου της γραμμής (επιλογή, ✎, κουμπιά) και η επιλογή κειμένου δεν ανοίγουν τίποτα.
  const openRow = (e, tr) => {
    if (e.ctrlKey || e.metaKey) window.open(tr.dataset.href, '_blank');
    else location.href = tr.dataset.href;
  };
  document.addEventListener('click', e => {
    const tr = e.target.closest('.ledger-card .ledger tbody tr[data-href]');
    if (!tr || e.target.closest('a,button,input,textarea,select,label') || String(getSelection())) return;
    openRow(e, tr);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.matches('.ledger-card .ledger tbody tr[data-href]')) openRow(e, e.target);
  });

  // ---- Διόρθωση επωνυμίας από τους πίνακες (κοινός κατάλογος ΑΦΜ → επωνυμία) ----
  // Enter/κλικ αλλού = αποθήκευση, Esc = ακύρωση. Ενημερώνει όλες τις γραμμές με ίδιο ΑΦΜ.
  document.addEventListener('click', e => {
    const btn = e.target.closest('.name-edit');
    if (!btn) return;
    const box = btn.closest('.issuer'), b = box.querySelector('.issuer-name');
    const old = b.dataset.full ?? (b.textContent.trim() === '—' ? '' : b.textContent.trim());
    // Πολλές γραμμές, για να φαίνονται ολόκληρες οι μεγάλες επωνυμίες.
    const input = Object.assign(document.createElement('textarea'), {
      className: 'name-input', value: old, maxLength: 200, placeholder: 'Επωνυμία',
    });
    input.setAttribute('aria-label', 'Επωνυμία για ΑΦΜ ' + box.dataset.vat);
    b.hidden = btn.hidden = true;
    b.after(input);
    input.focus();
    input.select();
    let busy = false;
    const close = () => {
      input.removeEventListener('blur', save);  // η αφαίρεση του πεδίου στέλνει blur → όχι αποθήκευση
      input.remove();
      b.hidden = btn.hidden = false;
    };
    async function save() {
      if (busy || !input.isConnected) return;
      const name = input.value.replace(/\s+/g, ' ').trim();
      if (!name || name === old) return close();
      busy = true;
      input.disabled = true;
      try {
        const r = await fetch('/suppliers/rename', {
          method: 'POST', body: new URLSearchParams({vat: box.dataset.vat, name}),
        });
        const data = await r.json();
        if (!data.ok) throw new Error(data.error);
        const sel = '.issuer[data-vat="' + CSS.escape(box.dataset.vat) + '"] .issuer-name';
        document.querySelectorAll(sel).forEach(n => {
          n.textContent = data.short;
          n.title = n.dataset.full = data.name;
          n.classList.remove('is-saved');
          void n.offsetWidth;  // επανεκκίνηση του animation
          n.classList.add('is-saved');
        });
        close();
      } catch (err) {
        input.disabled = false;
        input.classList.add('is-error');
        input.title = err.message || 'Σφάλμα αποθήκευσης';
      } finally {
        busy = false;
      }
    }
    input.addEventListener('keydown', ev => {
      // Enter μέσα στη φόρμα του βιβλίου δεν πρέπει να υποβάλει τη μαζική ενέργεια.
      if (ev.key === 'Enter') { ev.preventDefault(); save(); }
      else if (ev.key === 'Escape') { ev.preventDefault(); close(); }
    });
    input.addEventListener('blur', save);
  });

  // ---- Εμφάνιση/απόκρυψη πλαισίου: <button data-toggle="#id"> ----
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-toggle]');
    if (!b) return;
    const panel = document.querySelector(b.dataset.toggle);
    if (!panel) return;
    panel.hidden = !panel.hidden;
    b.setAttribute('aria-expanded', String(!panel.hidden));
  });

  // ---- Mobile μενού ----
  document.addEventListener('click', e => {
    if (e.target.closest('[data-nav-toggle]')) document.body.classList.toggle('nav-open');
    else if (e.target.closest('.scrim')) document.body.classList.remove('nav-open');
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') document.body.classList.remove('nav-open');
  });

  // ---- Flash: κλείσιμο (και αυτόματα για τα επιτυχή) ----
  function dismiss(el) {
    el.classList.add('is-gone');
    setTimeout(() => el.remove(), 300);
  }
  document.addEventListener('click', e => {
    const x = e.target.closest('.flash-x');
    if (x) dismiss(x.closest('.flash'));
  });
  document.querySelectorAll('.flash.ok').forEach(el => setTimeout(() => dismiss(el), 6000));

  // ---- Επιβεβαίωση: data-confirm σε κουμπί ή φόρμα ----
  document.addEventListener('click', e => {
    const b = e.target.closest('button[data-confirm]');
    if (b && !confirm(b.dataset.confirm)) { e.preventDefault(); e.stopImmediatePropagation(); }
  }, true);

  // ---- Απαιτεί επιλεγμένα: data-require=".sel" → ανενεργό όσο δεν υπάρχει επιλογή ----
  const syncRequire = () => document.querySelectorAll('button[data-require]').forEach(b => {
    b.disabled = !document.querySelector(b.dataset.require + ':checked');
  });
  syncRequire();
  window.addEventListener('pageshow', syncRequire);  // «Πίσω»: ο browser επαναφέρει τα τσεκαρισμένα

  // ---- Επιλογή όλων: data-check-all=".sel" ----
  document.addEventListener('change', e => {
    const all = e.target.closest('[data-check-all]');
    if (all) document.querySelectorAll(all.dataset.checkAll).forEach(c => { c.checked = all.checked; });
    syncRequire();
    // Αυτόματη υποβολή (π.χ. επιλογή αρχείου εισαγωγής).
    if (e.target.matches('[data-autosubmit]')) e.target.form.requestSubmit();
  });

  // ---- Εμφάνιση μυστικού κλειδιού όσο έχει focus ----
  document.addEventListener('focusin', e => { if (e.target.matches('[data-reveal]')) e.target.type = 'text'; });
  document.addEventListener('focusout', e => { if (e.target.matches('[data-reveal]')) e.target.type = 'password'; });

  // ---- Εταιρεία της σελίδας σε κάθε POST: ο server απορρίπτει αν άλλαξε από άλλη καρτέλα ----
  // window + capture: τρέχει πριν από κάθε άλλο submit handler (και τα ajax με new FormData(form)).
  window.addEventListener('submit', e => {
    const form = e.target, cid = document.querySelector('meta[name=active-company]')?.content;
    if (form.method.toLowerCase() !== 'post' || !cid) return;
    let inp = form.querySelector(':scope > input[name=_cid]');
    if (!inp) { inp = Object.assign(document.createElement('input'), {type: 'hidden', name: '_cid'}); form.prepend(inp); }
    inp.value = cid;
  }, true);

  // ---- Υποβολή: επιβεβαίωση φόρμας + ένδειξη φόρτωσης ----
  // Δεν κάνουμε το κουμπί disabled: θα χανόταν το name/value του (π.χ. action=manual).
  document.addEventListener('submit', e => {
    const form = e.target;
    if (form.dataset.confirm && !confirm(form.dataset.confirm)) { e.preventDefault(); return; }
    if (form.method.toLowerCase() === 'get') return;
    // Φόρμα που κατεβάζει αρχείο: η σελίδα δεν αλλάζει, άρα καμία ένδειξη φόρτωσης·
    // μετά την υποβολή κλείνει ο διάλογος και σβήνουν τα πεδία (π.χ. κωδικοί).
    if ('download' in form.dataset) {
      setTimeout(() => { form.reset(); form.closest('dialog')?.close(); });
      return;
    }
    // Μαζικά PDF: ετοιμάζονται στο παρασκήνιο, η σελίδα μένει ελεύθερη (βλ. watchPdf).
    if (e.submitter && 'pdfJob' in e.submitter.dataset) {
      e.preventDefault();
      const btn = e.submitter, body = new FormData(form, btn);
      btn.disabled = true;  // όχι δεύτερη εργασία με διπλό κλικ
      fetch(btn.formAction, {method: 'POST', body}).then(async r => {
        if (r.redirected) { location.href = r.url; return; }  // έληξε η σύνδεση ή άλλαξε η εταιρεία
        if (!r.ok) throw new Error(r.status === 422 ? await r.text() : 'Σφάλμα ' + r.status);
        const {id} = await r.json();
        document.querySelectorAll('.sel, [data-check-all]').forEach(c => { c.checked = false; });
        pdfJobs([...pdfJobs(), id]);
        watchPdf(id);
      }).catch(err => alert(err.message)).finally(syncRequire);
      return;
    }
    if (e.submitter) e.submitter.classList.add('is-loading');
    document.body.classList.add('is-busy');
  });

  // ---- Μαζικά PDF: πρόοδος και ειδοποίηση με link, σε όποια σελίδα κι αν βρίσκεται ο χρήστης ----
  // Τα id μένουν στο localStorage μέχρι να κατέβει ή να κλείσει η ειδοποίηση.
  function pdfJobs(ids) {
    try {
      if (ids) localStorage.setItem('pdfJobs', JSON.stringify(ids));
      return JSON.parse(localStorage.getItem('pdfJobs')) || [];
    } catch (_) { return ids || []; }
  }
  function watchPdf(id) {
    let stack = document.querySelector('.flash-stack');
    if (!stack) document.body.append(stack = Object.assign(document.createElement('div'), {className: 'flash-stack'}));
    const box = Object.assign(document.createElement('div'), {className: 'flash ok'});
    const text = document.createElement('span');
    box.setAttribute('role', 'status');
    text.textContent = '⏳ Ετοιμάζονται τα PDF…';
    box.append(text);
    stack.append(box);
    const forget = () => pdfJobs(pdfJobs().filter(x => x !== id));
    const finish = (msg, ok) => {
      text.textContent = msg;
      box.classList.replace('ok', ok ? 'ok' : 'error');
      const x = Object.assign(document.createElement('button'), {type: 'button', className: 'flash-x', textContent: '×'});
      x.setAttribute('aria-label', 'Κλείσιμο');
      x.addEventListener('click', forget);
      box.append(x);
    };
    (async function poll() {
      let j;
      try {
        const r = await fetch('/documents/pdf/' + id);
        if (r.redirected) { box.remove(); return; }  // έληξε η σύνδεση: ξανά μετά το login
        if (r.status === 404) { forget(); finish('Τα PDF δεν ολοκληρώθηκαν (έγινε επανεκκίνηση της εφαρμογής). Ξαναδοκίμασε.', false); return; }
        if (!r.ok) throw 0;
        j = await r.json();
      } catch (_) { setTimeout(poll, 5000); return; }  // στιγμιαία διακοπή δικτύου
      if (!j.ready) {
        text.textContent = `⏳ Ετοιμάζονται τα PDF: ${j.done} από ${j.total}`;
        setTimeout(poll, 1500);
        return;
      }
      const n = j.missing.length;
      const miss = n ? ` Δεν κατέβηκαν ${n}: ${j.missing.slice(0, 5).join(' · ')}${n > 5 ? ' · …' : ''}` : '';
      if (j.folder && j.saved) finish(`✔ Αποθηκεύτηκαν ${j.saved} PDF στον φάκελο ${j.folder}.${miss}`, true);
      else if (j.url) {
        finish(`✔ Έτοιμα ${j.saved} PDF. `, true);
        const a = Object.assign(document.createElement('a'), {href: j.url, textContent: '⬇ Λήψη ZIP'});
        a.addEventListener('click', () => { forget(); setTimeout(() => dismiss(box), 1500); });
        text.append(a, miss);
      } else finish(miss.trim() || 'Τα PDF δεν ετοιμάστηκαν. Ξαναδοκίμασε.', false);
    })();
  }
  pdfJobs().forEach(watchPdf);

  // ---- Αριθμοί που «μετράνε» μέχρι την τιμή τους: data-num (ποσό €) / data-int (ακέραιος) ----
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches && !('samePage' in root.dataset)) {
    const money = new Intl.NumberFormat('el-GR', {minimumFractionDigits: 2, maximumFractionDigits: 2});
    // Η τελική τιμή γράφεται σε κάθε περίπτωση στο τέλος (και αν τα frames παγώσουν,
    // π.χ. κρυφή καρτέλα) — ποτέ δεν μένει «0,00» στην οθόνη.
    const run = (el, to, fmt, delay) => {
      const final = el.textContent;
      let t0 = null, done = false;
      setTimeout(() => requestAnimationFrame(function step(t) {
        if (done) return;
        t0 = t0 || t;
        const k = Math.min((t - t0) / 1100, 1);
        el.textContent = k < 1 ? fmt(to * (1 - Math.pow(1 - k, 3))) : final;
        if (k < 1) requestAnimationFrame(step);
      }), delay);
      setTimeout(() => { done = true; el.textContent = final; }, delay + 1300);
    };
    document.querySelectorAll('[data-num]').forEach((el, i) => {
      const to = parseFloat(el.dataset.num);
      if (to) run(el, to, v => money.format(v), 150 + i * 90);
    });
    document.querySelectorAll('[data-int]').forEach(el => {
      const to = parseInt(el.dataset.int, 10);
      if (to) run(el, to, v => Math.round(v), 400);
    });
  }

  // Καρτέλες φόρμας εταιρείας: πεδίο που δεν περνά τον έλεγχο → άνοιξε την καρτέλα του·
  // κλείσιμο διαλόγου → πίσω στην αρχική καρτέλα.
  document.addEventListener('invalid', e => {
    const pane = e.target.closest('.co-pane');
    if (pane) pane.parentElement.querySelector('.tab input[value=' + (pane.matches('.co-pane--main') ? 'main' : 'basic') + ']').checked = true;
  }, true);
  document.addEventListener('close', e => {
    e.target.querySelectorAll?.('.co-tabs .tab input').forEach(i => { i.checked = i.defaultChecked; });
  }, true);

  // ---- Θέση scroll: κάθε επιστροφή σε σελίδα (link «Επιστροφή», redirect μετά από ενέργεια) γυρίζει
  //      στο ίδιο σημείο. Το «Πίσω» του browser το κάνει ήδη μόνος του· το μενού ανοίγει από την αρχή. ----
  const scrollKey = href => {
    const u = new URL(href, location.href);
    u.searchParams.delete('docs');  // ?docs= απλώς ξανανοίγει modal
    u.searchParams.sort();
    return 'scroll:' + u.pathname + (u.searchParams.size ? '?' + u.searchParams : '');
  };
  addEventListener('pagehide', () => {
    try { scrollY ? sessionStorage.setItem(scrollKey(location.href), scrollY) : sessionStorage.removeItem(scrollKey(location.href)); } catch (_) {}
  });
  document.addEventListener('click', e => {
    const a = e.target.closest('.sidebar a[href]');
    if (a) try { sessionStorage.removeItem(scrollKey(a.href)); } catch (_) {}
  });
  // ponytail: επαναφορά στο load· περιεχόμενο που έρχεται με AJAX αργότερα θέλει δική του επανάληψη.
  addEventListener('load', () => {
    if (location.hash || performance.getEntriesByType('navigation')[0]?.type !== 'navigate') return;
    let y = null;
    try { y = sessionStorage.getItem(scrollKey(location.href)); } catch (_) {}
    if (y) scrollTo(0, +y);
  });

  // Επιστροφή με «Πίσω» (bfcache): καθάρισε τις ενδείξεις.
  addEventListener('pageshow', () => {
    document.body.classList.remove('is-busy', 'nav-open');
    document.querySelectorAll('.is-loading').forEach(b => b.classList.remove('is-loading'));
  });
})();

// QR εταιρείας για το myDATAview. Περιέχει κλειδιά ΑΑΔΕ: έρχονται μόνο με το πάτημα, ζουν μόνο στον διάλογο,
// και ο διάλογος κλείνει και σβήνεται μόνος του.
(() => {
  const SECONDS = 60;
  const lib = new URL('vendor/qrcode.min.js', document.currentScript.src).href;
  const load = () => window.qrcode ? Promise.resolve() : new Promise((ok, fail) => {
    const s = document.createElement('script');
    s.src = lib; s.onload = ok; s.onerror = fail;
    document.head.appendChild(s);
  });
  document.addEventListener('click', async e => {
    const btn = e.target.closest('[data-co-qr]');
    if (!btn) return;
    e.preventDefault();
    let text, error;
    try {
      const r = await fetch(btn.dataset.coQr, {method: 'POST'}), d = await r.json();
      text = d.text; error = d.error;
      await load();
    } catch (_) {
      error = 'Το QR δεν δημιουργήθηκε. Ανανέωσε τη σελίδα και ξαναδοκίμασε.';
    }
    if (!text) return alert(error);
    const qr = qrcode(0, 'M');
    qr.addData(text); qr.make();
    const dlg = document.createElement('dialog');
    dlg.className = 'modal';
    dlg.innerHTML = '<div class="modal-head"><h2>📱 QR για το myDATAview</h2>' +
      '<button type="button" class="btn-ghost btn-sm" data-qr-close aria-label="Κλείσιμο">✕</button></div>' +
      '<p class="note note--warn">⚠ Το QR περιέχει τα κλειδιά ΑΑΔΕ της εταιρείας, με τα οποία γίνονται και αποστολές. Μην το φωτογραφίζεις και μην το στέλνεις σε κανέναν.</p>' +
      '<div style="text-align:center;background:#fff;padding:12px;border-radius:12px" role="img" aria-label="QR εταιρείας">' + qr.createSvgTag({cellSize: 5, margin: 2}) + '</div>' +
      '<p class="muted small">Στο κινητό: Ρυθμίσεις → Εταιρείες → Σάρωση QR. Κλείνει σε <b data-qr-left>' + SECONDS + '</b> δευτερόλεπτα.</p>';
    document.body.appendChild(dlg);
    let left = SECONDS;
    const timer = setInterval(() => {
      if (--left <= 0) dlg.close();
      else dlg.querySelector('[data-qr-left]').textContent = left;
    }, 1000);
    dlg.addEventListener('click', ev => { if (ev.target.closest('[data-qr-close]')) dlg.close(); });
    dlg.addEventListener('close', () => { clearInterval(timer); dlg.remove(); });
    dlg.showModal();
  });
})();
