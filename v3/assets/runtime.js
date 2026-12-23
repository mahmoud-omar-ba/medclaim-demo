/* Working demo runtime (v3).
   Reads the seeded dataset (data/<project>.json, or the embedded copy in
   data/<project>-data.js when the page is opened from a file:// URL), keeps changes in
   localStorage, and writes an audit entry for every change. The dataset contract is
   described in content/README.md. */
(function () {
  "use strict";

  // scoped per project: file:// pages share one localStorage, so two demos would otherwise
  // read each other's saved state
  const STORE_KEY = "demo-v3-state:" + (window.DEMO_STORE_KEY || "default");
  const PRIORITY_FALLBACK = { routine: 1440, urgent: 240, stat: 60 };

  // Words the screens print. A project overrides any of them in config.json; the fallbacks
  // are the reference project's, so an unconfigured render still reads correctly.
  const T_DEFAULT = {
    ref: "Accession", ref_lc: "accession", exam: "Examination", exam_lc: "examination",
    location: "Room", requester: "Referrer", resource: "Modality", resource_lc: "modality",
    person_id: "MRN", work_uid: "Study UID", unit_a: "series", unit_b: "images",
    doc_head: "Radiology report", work_page: "Worklist and reading", slot: "appointment",
    extra: "contrast", with_extra: "with contrast", critical: "Critical finding",
    lines: "Lines", line_code: "Code", line_desc: "Description", line_qty: "Qty",
    line_amount: "Amount", line_total: "Total",
    flag: "Allergy", act_arrive: "Mark arrived", act_acquire: "Start acquisition",
    act_noshow: "Record did not attend", audit_arrive: "Patient arrived", audit_acquire: "Images acquired",
    ask_required: "Answer the pregnancy question before continuing.",
    ref_prefix: "ACC-26",
    slot_empty: "No open slots for this room. The order will be sent unscheduled and the front desk will call the patient.",
    err_indication: "Give a clinical indication of at least 12 characters. The reviewer reads this before deciding.",
    err_impression: "Write the decision. This is what the requester reads first.",
    help_impression: "One or two sentences. This is what the referrer reads first.",
    crit_toggle: "This report carries a critical finding",
    crit_help: "Telephone the referrer before signing, and record the call here.",
    notes: "Addenda", notes_lc: "addenda", code_first: "1", person: "Patient", document_word: "Report",
    notes_add: "Add an addendum", notes_save: "Save the addendum", notes_what: "What is being added",
    sig_note: "A signed report is read-only; anything added afterwards is an addendum.",
    dist_note: "On signature the report is released to {name} by secure message and appears in the referrer portal.",
    empty_doc_title: "No report started",
    empty_doc_body: "The images have to be acquired before a report can exist. This order is at status",
    empty_doc_link: "Open the study"
  };
  const SEC_DEFAULT = { indication: "Indication", technique: "Technique", findings: "Findings",
    impression: "Impression", recommendation: "Recommendation" };
  let db = null;
  let source = "unknown";
  let session = { userId: "U01" };
  let clock = new Date();

  /* ------------------------------------------------------------ helpers */
  const T = () => Object.assign({}, T_DEFAULT, (db && db.meta && db.meta.terms) || {});
  // "CT Chest" or "Chest - CT", whichever the project's terms ask for
  const examTitle = (m, bp) => (m && m.code ? (T().code_first === "0" ? (bp.name || "") + " - " + m.code : m.code + " " + (bp.name || "")) : (bp.name || ""));
  const SEC = () => Object.assign({}, SEC_DEFAULT, (db && db.meta && db.meta.sections) || {});
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const pad = (n) => String(n).padStart(2, "0");
  const byId = (list, id) => list.find((x) => x.id === id);
  const isoDate = (d) => d.toISOString();

  function fmtTime(iso) {
    const d = new Date(iso);
    return pad(d.getHours()) + ":" + pad(d.getMinutes());
  }
  function fmtDay(iso) {
    return new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short" });
  }
  function fmtDateTime(iso) {
    return fmtDay(iso) + " " + fmtTime(iso);
  }
  function ageFrom(dob) {
    const d = new Date(dob);
    let a = clock.getFullYear() - d.getFullYear();
    const m = clock.getMonth() - d.getMonth();
    if (m < 0 || (m === 0 && clock.getDate() < d.getDate())) a--;
    return a;
  }
  function priorityTarget(code) {
    const p = db.lookups.priority.find((x) => x.code === code);
    return p ? p.target_minutes : PRIORITY_FALLBACK[code] || 1440;
  }
  function priorityLabel(code) {
    const p = db.lookups.priority.find((x) => x.code === code);
    return p ? p.label : code;
  }
  function statusLabel(code) {
    const s = db.lookups.order_status.find((x) => x.code === code);
    return s ? s.label : code;
  }
  function reportStatusLabel(code) {
    const s = db.lookups.report_status.find((x) => x.code === code);
    return s ? s.label : code;
  }
  const badge = (cls, text) => `<span class="badge ${cls}">${esc(text)}</span>`;
  const patientOf = (o) => byId(db.patients, o.patient_id) || {};
  const modalityOf = (o) => byId(db.modalities, o.modality_id) || {};
  const bodyPartOf = (o) => byId(db.body_parts, o.body_part_id) || {};
  const siteOf = (o) => byId(db.sites, o.site_id) || {};
  const referrerOf = (o) => byId(db.referrers, o.referrer_id) || {};
  const userOf = (id) => byId(db.users, id) || {};
  function actorName(id) {
    const u = byId(db.users, id);
    if (u) return u.full_name;
    const r = byId(db.referrers, id);
    if (r) return r.full_name;
    return id;
  }
  const studyOf = (order) => db.studies.find((s) => s.order_id === order.id);
  const reportOf = (order) => db.reports.find((r) => r.order_id === order.id);
  // the optional child table: only a project whose domain has parent and child ships rows
  const linesOf = (order) => (db.lines || []).filter((l) => l.order_id === order.id);
  function linesTable(order) {
    const rows = linesOf(order);
    if (!rows.length) return "";
    const total = rows.reduce((sum, l) => sum + (Number(l.amount) || 0), 0);
    const money = (v) => (Number(v) || 0).toLocaleString("en-GB", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `<h4 style="margin-top:18px">${esc(T().lines)} <span class="muted tiny">${rows.length}</span></h4>
      <table class="table"><thead><tr><th>#</th><th>${esc(T().line_code)}</th><th>${esc(T().line_desc)}</th>
        <th>${esc(T().line_qty)}</th><th>${esc(T().line_amount)}</th></tr></thead><tbody>
      ${rows.map((l) => `<tr><td>${esc(l.line_no)}</td><td class="mono">${esc(l.code)}</td>
        <td>${esc(l.description)}</td><td>${esc(l.quantity)}</td><td class="mono">${money(l.amount)}</td></tr>`).join("")}
      </tbody><tfoot><tr><td colspan="4"><b>${esc(T().line_total)}</b></td><td class="mono"><b>${money(total)}</b></td></tr></tfoot></table>`;
  }

  function minutesBetween(fromIso, toDate) {
    return Math.round((toDate - new Date(fromIso)) / 60000);
  }
  function slaOf(order) {
    const target = priorityTarget(order.priority);
    const elapsed = minutesBetween(order.created_at, clock);
    const left = target - elapsed;
    if (order.status === "signed") return { cls: "ok", text: "signed" };
    if (left < 0) return { cls: "over", text: Math.abs(left) + " min over target" };
    if (left < 45) return { cls: "due", text: left + " min left" };
    return { cls: "ok", text: Math.round(left / 60) + " h left" };
  }

  function toast(message, kind) {
    let wrap = $(".toast-wrap");
    if (!wrap) { wrap = document.createElement("div"); wrap.className = "toast-wrap"; document.body.appendChild(wrap); }
    const t = document.createElement("div");
    t.className = "toast " + (kind || "ok");
    t.setAttribute("role", "status");
    t.textContent = message;
    wrap.appendChild(t);
    setTimeout(() => t.remove(), 4600);
  }

  /* ------------------------------------------------------------ storage */
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify({ at: isoDate(new Date()), db: db, session: session })); }
    catch (e) { /* file:// or private mode: the demo keeps working in memory */ }
  }
  function restore() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && parsed.db ? parsed : null;
    } catch (e) { return null; }
  }
  function resetAll() {
    try { localStorage.removeItem(STORE_KEY); } catch (e) {}
    location.href = "index.html?reset=1";
  }

  /* ------------------------------------------------------------ audit */
  function audit(action, entity, entityId, detail) {
    const u = userOf(session.userId);
    db.audit.unshift({
      at: isoDate(clock), actor_id: u.id || session.userId, actor_role: u.role || "user",
      entity: entity, entity_id: entityId, accession: detail && detail.accession,
      action: action, detail: detail && detail.text ? detail.text : (detail || "")
    });
    db.audit = db.audit.slice(0, 400);
  }
  function tick() { clock = new Date(new Date(db.meta.now).getTime()); }

  /* ------------------------------------------------------------ boot */
  async function loadDataset() {
    const file = window.DEMO_DATA_FILE || "data.json";
    try {
      const res = await fetch("data/" + file, { cache: "no-store" });
      if (res.ok) { source = "data/" + file; return await res.json(); }
    } catch (e) { /* file:// blocks fetch, fall through to the embedded copy */ }
    const embedded = window.DEMO_DATA || window.ACURAD_DATA;
    if (embedded) { source = "embedded copy (file:// mode)"; return embedded; }
    throw new Error("Dataset not found");
  }

  function chrome() {
    const u = userOf(session.userId);
    const initials = (u.full_name || "?").split(" ").filter((w) => w.length > 1).slice(0, 2).map((w) => w[0]).join("");
    const who = $("#who");
    if (who) who.innerHTML = `<span class="avatar">${esc(initials)}</span><span class="name">${esc(u.full_name)}</span>`;
    const sel = $("#userSelect");
    if (sel) {
      // one person per role, taken from the dataset, so a project never edits this list
      const pick = (role) => db.users.find((u) => u.role === role);
      const people = [pick("radiologist"), pick("radiographer"), pick("admin") || db.users[2], pick("referrer")].filter(Boolean);
      sel.innerHTML = people.map((u) => `<option value="${u.id}"${u.id === session.userId ? " selected" : ""}>${esc(u.full_name)} - ${esc(u.job_title || u.role)}</option>`).join("");
      sel.onchange = () => { session.userId = sel.value; save(); chrome(); toast("Now working as " + userOf(session.userId).full_name); };
    }
    const clockEl = $("#demoClock");
    if (clockEl) clockEl.textContent = clock.toLocaleDateString("en-GB", { weekday: "short", day: "2-digit", month: "short" }) + ", " + fmtTime(clock);
    const srcEl = $("#dataSource");
    if (srcEl) srcEl.textContent = source;
    const resetBtn = $("#resetDemo");
    if (resetBtn) resetBtn.onclick = () => { if (confirm("Reset the demo and reload the seeded dataset?")) resetAll(); };
  }

  /* ------------------------------------------------------------ index */
  function initIndex() {
    const today = db.orders.filter((o) => new Date(o.created_at).toDateString() === clock.toDateString());
    const open = db.orders.filter((o) => !["signed", "cancelled", "no_show"].includes(o.status));
    const stat = open.filter((o) => o.priority === "stat");
    const awaiting = db.orders.filter((o) => o.status === "acquired");
    const signedToday = db.orders.filter((o) => o.status === "signed");
    const overdue = open.filter((o) => slaOf(o).cls === "over");

    $("#tileToday").textContent = today.length;
    $("#tileOpen").textContent = open.length;
    $("#tileStat").textContent = stat.length;
    $("#tileAwaiting").textContent = awaiting.length;
    $("#tileSigned").textContent = signedToday.length;
    $("#tileOverdue").textContent = overdue.length;

    const statRow = (o) => {
      const p = patientOf(o), m = modalityOf(o), s = slaOf(o);
      return `<tr class="is-link" data-order="${esc(o.id)}">
        <td data-label="Patient"><b>${esc(p.full_name)}</b><span class="sub">${esc(p.mrn)}</span></td>
        <td data-label="Examination">${esc(m.code)} ${esc(bodyPartOf(o).name)}<span class="sub">${esc(o.accession)}</span></td>
        <td data-label="Priority">${badge(o.priority, priorityLabel(o.priority))}</td>
        <td data-label="Status">${badge(o.status, statusLabel(o.status))}</td>
        <td data-label="Target"><span class="sla ${s.cls}">${esc(s.text)}</span></td>
      </tr>`;
    };
    const priorityOrder = { stat: 0, urgent: 1, routine: 2 };
    const top = open.slice().sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority] || a.created_at.localeCompare(b.created_at)).slice(0, 6);
    $("#topRows").innerHTML = top.map(statRow).join("") || `<tr><td colspan="5" class="muted">Nothing open.</td></tr>`;
    $("#topRows").addEventListener("click", (e) => {
      const tr = e.target.closest("[data-order]");
      if (tr) location.href = "study.html?order=" + tr.dataset.order;
    });

    $("#activity").innerHTML = db.audit.slice(0, 8).map((a) => `
      <li><span class="what">${esc(a.action)}</span>
        <span class="when">${esc(fmtDateTime(a.at))} &middot; ${esc(actorName(a.actor_id))}${a.accession ? " &middot; " + esc(a.accession) : ""}</span>
        <span class="muted tiny">${esc(a.detail || "")}</span></li>`).join("");

    $("#counts").innerHTML = Object.entries(db.meta.counts)
      .map(([k, v]) => `<div class="stat"><div class="k">${esc(k.replace(/_/g, " "))}</div><div class="v">${esc(v)}</div></div>`).join("");
    $("#flowIntake").textContent = db.orders.filter((o) => o.status === "new").length + " waiting to be scheduled";
    $("#flowWorklist").textContent = open.length + " open studies";
    $("#flowReport").textContent = db.reports.filter((r) => r.status === "draft" || r.status === "preliminary").length + " reports in progress";
  }

  /* ------------------------------------------------------------ intake */
  function initIntake() {
    const steps = $$(".steps .step");
    const panels = $$("[data-step-panel]");
    const state = { patient: null, step: 1, modality: (db.modalities[0] || {}).id, slot: null, priority: "routine" };

    function go(n) {
      state.step = n;
      panels.forEach((p) => { p.hidden = Number(p.dataset.stepPanel) !== n; });
      steps.forEach((s) => {
        const i = Number(s.dataset.step);
        s.classList.toggle("current", i === n);
        s.classList.toggle("done", i < n);
      });
      window.scrollTo({ top: 0, behavior: "smooth" });
    }

    function renderPatients(term) {
      const q = term.trim().toLowerCase();
      const found = db.patients.filter((p) => !q || p.full_name.toLowerCase().includes(q) || p.mrn.toLowerCase().includes(q) || (p.phone || "").includes(q));
      $("#patientResults").innerHTML = found.map((p) => `
        <tr class="is-link" data-patient="${esc(p.id)}">
          <td data-label="Patient"><b>${esc(p.full_name)}</b><span class="sub">${esc(p.mrn)}</span></td>
          <td data-label="Sex / age">${esc(p.sex)}, ${ageFrom(p.dob)}</td>
          <td data-label="Born">${esc(fmtDay(p.dob))} ${new Date(p.dob).getFullYear()}</td>
          <td data-label="Phone">${esc(p.phone)}</td>
          <td data-label="Alerts">${p.allergies.length || p.pregnancy_status
            ? p.allergies.map((a) => badge("stat", a)).join(" ") + (p.pregnancy_status ? " " + badge("urgent", p.pregnancy_status) : "")
            : '<span class="muted tiny">None</span>'}</td>
        </tr>`).join("");
      $("#patientEmpty").hidden = found.length > 0;
      $("#patientTable").hidden = found.length === 0;
      $("#resultCount").textContent = found.length + " of " + db.patients.length + " patients";
    }

    $("#patientSearch").addEventListener("input", (e) => renderPatients(e.target.value));
    renderPatients("");

    function choosePatient(p) {
      state.patient = p;
      const flags = [];
      (p.allergies || []).forEach((a) => flags.push(badge("stat", T().flag + ": " + a)));
      if (p.pregnancy_status) flags.push(badge("urgent", p.pregnancy_status));
      $("#chosenPatient").innerHTML = `<div class="who-name">${esc(p.full_name)}</div>
        <div class="meta"><span>${esc(p.mrn)}</span><span>${esc(p.sex)}, ${ageFrom(p.dob)}</span>
        <span>Born ${esc(new Date(p.dob).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }))}</span><span>${esc(p.phone || "")}</span></div>`;
      $("#chosenFlags").innerHTML = flags.length ? flags.join(" ") : badge("routine", "No known allergies");
      $("#chosenNote").innerHTML = p.notes ? `<div class="notice" style="margin-top:12px"><span class="ico">i</span><div>${esc(p.notes)}</div></div>` : "";
      go(2);
    }

    $("#patientResults").addEventListener("click", (e) => {
      const row = e.target.closest("[data-patient]");
      if (!row) return;
      choosePatient(byId(db.patients, row.dataset.patient));
    });

    const goNew = () => go(5);
    $("#newPatientBtn").addEventListener("click", goNew);
    const np2 = $("#newPatientBtn2"); if (np2) np2.addEventListener("click", goNew);
    $("#npCancel").addEventListener("click", () => go(1));

    $("#newPatientForm").addEventListener("submit", (e) => {
      e.preventDefault();
      let ok = true;
      [["#npFirst", "First name"], ["#npLast", "Family name"], ["#npDob", "Date of birth"], ["#npSex", "Sex"]].forEach(([sel, label]) => {
        const el = $(sel);
        const field = el.closest(".field");
        const bad = !el.value.trim();
        field.classList.toggle("has-error", bad);
        $(".error", field).textContent = bad ? label + " is required." : "";
        if (bad) ok = false;
      });
      const dob = $("#npDob");
      if (dob.value && new Date(dob.value) > clock) {
        dob.closest(".field").classList.add("has-error");
        $(".error", dob.closest(".field")).textContent = "Date of birth cannot be in the future.";
        ok = false;
      }
      if (!ok) return;
      const n = db.patients.length + 1;
      const p = {
        id: "P" + (100 + n), mrn: "MRN-" + (20000 + n * 7),
        first_name: $("#npFirst").value.trim(), last_name: $("#npLast").value.trim(),
        full_name: $("#npFirst").value.trim() + " " + $("#npLast").value.trim(),
        sex: $("#npSex").value, dob: $("#npDob").value, phone: $("#npPhone").value.trim(),
        allergies: $("#npAllergy").value.trim() ? $("#npAllergy").value.split(",").map((x) => x.trim()).filter(Boolean) : [],
        pregnancy_status: null, notes: null
      };
      p.age = ageFrom(p.dob);
      db.patients.unshift(p);
      db.meta.counts.patients = db.patients.length;
      audit("Patient registered", "patient", p.id, { text: p.full_name + " - " + p.mrn });
      save();
      toast("Patient saved as " + p.mrn + ".");
      choosePatient(p);
    });

    // modality + body part options come from the dataset
    $("#modality").innerHTML = db.modalities.map((m) =>
      `<option value="${esc(m.id)}">${esc(m.code)} - ${esc(m.name)} (${esc(siteOf({ site_id: m.site_id }).code)})</option>`).join("");
    $("#modality").value = state.modality;
    const fillBodyParts = () => {
      $("#bodypart").innerHTML = db.body_parts.map((b) => `<option value="${esc(b.id)}">${esc(b.name)}</option>`).join("");
    };
    fillBodyParts();
    const fillSlots = () => {
      const mod = byId(db.modalities, $("#modality").value);
      if (!mod) return;
      const list = db.slots.filter((s) => s.modality_id === mod.id && s.status === "open")
        .sort((a, b) => a.start.localeCompare(b.start)).slice(0, 4);
      $("#slotList").innerHTML = list.length ? list.map((s, i) => `
        <label class="check"><input type="radio" name="slot" value="${esc(s.id)}"${i === 0 ? " checked" : ""}>
        <span><b>${esc(fmtDay(s.start))}, ${esc(fmtTime(s.start))}</b> &middot; ${esc(s.minutes)} minutes &middot; ${esc(mod.room)}, ${esc(siteOf({ site_id: s.site_id }).name)}</span></label>`).join("")
        : `<p class="muted tiny" style="margin:0">${esc(T().slot_empty)}</p>`;
      state.slot = list.length ? list[0].id : null;
    };
    $("#modality").addEventListener("change", () => {
      fillSlots();
      const mod = byId(db.modalities, $("#modality").value);
      $("#contrast").disabled = !mod.contrast_capable;
      if (!mod.contrast_capable) $("#contrast").checked = false;
      $("#contrastHelp").textContent = mod.contrast_capable ? "Contrast media will be given in " + mod.room + "." : "This modality does not use contrast.";
      $("#safetyBlock").hidden = !mod.contrast_capable;
    });
    fillSlots();
    $("#modality").dispatchEvent(new Event("change"));

    $("#slotList").addEventListener("change", (e) => { if (e.target.name === "slot") state.slot = e.target.value; });

    $("#backToSearch").addEventListener("click", () => go(1));
    $("#backToPatient").addEventListener("click", () => go(2));
    $("#backToOrder").addEventListener("click", () => go(3));

    $("#orderForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const indication = $("#indication");
      const field = indication.closest(".field");
      const short = indication.value.trim().length < 12;
      field.classList.toggle("has-error", short);
      $(".error", field).textContent = short ? T().err_indication : "";
      if (short) { toast("The clinical indication is required.", "err"); indication.focus(); return; }
      state.priority = ($("input[name=priority]:checked") || {}).value || "routine";
      state.indication = indication.value.trim();
      state.contrast = $("#contrast").checked;
      go(3);
    });

    $("#toOrder").addEventListener("click", () => {
      const needsSafety = !$("#safetyBlock").hidden;
      const ok = needsSafety ? $("#safetyPregnant").checked : true;
      $("#safetyError").hidden = ok;
      if (!ok) { toast(T().ask_required, "err"); return; }
      const mod = byId(db.modalities, $("#modality").value);
      const ref = byId(db.referrers, $("#referrer").value);
      $("#reviewPatient").textContent = state.patient.full_name + " - " + state.patient.mrn;
      $("#reviewExam").textContent = mod.code + " " + bodyPartOf({ body_part_id: $("#bodypart").value }).name + (state.contrast ? " with contrast" : "");
      $("#reviewPriority").innerHTML = badge(state.priority, priorityLabel(state.priority)) + " " + Math.round(priorityTarget(state.priority) / 60) + " hour target";
      $("#reviewIndication").textContent = state.indication;
      const slot = db.slots.find((s) => s.id === state.slot);
      $("#reviewSlot").textContent = slot ? fmtDay(slot.start) + " " + fmtTime(slot.start) + ", " + siteOf({ site_id: slot.site_id }).name : "Next available - front desk will call";
      $("#reviewReferrer").textContent = ref.full_name + ", " + ref.organisation;
      go(4);
    });

    $("#confirmOrder").addEventListener("click", () => {
      const mod = byId(db.modalities, $("#modality").value);
      const slot = db.slots.find((s) => s.id === state.slot);
      const nextNumber = 1000 + db.orders.length + 1;
      const order = {
        id: "O" + nextNumber, accession: T().ref_prefix + "-" + nextNumber,
        patient_id: state.patient.id, referrer_id: $("#referrer").value,
        modality_id: mod.id, body_part_id: $("#bodypart").value, site_id: mod.site_id,
        priority: state.priority, status: slot ? "scheduled" : "new",
        clinical_indication: state.indication, contrast: !!state.contrast,
        created_at: isoDate(clock), scheduled_at: slot ? slot.start : null,
        arrived_at: null, acquired_at: null, cancelled_at: null, no_show_at: null,
        created_by: $("#referrer").value
      };
      db.orders.unshift(order);
      if (slot) { slot.status = "booked"; slot.order_id = order.id; }
      audit("Order created", "order", order.id, { accession: order.accession, text: mod.code + " " + bodyPartOf(order).name + " for " + state.patient.full_name });
      save();
      $("#confirmRef").textContent = order.accession;
      $("#confirmPanel").hidden = false;
      $("#reviewPanel").hidden = true;
      $("#confirmLink").href = "study.html?order=" + order.id;
      toast("Order " + order.accession + " saved. It is on the worklist now.", "ok");
    });
    $("#startOver").addEventListener("click", () => {
      $("#confirmPanel").hidden = true;
      $("#reviewPanel").hidden = false;
      state.patient = null; state.indication = ""; state.contrast = false;
      $("#indication").value = "";
      go(1);
    });

    $("#referrer").innerHTML = db.referrers.map((r) => `<option value="${esc(r.id)}">${esc(r.full_name)} - ${esc(r.organisation)}</option>`).join("");
    $("#referrer").value = "R01";
  }

  /* ------------------------------------------------------------ worklist */
  function initWorklist() {
    const statusOrder = Object.fromEntries(db.lookups.order_status.map((s) => [s.code, s.sort]));
    const priorityOrder = { stat: 0, urgent: 1, routine: 2 };

    $("#fSite").innerHTML = `<option value="">All sites</option>` + db.sites.map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join("");
    const codes = [...new Set(db.modalities.map((m) => m.code))];
    $("#fModality").innerHTML = `<option value="">All ${esc(T().resource_lc)}</option>` + codes.map((c) => `<option>${esc(c)}</option>`).join("");
    $("#fStatus").innerHTML = `<option value="">All statuses</option>` + db.lookups.order_status.map((s) => `<option value="${esc(s.code)}">${esc(s.label)}</option>`).join("");
    $("#fPriority").innerHTML = `<option value="">All priorities</option>` + db.lookups.priority.map((p) => `<option value="${esc(p.code)}">${esc(p.label)}</option>`).join("");

    function current() {
      const site = $("#fSite").value, modality = $("#fModality").value;
      const status = $("#fStatus").value, priority = $("#fPriority").value;
      const q = $("#fSearch").value.trim().toLowerCase();
      return db.orders.filter((o) => {
        const p = patientOf(o), m = modalityOf(o);
        return (!site || o.site_id === site)
          && (!modality || m.code === modality)
          && (!status || o.status === status)
          && (!priority || o.priority === priority)
          && (!q || [p.full_name, p.mrn, o.accession, o.clinical_indication, m.code].join(" ").toLowerCase().includes(q));
      }).sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]
        || (statusOrder[a.status] - statusOrder[b.status])
        || a.created_at.localeCompare(b.created_at));
    }

    function render() {
      const list = current();
      $("#rows").innerHTML = list.map((o) => {
        const p = patientOf(o), m = modalityOf(o), s = slaOf(o), r = reportOf(o);
        return `<tr class="is-link" data-order="${esc(o.id)}">
          <td data-label="Patient"><b>${esc(p.full_name)}</b><span class="sub">${esc(p.mrn)} &middot; ${esc(p.sex)}, ${ageFrom(p.dob)}</span></td>
          <td data-label="Examination">${esc(m.code)} ${esc(bodyPartOf(o).name)}<span class="sub">${esc(o.accession)} &middot; ${esc(siteOf(o).code)}</span></td>
          <td data-label="Priority">${badge(o.priority, priorityLabel(o.priority))}</td>
          <td data-label="Status">${badge(o.status, statusLabel(o.status))}${r && r.status === "addendum" ? " " + badge("addendum", T().notes) : ""}</td>
          <td data-label="Ordered"><span class="num">${esc(fmtTime(o.created_at))}</span><span class="sub sla ${s.cls}">${esc(s.text)}</span></td>
          <td class="wide"><a class="btn ghost small" href="study.html?order=${esc(o.id)}">${o.status === "signed" ? "View" : "Open"}</a></td>
        </tr>`;
      }).join("");
      const none = list.length === 0;
      $("#worklistTable").hidden = none;
      $("#emptyState").hidden = !none;
      $("#shown").textContent = list.length + " of " + db.orders.length + " orders";
      const open = db.orders.filter((o) => !["signed", "cancelled", "no_show"].includes(o.status));
      $("#tileTotal").textContent = open.length;
      $("#tileStat").textContent = open.filter((o) => o.priority === "stat").length;
      $("#tileAwaiting").textContent = db.orders.filter((o) => o.status === "acquired").length;
      $("#tileSigned").textContent = db.orders.filter((o) => o.status === "signed").length;
      $("#tileOverdue").textContent = open.filter((o) => slaOf(o).cls === "over").length;
    }

    ["#fSite", "#fModality", "#fStatus", "#fPriority"].forEach((sel) => $(sel).addEventListener("change", render));
    $("#fSearch").addEventListener("input", render);
    const clear = () => { ["#fSite", "#fModality", "#fStatus", "#fPriority"].forEach((sel) => { $(sel).value = ""; }); $("#fSearch").value = ""; render(); };
    $("#clearFilters").addEventListener("click", clear);
    const clear2 = $("#clearFilters2"); if (clear2) clear2.addEventListener("click", clear);
    $("#rows").addEventListener("click", (e) => {
      if (e.target.closest("a")) return;
      const tr = e.target.closest("[data-order]");
      if (tr) location.href = "study.html?order=" + tr.dataset.order;
    });
    render();
  }

  /* ------------------------------------------------------------ study */
  function initStudy() {
    const params = new URLSearchParams(location.search);
    const wanted = params.get("order");
    const fallback = db.orders.find((o) => o.status === "acquired") || db.orders[0];
    const order = (wanted && db.orders.find((o) => o.id === wanted)) || fallback;
    const p = patientOf(order), m = modalityOf(order), s = slaOf(order);
    const study = studyOf(order), report = reportOf(order);
    const ref = referrerOf(order);

    $("#studyTitle").textContent = m.code + " " + bodyPartOf(order).name;
    $("#studySub").innerHTML = `${esc(p.full_name)} &middot; ${esc(p.mrn)} &middot; ${esc(order.accession)} &middot; ordered ${esc(fmtDateTime(order.created_at))}`;
    $("#crumbRef").textContent = order.accession;

    const flags = [];
    p.allergies.forEach((a) => flags.push(badge("stat", T().flag + ": " + a)));
    if (p.pregnancy_status) flags.push(badge("urgent", p.pregnancy_status));
    flags.push(badge(order.priority, priorityLabel(order.priority)));
    flags.push(badge(order.status, statusLabel(order.status)));
    $("#banner").innerHTML = `
      <div>
        <div class="who-name">${esc(p.full_name)}</div>
        <div class="meta"><span>${esc(p.mrn)}</span><span>${esc(p.sex)}, ${ageFrom(p.dob)}</span>
          <span>Born ${esc(new Date(p.dob).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }))}</span><span>${esc(p.phone)}</span></div>
        ${p.notes ? `<div class="tiny muted" style="margin-top:6px">${esc(p.notes)}</div>` : ""}
      </div>
      <div class="flags">${flags.join(" ")}</div>`;

    $("#detail").innerHTML = `
      <dl style="display:grid;grid-template-columns:132px 1fr;gap:7px 12px;font-size:13.5px;margin:0">
        <dt class="muted">${T().ref}</dt><dd class="mono">${esc(order.accession)}</dd>
        <dt class="muted">${T().exam}</dt><dd>${esc(examTitle(m, bodyPartOf(order)))}${(order.contrast ? " " + T().with_extra : "")}</dd>
        <dt class="muted">${T().location}</dt><dd>${esc(m.room)}, ${esc(siteOf(order).name)}</dd>
        <dt class="muted">${T().requester}</dt><dd>${esc(ref.full_name)}<span class="sub muted tiny"> &middot; ${esc(ref.organisation)}</span></dd>
        <dt class="muted">Ordered</dt><dd>${esc(fmtDateTime(order.created_at))} <span class="sla ${s.cls}">${esc(s.text)}</span></dd>
        ${study ? `<dt class="muted">Acquired</dt><dd>${esc(fmtDateTime(study.acquired_at))} &middot; ${esc(study.series_count)} ${esc(T().unit_a)}, ${esc(study.image_count)} ${esc(T().unit_b)}</dd>` : ""}
        ${study ? `<dt class="muted">${T().work_uid}</dt><dd class="mono tiny">${esc(study.study_uid)}</dd>` : ""}
        <dt class="muted">${esc(SEC().indication)}</dt><dd>${esc(order.clinical_indication)}</dd>
        ${report ? `<dt class="muted">${esc(T().document_word)}</dt><dd>${badge(report.status, reportStatusLabel(report.status))} <span class="tiny muted">${esc(userOf(report.radiologist_id).full_name || "")}</span></dd>` : ""}
      </dl>${linesTable(order)}`;

    // prior studies for this patient
    const priors = db.studies.filter((st) => {
      const o = db.orders.find((x) => x.id === st.order_id);
      return o && o.patient_id === order.patient_id && o.id !== order.id;
    });
    $("#priors").innerHTML = priors.length ? priors.map((st) => {
      const o = db.orders.find((x) => x.id === st.order_id);
      const r = reportOf(o);
      return `<tr><td data-label="Date">${esc(fmtDay(st.acquired_at))} ${new Date(st.acquired_at).getFullYear()}</td>
        <td data-label="Examination">${esc(examTitle(modalityOf(o), bodyPartOf(o)))}</td>
        <td data-label="Report">${r ? badge(r.status, reportStatusLabel(r.status)) : '<span class="muted tiny">No report</span>'} <a href="report.html?order=${esc(o.id)}">Read</a></td></tr>`;
    }).join("") : `<tr><td colspan="3" class="muted">No previous studies for this patient in the dataset.</td></tr>`;

    // status history from the audit trail
    const hist = db.audit.filter((a) => a.entity_id === order.id);
    $("#history").innerHTML = hist.length ? hist.map((a) => `
      <li><span class="what">${esc(a.action)}</span>
        <span class="when">${esc(fmtDateTime(a.at))} &middot; ${esc(actorName(a.actor_id))}</span>
        <span class="muted tiny">${esc(a.detail || "")}</span></li>`).join("")
      : `<li><span class="what">No history</span><span class="when">Nothing recorded for this order yet.</span></li>`;

    // actions by status
    const acts = [];
    if (["new", "scheduled"].includes(order.status)) {
      acts.push(["arrive", T().act_arrive, "btn"]);
      acts.push(["cancel", "Cancel the order", "btn secondary"]);
    }
    if (order.status === "arrived") acts.push(["acquire", T().act_acquire, "btn"]);
    if (order.status === "acquired") acts.push(["report", "Open the report", "btn"]);
    if (order.status === "reporting") acts.push(["report", "Continue the report", "btn"]);
    if (order.status === "signed") acts.push(["report", "View the signed report", "btn"]);
    if (order.status === "scheduled") acts.push(["noshow", T().act_noshow, "btn secondary"]);
    $("#actions").innerHTML = acts.map(([k, label, cls]) => `<button class="${cls}" type="button" data-act="${k}">${label}</button>`).join("");

    function startReport() {
      let r = reportOf(order);
      if (!r) {
        const template = m.code + " " + bodyPartOf(order).name;
        r = {
          id: "R" + (2000 + db.reports.length + 1), study_id: study ? study.id : null,
          order_id: order.id, patient_id: order.patient_id,
          radiologist_id: session.userId.startsWith("U0") && userOf(session.userId).role === "radiologist" ? session.userId : "U01",
          status: "draft", template: template,
          technique: m.name + " of the " + bodyPartOf(order).name.toLowerCase() + (order.contrast ? ", with intravenous contrast." : "."),
          findings: "", impression: "", recommendation: "", critical_finding: null,
          created_at: isoDate(clock), signed_at: null, signed_by: null, addenda: [], peer_reviewed: false
        };
        db.reports.unshift(r);
        order.status = "reporting";
        audit("Report drafted", "order", order.id, { accession: order.accession, text: template });
        save();
      }
      location.href = "report.html?order=" + order.id;
    }

    $("#actions").addEventListener("click", (e) => {
      const btn = e.target.closest("[data-act]");
      if (!btn) return;
      const act = btn.dataset.act;
      if (act === "arrive") {
        order.status = "arrived"; order.arrived_at = isoDate(clock);
        audit(T().audit_arrive, "order", order.id, { accession: order.accession, text: "Identity checked against MRN" });
        save(); toast("Patient checked in. The study is on the acquisition list."); setTimeout(() => location.reload(), 700);
      }
      if (act === "acquire") {
        const mod = modalityOf(order);
        const series = { CR: [1, 2], DX: [1, 2], CT: [4, 320], MR: [6, 184], US: [2, 26], MG: [4, 8] }[mod.code] || [1, 2];
        const st = {
          id: "ST" + order.id.slice(1), order_id: order.id, accession: order.accession,
          study_uid: "1.2.826.0.1.3680043.10.1102." + order.id.slice(1),
          modality_id: order.modality_id, body_part_id: order.body_part_id, site_id: order.site_id,
          acquired_at: isoDate(clock), series_count: series[0], image_count: series[1],
          performed_by: session.userId, status: "acquired"
        };
        db.studies.unshift(st);
        order.status = "acquired"; order.acquired_at = isoDate(clock);
        audit(T().audit_acquire, "order", order.id, { accession: order.accession, text: series[0] + " series, " + series[1] + " images sent to PACS" });
        save(); toast("Images acquired. The study is waiting for a report."); setTimeout(() => location.reload(), 700);
      }
      if (act === "report") startReport();
      if (act === "noshow") {
        order.status = "no_show"; order.no_show_at = isoDate(clock);
        audit("Did not attend", "order", order.id, { accession: order.accession, text: "Two calls, no answer" });
        save(); toast("Recorded as did not attend."); setTimeout(() => location.reload(), 700);
      }
      if (act === "cancel") {
        const dlg = $("#cancelDialog");
        if (dlg && dlg.showModal) dlg.showModal();
      }
    });

    const cancelDialog = $("#cancelDialog");
    if (cancelDialog) {
      $("#cancelReason").innerHTML = ["Patient admitted elsewhere", "Patient declined the examination", "Duplicated order", "Wrong examination requested"].map((r) => `<option>${esc(r)}</option>`).join("");
      $("#confirmCancel").addEventListener("click", () => {
        order.status = "cancelled"; order.cancelled_at = isoDate(clock);
        audit("Order cancelled", "order", order.id, { accession: order.accession, text: $("#cancelReason").value });
        save(); cancelDialog.close(); toast("Order cancelled."); setTimeout(() => location.reload(), 700);
      });
      $("#dismissCancel").addEventListener("click", () => cancelDialog.close());
    }
  }

  /* ------------------------------------------------------------ report */
  function initReport() {
    const params = new URLSearchParams(location.search);
    const wantedOrder = params.get("order");
    let order = wantedOrder ? db.orders.find((o) => o.id === wantedOrder) : null;
    if (!order) {
      const first = db.reports.find((r) => r.status === "draft" || r.status === "preliminary") || db.reports[0];
      order = db.orders.find((o) => o.id === first.order_id);
    }
    let report = reportOf(order);
    const p = patientOf(order), m = modalityOf(order), ref = referrerOf(order);

    function docHead() {
      return `<div class="doc-head">
          <div><div class="t">${esc(siteOf(order).name)}</div>
            <div class="s">${esc(T().doc_head)} &middot; ${esc(examTitle(m, bodyPartOf(order)))}</div></div>
          <div style="text-align:right"><div class="t">${esc(order.accession)}</div>
            <div class="s">${esc(fmtDay(report ? report.created_at : order.created_at))} ${new Date(order.created_at).getFullYear()}</div></div>
        </div>`;
    }
    function patientDl() {
      return `<dl>
          <dt>${esc(T().person)}</dt><dd>${esc(p.full_name)} &middot; ${esc(p.sex)}, ${ageFrom(p.dob)}</dd>
          <dt>${esc(T().person_id)}</dt><dd>${esc(p.mrn)}</dd>
          <dt>${esc(T().exam)}</dt><dd>${esc(examTitle(m, bodyPartOf(order)))}${(order.contrast ? " " + T().with_extra : "")} &middot; ${esc(m.room)}${order.acquired_at ? " &middot; acquired " + esc(fmtTime(order.acquired_at)) : ""}</dd>
          <dt>${esc(T().requester)}</dt><dd>${esc(ref.full_name)}, ${esc(ref.organisation)}</dd>
          <dt>Priority</dt><dd>${badge(order.priority, priorityLabel(order.priority))} ordered ${esc(fmtTime(order.created_at))}</dd>
          <dt>${esc(SEC().indication)}</dt><dd>${esc(order.clinical_indication)}</dd>
        </dl>`;
    }

    function render() {
      $("#reportTitle").textContent = examTitle(m, bodyPartOf(order));
      $("#reportSub").innerHTML = `${esc(p.full_name)} &middot; ${esc(p.mrn)} &middot; ${esc(order.accession)} &middot; ${esc(ref.full_name)}`;
      const signed = report && (report.status === "final" || report.status === "addendum");
      $("#docStatus").innerHTML = report ? badge(report.status, reportStatusLabel(report.status)) : badge("draft", "No report yet");
      $("#reportBreadcrumb").textContent = order.accession;

      if (!report) {
        $("#docRoot").innerHTML = `<div class="empty"><h3>${esc(T().empty_doc_title)}</h3>
          <p>${esc(T().empty_doc_body)} "${esc(statusLabel(order.status))}".</p>
          <a class="btn secondary small" href="study.html?order=${esc(order.id)}">${esc(T().empty_doc_link)}</a></div>`;
        $("#actions").innerHTML = "";
        $("#sideRoot").innerHTML = "";
        return;
      }

      if (!signed) {
        const crit = report.critical_finding || {};
        $("#docRoot").innerHTML = `<div class="doc">
          ${docHead()}${patientDl()}${linesTable(order)}
          <div class="field" style="margin-top:16px"><h4 style="margin-top:0">${esc(SEC().technique)}</h4>
            <textarea id="technique" style="min-height:60px">${esc(report.technique)}</textarea></div>
          <div class="field" style="margin-top:16px"><h4 style="margin-top:0">${esc(SEC().findings)} <span class="req">*</span></h4>
            <textarea id="findings">${esc(report.findings)}</textarea><span class="error"></span></div>
          <div class="field" style="margin-top:16px"><h4 style="margin-top:0">${esc(SEC().impression)} <span class="req">*</span></h4>
            <textarea id="impression" style="min-height:70px">${esc(report.impression)}</textarea>
            <span class="help">${esc(T().help_impression)}</span><span class="error"></span></div>
          <div class="field" style="margin-top:16px"><h4 style="margin-top:0">${esc(SEC().recommendation)}</h4>
            <textarea id="recommendation" style="min-height:58px" placeholder="Optional">${esc(report.recommendation || "")}</textarea></div>
          <div class="divider"></div>
          <div class="field"><label class="check"><input type="checkbox" id="criticalToggle"${report.critical_finding ? " checked" : ""}>
            <span><b>${esc(T().crit_toggle)}</b><br><span class="help">${esc(T().crit_help)}</span></span></label></div>
          <div id="criticalBlock"${report.critical_finding ? "" : " hidden"} style="margin-top:14px">
            <div class="form-grid">
              <div class="field"><label for="critWho">Spoken to <span class="req">*</span></label>
                <input type="text" id="critWho" value="${esc(crit.communicated_to || "")}" placeholder="Name and role of the person told"><span class="error"></span></div>
              <div class="field"><label for="critMethod">Method <span class="req">*</span></label>
                <select id="critMethod"><option value="">Choose</option>${["Telephone", "In person", "Secure message, read receipt"].map((o) => `<option${crit.communicated_to && o === "Telephone" ? " selected" : ""}>${o}</option>`).join("")}</select><span class="error"></span></div>
              <div class="field span2"><label for="critWhat">What was said</label>
                <input type="text" id="critWhat" value="${esc(crit.text || "")}" placeholder="Findings read back and acknowledged"></div>
            </div>
          </div>
          <div class="signature" id="signArea">
            <div class="signed-stamp" style="border-color:var(--line);color:var(--mid)">Draft</div>
            <div><div class="sig-name">${esc((userOf(report.radiologist_id).full_name || "").split(" ").map((w) => w[0]).join(". "))}</div>
              <div>${esc(userOf(report.radiologist_id).full_name || "Unassigned")} &middot; ${esc(userOf(report.radiologist_id).job_title || "")} &middot; not signed yet</div></div>
          </div>
        </div>`;
        $("#actions").innerHTML = `<button class="btn secondary" type="button" id="printBtn">Print</button>
          <button class="btn secondary" type="button" id="saveDraft">Save draft</button>
          <button class="btn" type="button" id="signReport">Sign report</button>`;
        $("#criticalToggle").addEventListener("change", (e) => { $("#criticalBlock").hidden = !e.target.checked; });
        $("#saveDraft").addEventListener("click", () => { collect(); save(); toast("Draft saved at " + fmtTime(isoDate(clock)) + "."); });
        $("#signReport").addEventListener("click", () => {
          if (!collect()) return;
          $("#signSummary").textContent = report.impression;
          const dlg = $("#signDialog");
          if (dlg.showModal) dlg.showModal(); else confirmSign();
        });
        $("#printBtn").addEventListener("click", () => window.print());
        $("#confirmSign").addEventListener("click", confirmSign);
        $("#cancelSign").addEventListener("click", () => $("#signDialog").close());
        $("#attest").addEventListener("change", () => { $("#attestError").hidden = $("#attest").checked; });
      } else {
        const addenda = report.addenda || [];
        $("#docRoot").innerHTML = `<div class="doc">
          ${docHead()}${patientDl()}${linesTable(order)}
          <h4>${esc(SEC().technique)}</h4><p>${esc(report.technique)}</p>
          <h4>${esc(SEC().findings)}</h4><p>${esc(report.findings)}</p>
          <h4>${esc(SEC().impression)}</h4><div class="impression">${esc(report.impression)}</div>
          ${report.recommendation ? `<h4>${esc(SEC().recommendation)}</h4><p>${esc(report.recommendation)}</p>` : ""}
          ${report.critical_finding ? `<h4>${esc(T().critical)}</h4>
            <div class="notice danger" style="margin-bottom:10px"><span class="ico">!</span><div>
              <b>${esc(report.critical_finding.text)}</b><br>
              <span class="tiny">${esc(report.critical_finding.communicated_to)} &middot; ${esc(report.critical_finding.time || "")}</span></div></div>` : ""}
          <div class="signature">
            <div class="signed-stamp">Signed</div>
            <div><div class="sig-name">${esc((userOf(report.signed_by || report.radiologist_id).full_name || "").split(" ").map((w) => w[0]).join(". "))}</div>
              <div>${esc(userOf(report.signed_by || report.radiologist_id).full_name || "")} &middot;
              ${esc(userOf(report.signed_by || report.radiologist_id).job_title || "")} &middot;
              ${esc(fmtDateTime(report.signed_at))}</div></div>
          </div>
          ${addenda.length ? `<h4>Addenda</h4>${addenda.map((a) => `<div class="notice" style="margin-bottom:10px"><span class="ico">+</span><div>
            <b>${esc(a.title)}</b> &middot; ${esc(fmtDateTime(a.at))} &middot; ${esc(userOf(a.author_id).full_name || "")}<br>${esc(a.body)}</div></div>`).join("")}` : ""}
        </div>`;
        $("#actions").innerHTML = `<button class="btn secondary" type="button" id="printBtn">Print</button>
          <button class="btn" type="button" id="addendumBtn">${esc(T().notes_add)}</button>`;
        $("#printBtn").addEventListener("click", () => window.print());
        $("#addendumBtn").addEventListener("click", () => {
          $("#addendumBody").value = "";
          const dlg = $("#addendumDialog");
          if (dlg.showModal) dlg.showModal();
        });
        $("#confirmAddendum").addEventListener("click", () => {
          const body = $("#addendumBody").value.trim();
          if (body.length < 10) { $("#addendumError").hidden = false; return; }
          $("#addendumError").hidden = true;
          report.addenda.push({ title: "Addendum", body: body, author_id: session.userId, at: isoDate(clock), reason: "Added after the report was signed." });
          report.status = "addendum";
          audit("Addendum added", "order", order.id, { accession: order.accession, text: body.slice(0, 90) });
          save();
          $("#addendumDialog").close();
          toast("Addendum added to " + order.accession + ".");
          setTimeout(() => location.reload(), 700);
        });
        $("#cancelAddendum").addEventListener("click", () => $("#addendumDialog").close());
      }

      $("#sideRoot").innerHTML = `
        <div class="card"><div class="card-head"><h3>${signed ? "Signature" : "Before signing"}</h3></div>
          <div class="card-body">${signed ? `<p class="tiny muted" style="margin:0">Signed electronically on
            ${esc(fmtDateTime(report.signed_at))}. ${esc(T().sig_note)}</p>`
            : `<ul style="margin:0;padding-left:18px;font-size:13.5px;line-height:1.7">
                <li>Impression written.</li><li>Laterality matches the order.</li>
                <li>Critical findings telephoned and recorded.</li><li>Attestation of the electronic signature.</li>
              </ul>`}</div></div>
        <div class="card"><div class="card-head"><h3>Distribution</h3></div>
          <div class="card-body tiny muted">${esc(T().dist_note.replace("{name}", ref.full_name))}</div></div>
        <div class="card"><div class="card-head"><h3>Audit</h3></div><div class="card-body">
          <ul class="timeline">${db.audit.filter((a) => a.entity_id === order.id).slice(0, 5).map((a) => `
            <li><span class="what">${esc(a.action)}</span><span class="when">${esc(fmtDateTime(a.at))} &middot; ${esc(actorName(a.actor_id))}</span></li>`).join("")}</ul>
        </div></div>`;
    }

    function collect() {
      const findings = $("#findings"), impression = $("#impression");
      let ok = true;
      [[findings, 20, "Describe what you see. At least 20 characters."],
       [impression, 8, T().err_impression]].forEach(([el, min, msg]) => {
        const field = el.closest(".field");
        const bad = el.value.trim().length < min;
        field.classList.toggle("has-error", bad);
        $(".error", field).textContent = bad ? msg : "";
        if (bad) ok = false;
      });
      const critical = $("#criticalToggle").checked;
      let critObj = null;
      if (critical) {
        const who = $("#critWho"), method = $("#critMethod");
        [[who, "Record who was told."], [method, "Record how they were told."]].forEach(([el, msg]) => {
          const field = el.closest(".field");
          const bad = !el.value.trim();
          field.classList.toggle("has-error", bad);
          $(".error", field).textContent = bad ? msg : "";
          if (bad) ok = false;
        });
        critObj = { kind: T().critical, text: $("#critWhat").value.trim() || "Critical finding recorded", communicated_to: who.value.trim(), time: fmtTime(isoDate(clock)), acknowledged: true };
      }
      if (!ok) { toast("The report is not ready. Check the fields marked in red.", "err"); return false; }
      report.technique = $("#technique").value.trim();
      report.findings = findings.value.trim();
      report.impression = impression.value.trim();
      report.recommendation = $("#recommendation").value.trim();
      report.critical_finding = critObj;
      return true;
    }

    function confirmSign() {
      if (!$("#attest").checked) { $("#attestError").hidden = false; return; }
      $("#attestError").hidden = true;
      report.status = "final";
      report.signed_at = isoDate(clock);
      report.signed_by = session.userId;
      order.status = "signed";
      const st = studyOf(order); if (st) st.status = "signed";
      audit("Report signed", "order", order.id, { accession: order.accession, text: "Signed by " + (userOf(session.userId).full_name || session.userId) + ", released to " + referrerOf(order).full_name });
      save();
      $("#signDialog").close();
      toast("Signed. " + order.accession + " is released to the referrer.");
      setTimeout(() => location.reload(), 800);
    }

    render();
  }

  /* ------------------------------------------------------------ boot */
  document.addEventListener("DOMContentLoaded", async () => {
    const page = document.body.dataset.page;
    try {
      const fresh = await loadDataset();
      const stored = restore();
      const sameProject = stored && stored.db && stored.db.meta &&
        stored.db.meta.product === (fresh.meta && fresh.meta.product);
      db = sameProject ? stored.db : JSON.parse(JSON.stringify(fresh));
      if (sameProject && stored.session) session = stored.session;
      if (!db || !db.meta) throw new Error("Dataset empty");
      tick();
      if (new URLSearchParams(location.search).get("reset")) {
        db = JSON.parse(JSON.stringify(fresh));
        try { localStorage.removeItem(STORE_KEY); } catch (e) {}
      }
      chrome();
      if (page === "index") initIndex();
      if (page === "intake") initIntake();
      if (page === "worklist") initWorklist();
      if (page === "study") initStudy();
      if (page === "report") initReport();
    } catch (err) {
      const main = document.querySelector(".main");
      if (main) main.innerHTML = `<div class="notice danger"><span class="ico">!</span><div>
        <b>The dataset could not be loaded.</b> Open the demo through index.html in the same folder, and make sure
        data/<project>.json and data/<project>-data.js are both present. (${esc(err.message)})</div></div>`;
      console.error(err);
    }
  });
})();
