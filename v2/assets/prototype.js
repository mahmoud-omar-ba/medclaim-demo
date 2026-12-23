/* Prototype behaviour (v2).
   Everything here is client-side sample data and screen logic: the prototype shows every
   screen, state and rule the specification asks for, but nothing is saved. Version 3 is
   the one that writes to the dataset. */
(function () {
  "use strict";

  const NOW = new Date("2026-12-14T09:20:00+02:00");

  const PRIORITY = {
    routine: { label: "Routine", target: 1440 },
    urgent: { label: "Urgent", target: 240 },
    stat: { label: "STAT", target: 60 }
  };
  const ORDER_STATUS = {
    new: "New request", scheduled: "Scheduled", arrived: "Arrived", acquired: "Images acquired",
    reporting: "Reporting", signed: "Report signed", cancelled: "Cancelled", no_show: "Did not attend"
  };
  const ROLES = {
    referrer: { label: "Referring clinician", can: ["create"] },
    radiographer: { label: "Radiographer", can: ["arrive", "acquire"] },
    radiologist: { label: "Radiologist", can: ["draft", "sign"] },
    admin: { label: "RIS administrator", can: [] }
  };

  // The renderer injects data/<project>-sample.js before this file. When it is present the
  // prototype renders the project's own rows; the literals below are only a fallback.
  const SAMPLE = window.DEMO_SAMPLE || {};
  const byId = (list, id) => (list || []).find((x) => x.id === id) || {};
  const hhmm = (iso) => (iso ? String(iso).slice(11, 16) : "");
  const mapPatients = (rows) => rows.map((p) => ({
    id: p.id, mrn: p.mrn, name: p.full_name || ((p.first_name || "") + " " + (p.last_name || "")).trim(),
    sex: p.sex, age: p.age, dob: p.dob, phone: p.phone,
    allergies: p.allergies || [], flags: p.pregnancy_status ? [p.pregnancy_status] : []
  }));
  const mapOrders = (rows) => rows.map((o) => {
    const rep = (SAMPLE.reports || []).find((r) => r.order_id === o.id);
    return {
      id: o.id, accession: o.accession, patient: o.patient_id,
      modality: byId(SAMPLE.modalities, o.modality_id).code || "",
      body: byId(SAMPLE.body_parts, o.body_part_id).name || "",
      priority: o.priority, status: o.status, ordered: hhmm(o.created_at),
      site: byId(SAMPLE.sites, o.site_id).code || "",
      indication: o.clinical_indication,
      report: rep ? rep.id : undefined,
      radiologist: rep ? byId(SAMPLE.users, rep.radiologist_id).full_name : undefined
    };
  });

  const PATIENTS = (SAMPLE.patients && SAMPLE.patients.length) ? mapPatients(SAMPLE.patients) : [
    { id: "P19", mrn: "MRN-20133", name: "Nourhan Emad", sex: "F", age: 34, dob: "16 Jun 1992", phone: "+20 100 771 8894", allergies: [], flags: [] },
    { id: "P20", mrn: "MRN-20140", name: "Mahmoud Reda", sex: "M", age: 20, dob: "23 Aug 2006", phone: "+20 101 447 6620", allergies: [], flags: [] },
    { id: "P16", mrn: "MRN-20112", name: "Tarek Samy", sex: "M", age: 51, dob: "19 Apr 1975", phone: "+20 100 889 1163", allergies: [], flags: [] },
    { id: "P17", mrn: "MRN-20119", name: "Eman Gamal", sex: "F", age: 42, dob: "26 Sep 1984", phone: "+20 106 220 5584", allergies: ["Sulfa drugs"], flags: [] },
    { id: "P21", mrn: "MRN-20147", name: "Soheir Kamel", sex: "F", age: 85, dob: "09 Mar 1941", phone: "+20 102 116 7734", allergies: ["Codeine"], flags: [] },
    { id: "P09", mrn: "MRN-20063", name: "Fatma Ibrahim", sex: "F", age: 64, dob: "05 Aug 1962", phone: "+20 102 447 8890", allergies: ["Shellfish"], flags: [] },
    { id: "P13", mrn: "MRN-20091", name: "Mariam Youssef", sex: "F", age: 38, dob: "14 Feb 1988", phone: "+20 100 224 9913", allergies: [], flags: [] },
    { id: "P23", mrn: "MRN-20161", name: "Amr Sobhy", sex: "M", age: 46, dob: "04 Oct 1980", phone: "+20 106 994 1180", allergies: [], flags: [] },
    { id: "P02", mrn: "MRN-20014", name: "Mostafa Zaki", sex: "M", age: 72, dob: "03 Nov 1954", phone: "+20 101 552 8891", allergies: ["Iodinated contrast - mild rash (2019)"], flags: ["Pre-medication before contrast"] },
    { id: "P03", mrn: "MRN-20021", name: "Nadine Farouk", sex: "F", age: 30, dob: "19 Jul 1996", phone: "+20 102 663 1180", allergies: [], flags: ["22 weeks pregnant"] },
    { id: "P26", mrn: "MRN-20182", name: "Laila Sherif", sex: "F", age: 57, dob: "21 Nov 1969", phone: "+20 101 664 9908", allergies: [], flags: [] },
    { id: "P18", mrn: "MRN-20126", name: "Sherif Adel", sex: "M", age: 67, dob: "02 Dec 1959", phone: "+20 109 664 3302", allergies: [], flags: ["Pacemaker - MRI not cleared"] }
  ];

  const ORDERS = (SAMPLE.orders && SAMPLE.orders.length) ? mapOrders(SAMPLE.orders) : [
    { id: "O1019", accession: "ACC-26-1019", patient: "P19", modality: "CT", body: "Abdomen and pelvis", priority: "stat", status: "acquired", ordered: "06:20", site: "NCR", indication: "Acute abdominal pain and guarding after laparoscopic surgery yesterday.", report: "R2019", radiologist: "Dr Karim Nabil" },
    { id: "O1020", accession: "ACC-26-1020", patient: "P20", modality: "CR", body: "Chest", priority: "stat", status: "arrived", ordered: "07:20", site: "NCR", indication: "Road traffic collision, query rib fracture and pneumothorax." },
    { id: "O1016", accession: "ACC-26-1016", patient: "P16", modality: "CT", body: "Chest", priority: "urgent", status: "reporting", ordered: "00:20", site: "NCR", indication: "Haemoptysis twice this week, smoker 30 pack years.", report: "R2016", radiologist: "Dr Salma Fahmy" },
    { id: "O1017", accession: "ACC-26-1017", patient: "P17", modality: "MR", body: "Brain", priority: "urgent", status: "reporting", ordered: "02:20", site: "NCR", indication: "Worsening headaches over three weeks, query intracranial lesion.", report: "R2017", radiologist: "Dr Salma Fahmy" },
    { id: "O1021", accession: "ACC-26-1021", patient: "P21", modality: "CR", body: "Pelvis", priority: "urgent", status: "acquired", ordered: "05:20", site: "NCR", indication: "Fall at home, unable to stand, query pelvic fracture.", report: "R2021", radiologist: "Dr Karim Nabil" },
    { id: "O1023", accession: "ACC-26-1023", patient: "P23", modality: "CR", body: "Chest", priority: "routine", status: "arrived", ordered: "07:50", site: "NCR", indication: "Annual review, mild exertional breathlessness." },
    { id: "O1025", accession: "ACC-26-1025", patient: "P20", modality: "CR", body: "Wrist", priority: "urgent", status: "arrived", ordered: "06:50", site: "NCR", indication: "Wrist injury playing football, swelling and tenderness." },
    { id: "O1026", accession: "ACC-26-1026", patient: "P26", modality: "MG", body: "Breast", priority: "routine", status: "scheduled", ordered: "01:20", site: "MAA", indication: "Screening mammogram, recalled for further views on the right breast." },
    { id: "O1015", accession: "ACC-26-1015", patient: "P09", modality: "CR", body: "Chest", priority: "routine", status: "signed", ordered: "15:20", site: "NCR", indication: "Pre-operative chest film before elective surgery.", report: "R2015", radiologist: "Dr Salma Fahmy" },
    { id: "O1013", accession: "ACC-26-1013", patient: "P13", modality: "MG", body: "Breast", priority: "routine", status: "signed", ordered: "11:20", site: "MAA", indication: "First screening mammogram, family history in mother at 52.", report: "R2013", radiologist: "Dr Heba Mansour" },
    { id: "O1031", accession: "ACC-26-1031", patient: "P19", modality: "CR", body: "Chest", priority: "routine", status: "new", ordered: "08:38", site: "NCR", indication: "Persistent cough after a cold three weeks ago." },
    { id: "O1032", accession: "ACC-26-1032", patient: "P02", modality: "CT", body: "Abdomen and pelvis", priority: "urgent", status: "new", ordered: "08:50", site: "NCR", indication: "Weight loss and vague right iliac fossa pain. Exclude mass.", contrast: true }
  ];

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
  const patient = (id) => PATIENTS.find((p) => p.id === id) || { name: "Unknown", mrn: "-", age: "", sex: "" };
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const badge = (cls, text) => `<span class="badge ${cls}">${esc(text)}</span>`;

  function minutesSince(orderedAt) {
    const [h, m] = orderedAt.split(":").map(Number);
    const t = new Date(NOW);
    t.setHours(h, m, 0, 0);
    return Math.round((NOW - t) / 60000);
  }
  function sla(priority, orderedAt) {
    const left = PRIORITY[priority].target - minutesSince(orderedAt);
    if (left < 0) return { cls: "over", text: `${Math.abs(left)} min over target` };
    if (left < 30) return { cls: "due", text: `${left} min left` };
    return { cls: "ok", text: `${Math.round(left / 60)} h left` };
  }

  function toast(message, kind) {
    let wrap = $(".toast-wrap");
    if (!wrap) {
      wrap = document.createElement("div");
      wrap.className = "toast-wrap";
      document.body.appendChild(wrap);
    }
    const t = document.createElement("div");
    t.className = "toast " + (kind || "ok");
    t.setAttribute("role", "status");
    t.innerHTML = `<span>${esc(message)}</span>`;
    wrap.appendChild(t);
    setTimeout(() => t.remove(), 4200);
  }

  /* ------------------------------------------------------------ intake */
  function initIntake() {
    const steps = $$(".steps .step");
    const panels = $$("[data-step-panel]");
    const state = { patient: null, step: 1 };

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

    function renderResults(term) {
      const list = $("#patientResults");
      const empty = $("#patientEmpty");
      const q = term.trim().toLowerCase();
      const found = PATIENTS.filter((p) => !q || p.name.toLowerCase().includes(q) || p.mrn.toLowerCase().includes(q));
      list.innerHTML = found.map((p) => `
        <tr class="is-link" data-patient="${p.id}">
          <td data-label="Patient"><b>${esc(p.name)}</b><span class="sub">${esc(p.mrn)}</span></td>
          <td data-label="Sex / age">${esc(p.sex)}, ${esc(p.age)}</td>
          <td data-label="Date of birth">${esc(p.dob)}</td>
          <td data-label="Phone">${esc(p.phone)}</td>
          <td data-label="Alerts">${p.allergies.length || p.flags.length
            ? badge("stat", "Alert") : '<span class="muted tiny">None</span>'}</td>
        </tr>`).join("");
      empty.hidden = found.length > 0;
      $("#resultCount").textContent = `${found.length} patient${found.length === 1 ? "" : "s"}`;
    }

    $("#patientSearch").addEventListener("input", (e) => renderResults(e.target.value));
    $("#patientSearch").addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); renderResults(e.target.value); }
    });
    renderResults("");

    $("#patientResults").addEventListener("click", (e) => {
      const row = e.target.closest("[data-patient]");
      if (!row) return;
      state.patient = patient(row.dataset.patient);
      $("#chosenPatient").innerHTML = `
        <div class="who-name">${esc(state.patient.name)}</div>
        <div class="meta"><span>${esc(state.patient.mrn)}</span><span>${esc(state.patient.sex)}, ${esc(state.patient.age)}</span>
        <span>Born ${esc(state.patient.dob)}</span><span>${esc(state.patient.phone)}</span></div>`;
      $("#chosenFlags").innerHTML = state.patient.allergies.length || state.patient.flags.length
        ? state.patient.allergies.map((a) => badge("stat", "Allergy: " + a)).join(" ") +
          state.patient.flags.map((f) => badge("urgent", f)).join(" ")
        : badge("routine", "No known allergies");
      go(2);
    });

    // new patient: validation demo
    $("#newPatientForm").addEventListener("submit", (e) => {
      e.preventDefault();
      let ok = true;
      $$("[data-required]", $("#newPatientForm")).forEach((input) => {
        const field = input.closest(".field");
        const missing = !input.value.trim();
        field.classList.toggle("has-error", missing);
        const err = $(".error", field);
        if (err) err.textContent = missing ? `${input.dataset.label || "This field"} is required.` : "";
        if (missing && ok) { input.focus(); ok = false; }
      });
      const dob = $("#npDob");
      if (dob.value && new Date(dob.value) > new Date()) {
        dob.closest(".field").classList.add("has-error");
        $(".error", dob.closest(".field")).textContent = "Date of birth cannot be in the future.";
        ok = false;
      }
      if (!ok) return;
      state.patient = { name: $("#npFirst").value + " " + $("#npLast").value, mrn: "MRN-new", sex: $("#npSex").value, age: "new", dob: $("#npDob").value, phone: $("#npPhone").value, allergies: [], flags: [] };
      $("#chosenPatient").innerHTML = `<div class="who-name">${esc(state.patient.name)}</div>
        <div class="meta"><span>New record, MRN issued on save</span><span>${esc(state.patient.sex)}</span><span>${esc(state.patient.dob)}</span></div>`;
      $("#chosenFlags").innerHTML = badge("routine", "No known allergies");
      go(2);
    });

    $("#newPatientBtn").addEventListener("click", () => go(5));
    $("#npCancel").addEventListener("click", () => go(1));
    $("#backToSearch").addEventListener("click", () => go(1));
    $("#backToPatient").addEventListener("click", () => go(2));
    $("#backToOrder").addEventListener("click", () => go(3));

    // order form
    const orderForm = $("#orderForm");
    const contrast = $("#contrast");
    const modality = $("#modality");
    function syncContrast() {
      const can = ["CT", "MR"].includes(modality.value);
      contrast.disabled = !can;
      if (!can) contrast.checked = false;
      $("#contrastHelp").textContent = can ? "Contrast media will be given." : "This modality does not use contrast.";
      $("#safetyBlock").hidden = !can;
    }
    modality.addEventListener("change", syncContrast);
    syncContrast();

    orderForm.addEventListener("submit", (e) => {
      e.preventDefault();
      let ok = true;
      const indication = $("#indication");
      const indField = indication.closest(".field");
      const short = indication.value.trim().length < 12;
      indField.classList.toggle("has-error", short);
      $(".error", indField).textContent = short ? "Give a clinical indication of at least 12 characters. The radiologist reads this before the study." : "";
      if (short) ok = false;

      const priority = $("input[name=priority]:checked").value;
      const reason = $("#statReasonInput");
      const reasonField = $("#statReason");
      const needReason = priority === "stat" && reason.value.trim().length < 10;
      reasonField.hidden = priority !== "stat";
      reasonField.classList.toggle("has-error", needReason);
      $(".error", reasonField).textContent = needReason ? "A STAT request needs a clinical reason. It takes the next available slot from other patients." : "";
      if (needReason) ok = false;

      if (!ok) { toast("Some answers are missing. Check the fields marked in red.", "err"); return; }

      $("#reviewPatient").textContent = state.patient.name + " - " + state.patient.mrn;
      $("#reviewExam").textContent = `${modality.value} ${$("#bodypart").value}${contrast.checked ? " with contrast" : ""}`;
      $("#reviewPriority").innerHTML = badge(priority, PRIORITY[priority].label) + " " + PRIORITY[priority].target / 60 + " hour target";
      $("#reviewIndication").textContent = indication.value.trim();
      $("#reviewSlot").textContent = ($("input[name=slot]:checked") || {}).value || "Next available";
      go(3);
    });

    $("#toOrder").addEventListener("click", () => {
      const needsSafety = !$("#safetyBlock").hidden;
      const safetyOk = needsSafety ? $("#safetyPregnant").checked : true;
      $("#safetyError").hidden = safetyOk;
      if (!safetyOk) { toast("Answer the pregnancy question before continuing.", "err"); return; }
      go(4);
    });

    $("#confirmOrder").addEventListener("click", () => {
      $("#confirmRef").textContent = "ACC-26-1040";
      $("#confirmPanel").hidden = false;
      $("#reviewPanel").hidden = true;
      toast("Order ACC-26-1040 created. In this version nothing is saved.", "ok");
    });
    $("#startOver").addEventListener("click", () => { $("#confirmPanel").hidden = true; $("#reviewPanel").hidden = false; go(1); });

    // error-state demo
    $("#showErrorDemo").addEventListener("click", () => {
      $("#serviceError").hidden = false;
      $("#orderForm").querySelectorAll("input, select, textarea, button").forEach((el) => { el.disabled = true; });
    });
  }

  /* ------------------------------------------------------------ worklist */
  function initWorklist() {
    const rows = $("#rows");
    const empty = $("#emptyState");
    const table = $("#worklistTable");

    function current() {
      const site = $("#fSite").value;
      const modality = $("#fModality").value;
      const status = $("#fStatus").value;
      const priority = $("#fPriority").value;
      const q = $("#fSearch").value.trim().toLowerCase();
      return ORDERS.filter((o) => {
        const p = patient(o.patient);
        return (!site || o.site === site)
          && (!modality || o.modality === modality)
          && (!status || o.status === status)
          && (!priority || o.priority === priority)
          && (!q || (p.name + p.mrn + o.accession + o.indication).toLowerCase().includes(q));
      }).sort((a, b) => {
        const rank = { stat: 0, urgent: 1, routine: 2 };
        return rank[a.priority] - rank[b.priority] || a.ordered.localeCompare(b.ordered);
      });
    }

    function render() {
      const list = current();
      rows.innerHTML = list.map((o) => {
        const p = patient(o.patient);
        const s = sla(o.priority, o.ordered);
        return `<tr class="is-link" data-order="${o.id}">
          <td data-label="Patient"><b>${esc(p.name)}</b><span class="sub">${esc(p.mrn)} &middot; ${esc(p.sex)}, ${esc(p.age)}</span></td>
          <td data-label="${T.exam}">${esc(o.modality)} ${esc(o.body)}<span class="sub">${esc(o.site)} &middot; ${esc(o.accession)}</span></td>
          <td data-label="Priority">${badge(o.priority, PRIORITY[o.priority].label)}</td>
          <td data-label="Status">${badge(o.status, ORDER_STATUS[o.status])}</td>
          <td data-label="Ordered"><span class="num">${esc(o.ordered)}</span><span class="sub sla ${s.cls}">${esc(s.text)}</span></td>
          <td class="wide"><a class="btn ghost small" href="study.html?id=${o.id}">${o.status === "signed" ? "View" : "Open"}</a></td>
        </tr>`;
      }).join("");
      const none = list.length === 0;
      table.hidden = none;
      empty.hidden = !none;
      $("#shown").textContent = `${list.length} of ${ORDERS.length} studies`;
      $("#tileTotal").textContent = ORDERS.length;
      $("#tileStat").textContent = ORDERS.filter((o) => o.priority === "stat" && o.status !== "signed").length;
      $("#tileAwaiting").textContent = ORDERS.filter((o) => o.status === "acquired").length;
      $("#tileSigned").textContent = ORDERS.filter((o) => o.status === "signed").length;
    }

    ["#fSite", "#fModality", "#fStatus", "#fPriority"].forEach((sel) => $(sel).addEventListener("change", render));
    $("#fSearch").addEventListener("input", render);
    $("#clearFilters").addEventListener("click", () => {
      ["#fSite", "#fModality", "#fStatus", "#fPriority"].forEach((sel) => { $(sel).value = ""; });
      $("#fSearch").value = "";
      render();
    });
    rows.addEventListener("click", (e) => {
      if (e.target.closest("a")) return;
      const tr = e.target.closest("[data-order]");
      if (tr) window.location.href = "study.html?id=" + tr.dataset.order;
    });

    // permission demo
    const roleSelect = $("#roleSelect");
    function applyRole() {
      const role = roleSelect.value;
      const allowed = ROLES[role].can;
      $("#permNotice").hidden = role === "radiographer";
      $("#permNotice").innerHTML = role === "radiologist"
        ? "<b>Radiologist view.</b> Reporting actions are available. Front-desk and acquisition actions are hidden."
        : role === "referrer"
          ? "<b>Referrer view.</b> You see only the orders you raised, and no acquisition actions."
          : "<b>RIS administrator view.</b> The list is read-only. No clinical actions are available.";
      $$("[data-need]").forEach((el) => {
        const need = el.dataset.need.split(",");
        el.hidden = !need.some((n) => allowed.includes(n));
      });
    }
    roleSelect.addEventListener("change", applyRole);
    applyRole();
    render();
  }

  /* ------------------------------------------------------------ study */
  function initStudy() {
    const id = new URLSearchParams(location.search).get("id") || "O1019";
    const o = ORDERS.find((x) => x.id === id) || ORDERS[0];
    const p = patient(o.patient);
    const s = sla(o.priority, o.ordered);
    $("#studyTitle").textContent = `${o.modality} ${o.body}`;
    $("#studySub").textContent = `${p.name} - ${p.mrn} - ordered ${o.ordered} by ${o.site}`;
    $("#banner").innerHTML = `
      <div>
        <div class="who-name">${esc(p.name)}</div>
        <div class="meta"><span>${esc(p.mrn)}</span><span>${esc(p.sex)}, ${esc(p.age)}</span>
        <span>Born ${esc(p.dob)}</span><span>${esc(o.accession)}</span></div>
      </div>
      <div class="flags">
        ${p.allergies.map((a) => badge("stat", "Allergy: " + a)).join("")}
        ${p.flags.map((f) => badge("urgent", f)).join("")}
        ${badge(o.priority, PRIORITY[o.priority].label)}
        ${badge(o.status, ORDER_STATUS[o.status])}
      </div>`;
    $("#detail").innerHTML = `
      <dl class="doc-dl" style="display:grid;grid-template-columns:130px 1fr;gap:6px 12px;font-size:13.5px;margin:0">
        <dt class="muted">${T.ref}</dt><dd class="mono">${esc(o.accession)}</dd>
        <dt class="muted">${T.exam}</dt><dd>${esc(o.modality)} ${esc(o.body)}</dd>
        <dt class="muted">Site</dt><dd>${esc(o.site)}</dd>
        <dt class="muted">Ordered</dt><dd>${esc(o.ordered)} <span class="sla ${s.cls}">${esc(s.text)}</span></dd>
        <dt class="muted">Clinical indication</dt><dd>${esc(o.indication)}</dd>
      </dl>`;
    const actions = $("#actions");
    const map = {
      new: [["arrive", "Mark arrived"], ["cancel", "Cancel order"]],
      scheduled: [["arrive", "Mark arrived"], ["cancel", "Cancel order"]],
      arrived: [["acquire", "Start acquisition"]],
      acquired: [["draft", "Start report"]],
      reporting: [["draft", "Continue report"]],
      signed: [["view", "View signed report"]]
    };
    actions.innerHTML = (map[o.status] || []).map(([key, label]) =>
      `<button class="btn ${key === "cancel" ? "secondary" : ""} small" data-act="${key}">${label}</button>`).join("");
    actions.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-act]");
      if (!btn) return;
      if (btn.dataset.act === "view" || btn.dataset.act === "draft") {
        window.location.href = "report.html?id=" + o.id;
        return;
      }
      toast("Prototype only: in the working version this moves the study to the next status and writes an audit entry.");
    });
  }

  /* ------------------------------------------------------------ report */
  function initReport() {
    const findings = $("#findings");
    const impression = $("#impression");
    const critical = $("#criticalToggle");
    const criticalBlock = $("#criticalBlock");
    const signBtn = $("#signReport");

    critical.addEventListener("change", () => { criticalBlock.hidden = !critical.checked; });

    function validate() {
      let ok = true;
      [[findings, 20, "Describe what you see. At least 20 characters."],
       [impression, 8, "Write an impression. This is what the referrer reads first."]].forEach(([el, min, msg]) => {
        const field = el.closest(".field");
        const bad = el.value.trim().length < min;
        field.classList.toggle("has-error", bad);
        $(".error", field).textContent = bad ? msg : "";
        if (bad) ok = false;
      });
      if (critical.checked) {
        const who = $("#critWho");
        const method = $("#critMethod");
        [[who, "Record who was told."], [method, "Record how they were told."]].forEach(([el, msg]) => {
          const field = el.closest(".field");
          const bad = !el.value.trim();
          field.classList.toggle("has-error", bad);
          $(".error", field).textContent = bad ? msg : "";
          if (bad) ok = false;
        });
      }
      return ok;
    }

    signBtn.addEventListener("click", () => {
      if (!validate()) { toast("The report is not ready to sign. Check the fields marked in red.", "err"); return; }
      const dlg = $("#signDialog");
      $("#signSummary").textContent = impression.value.trim();
      if (typeof dlg.showModal === "function") dlg.showModal();
    });
    $("#confirmSign").addEventListener("click", () => {
      if (!$("#attest").checked) {
        $("#attestError").hidden = false;
        return;
      }
      $("#signDialog").close();
      $("#docStatus").innerHTML = badge("final", "Final");
      $("#signArea").innerHTML = `
        <div class="signed-stamp">Signed</div>
        <div>
          <div class="sig-name">S. Fahmy</div>
          <div>Dr Salma Fahmy &middot; Consultant Radiologist &middot; 14 December 2026, 09:12</div>
        </div>`;
      $("#docBody").querySelectorAll("textarea, input, button").forEach((el) => { el.disabled = true; });
      signBtn.disabled = true;
      signBtn.textContent = "Signed";
      $("#addendumBtn").hidden = false;
      toast("Report signed. In this version the signature is not stored.");
    });
    $("#attest").addEventListener("change", () => { $("#attestError").hidden = $("#attest").checked; });
    $("#addendumBtn").addEventListener("click", () => {
      $("#addendumBlock").hidden = false;
      $("#addendumBtn").hidden = true;
    });
    $("#cancelSign").addEventListener("click", () => $("#signDialog").close());
  }

  document.addEventListener("DOMContentLoaded", () => {
    const page = document.body.dataset.page;
    try {
      if (page === "intake") initIntake();
      if (page === "worklist") initWorklist();
      if (page === "study") initStudy();
      if (page === "report") initReport();
    } catch (err) {
      console.error(err);
    }
  });
})();
