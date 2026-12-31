/* Eggs Details - shared localStorage application */
const KEY = "eggBusinessDataV2";
const blank = () => ({ stocks: [], sales: [], udhar: [], payments: [], outs: [] });
let db = loadDB();
function loadDB() {
    try {
        const saved = localStorage.getItem(KEY);
        if (saved) return { ...blank(), ...JSON.parse(saved) };
        // One-time compatibility import from the earlier eggSales / eggStocks version.
        const oldStocks = JSON.parse(localStorage.getItem("eggStocks") || "[]");
        const oldSales = JSON.parse(localStorage.getItem("eggSales") || "[]");
        const split = q => ({ trays: Math.floor(Number(q || 0) / 30), pieces: Number(q || 0) % 30 });
        const legacyDate = x => ({ created: Date.parse((x.date || today()) + " " + (x.time || "")) || Date.parse(x.date || today()) || Date.now() });
        const migrated = blank();
        migrated.stocks = oldStocks.map(x => ({ ...x, ...legacyDate(x), ...split(x.quantity), amount: Number(x.amount || 0), supplier: x.supplier || "—" }));
        migrated.sales = oldSales.map(x => ({ ...x, ...legacyDate(x), ...split(x.quantity), trayRate: 0, pieceRate: 0, amount: Number(x.amount || 0), mode: x.mode || "CASH" }));
        if (migrated.stocks.length || migrated.sales.length) localStorage.setItem(KEY, JSON.stringify(migrated));
        return migrated;
    } catch (e) { return blank() }
}
function save() { localStorage.setItem(KEY, JSON.stringify(db)) }
const $ = id => document.getElementById(id);
const money = n => "₹" + Number(n || 0).toFixed(2);
const today = () => { const d = new Date(); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, "0"), String(d.getDate()).padStart(2, "0")].join("-") };
const stamp = () => { const d = new Date(); return { date: today(), time: d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", hour12: true }), created: d.getTime() } };
const eggs = (tray, piece) => Number(tray || 0) * 30 + Number(piece || 0);
function allEvents() {
    return [
        ...db.stocks.map(x => ({ ...x, kind: "stock", qty: eggs(x.trays, x.pieces) })),
        ...db.sales.map(x => ({ ...x, kind: "sale", qty: eggs(x.trays, x.pieces) })),
        ...db.udhar.map(x => ({ ...x, kind: "udhar", qty: eggs(x.trays, x.pieces) })),
        ...db.outs.map(x => ({ ...x, kind: "out", qty: Number(x.quantity || 0) }))
    ].sort((a, b) => (a.created || 0) - (b.created || 0));
}
function inventory() {
    let batches = [];
    for (const e of allEvents()) {
        if (e.kind === "stock") { if (e.qty > 0) batches.push({ qty: e.qty, rate: Number(e.amount || 0) / e.qty }); }
        else if (["sale", "udhar", "out"].includes(e.kind)) {
            let need = e.qty;
            for (const b of batches) { if (need <= 0) break; const take = Math.min(b.qty, need); b.qty -= take; need -= take; }
        }
    }
    const qty = batches.reduce((s, b) => s + b.qty, 0);
    const value = batches.reduce((s, b) => s + b.qty * b.rate, 0);
    return { qty, trays: Math.floor(qty / 30), pieces: qty % 30, value };
}
function totalPaid(id) { return db.payments.filter(p => p.udharId === id).reduce((s, p) => s + Number(p.amount), 0) }
function pending(u) { return Math.max(0, Number(u.amount) - totalPaid(u.id)) }
function paidInRange(payments) { return payments.reduce((s, p) => s + Number(p.amount), 0) }
function initHome() {
    if (!$("todayActivity")) return;
    $("todayLabel").textContent = new Date().toLocaleDateString("en-IN", { weekday: "short", day: "2-digit", month: "short", year: "numeric" });
    renderHome();
    document.querySelectorAll("[data-modal]").forEach(b => b.addEventListener("click", () => openModal(b.dataset.modal)));
}
function renderHome() {
    const day = today(), inv = inventory();
    const purchase = db.stocks.filter(x => x.date === day).reduce((s, x) => s + Number(x.amount), 0);
    const sale = db.sales.filter(x => x.date === day).reduce((s, x) => s + Number(x.amount), 0) + db.udhar.filter(x => x.date === day).reduce((s, x) => s + Number(x.amount), 0);
    const directCash = db.sales.filter(x => x.date === day && x.mode === "CASH").reduce((s, x) => s + Number(x.amount), 0);
    const directUpi = db.sales.filter(x => x.date === day && x.mode === "UPI").reduce((s, x) => s + Number(x.amount), 0);
    const payments = db.payments.filter(x => x.date === day);
    $("todayPurchase").textContent = money(purchase); $("todaySaleAmount").textContent = money(sale);
    $("trayStock").textContent = inv.trays; $("looseStock").textContent = inv.pieces;
    $("remainingValue").textContent = money(inv.value);
    $("cashToday").textContent = money(directCash + payments.filter(x => x.mode === "CASH").reduce((s, x) => s + Number(x.amount), 0));
    $("upiToday").textContent = money(directUpi + payments.filter(x => x.mode === "UPI").reduce((s, x) => s + Number(x.amount), 0));
    $("pendingUdhar").textContent = money(db.udhar.reduce((s, u) => s + pending(u), 0));
    const rows = [];
    db.stocks.filter(x => x.date === day).forEach(x => rows.push({ id: x.id, kind: "stocks", time: x.time, type: "Stock Added", details: `${x.trays} tray, ${x.pieces} pieces`, amount: money(x.amount), mode: "Purchase" }));
    db.sales.filter(x => x.date === day).forEach(x => rows.push({ id: x.id, kind: "sales", time: x.time, type: "Sale", details: `${x.trays} tray, ${x.pieces} pieces`, amount: money(x.amount), mode: x.mode }));
    db.udhar.filter(x => x.date === day).forEach(x => rows.push({ id: x.id, kind: "udhar", time: x.time, type: "Udhar", details: x.customer, amount: money(x.amount), mode: "Pending " + money(pending(x)) }));
    db.payments.filter(x => x.date === day).forEach(x => rows.push({ id: x.id, kind: "payments", time: x.time, type: "Payment Received", details: x.customer, amount: money(x.amount), mode: x.mode }));
    db.outs.filter(x => x.date === day).forEach(x => rows.push({ id: x.id, kind: "outs", time: x.time, type: x.reason, details: `${x.quantity} eggs`, amount: "—", mode: "Stock out" }));
    rows.sort((a, b) => b.time.localeCompare(a.time));
    $("todayActivity").innerHTML = rows.map(r => `<tr><td>${esc(r.time)}</td><td>${esc(r.type)}</td><td>${esc(r.details)}</td><td>${r.amount}</td><td>${esc(r.mode)}</td><td><button class="btn danger" onclick="deleteRecord('${r.kind}', '${r.id}')">Delete</button></td></tr>`).join("");
    $("todayEmpty").classList.toggle("hidden", rows.length > 0);
}
function esc(s) { return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])) }
function openModal(type) {
    const titles = { stock: "Add Purchase Stock", sale: "Add Sale", udhar: "Add Udhar", out: "Stock Out" };
    let body = "";
    if (type === "stock") body = `<div class="form-grid">
 <div class="form-group">
    <label>Tray Quantity</label>
    <input id="mTrays" type="number" min="0" step="1" value="0">
 </div>

 <div class="form-group">
    <label>Purchase Rate per Tray (₹)</label>
    <input id="mTrayRate" type="number" min="0" step="0.01" value="0">
 </div>

 <div class="form-group">
    <label>Loose Eggs (Pieces)</label>
    <input id="mPieces" type="number" min="0" step="1" value="0">
 </div>

 <div class="form-group">
    <label>Supplier Name</label>
    <input id="mSupplier" type="text" placeholder="Optional">
 </div>

 <div class="form-group full">
    <div class="calculated" id="mCalc">Total: ₹0.00 | Quantity: 0 eggs</div>
    <p class="hint">1 tray = 30 eggs. Loose eggs will be calculated at per-egg rate.</p>
 </div>
</div>`; if (type === "sale") body = `<div class="form-grid">
 <div class="form-group"><label>Tray Quantity</label><input id="mTrays" type="number" min="0" value="0"></div>
 <div class="form-group"><label>Selling Rate per Tray (₹)</label><input id="mTrayRate" type="number" min="0" step="0.01" value="0"></div>
 <div class="form-group"><label>Piece Quantity</label><input id="mPieces" type="number" min="0" value="0"></div>
 <div class="form-group"><label>Selling Rate per Piece (₹)</label><input id="mPieceRate" type="number" min="0" step="0.01" value="0"></div>
 <div class="form-group full"><div class="calculated" id="mCalc">Total: ₹0.00 | Quantity: 0 eggs</div></div>
 <div class="form-group full"><label>Payment Mode</label><select id="mMode"><option value="CASH">CASH</option><option value="UPI">UPI</option></select></div></div>`;
    if (type === "udhar") body = `<div class="form-grid">
 <div class="form-group full"><label>Customer Name</label><input id="mCustomer" required></div>
 <div class="form-group"><label>Tray Quantity</label><input id="mTrays" type="number" min="0" value="0"></div>
 <div class="form-group"><label>Rate per Tray (₹)</label><input id="mTrayRate" type="number" min="0" step="0.01" value="0"></div>
 <div class="form-group"><label>Piece Quantity</label><input id="mPieces" type="number" min="0" value="0"></div>
 <div class="form-group"><label>Rate per Piece (₹)</label><input id="mPieceRate" type="number" min="0" step="0.01" value="0"></div>
 <div class="form-group full"><div class="calculated" id="mCalc">Total: ₹0.00 | Quantity: 0 eggs</div></div>
 <div class="form-group full"><label>Initial Payment (₹, optional)</label><input id="mInitial" type="number" min="0" step="0.01" value="0"></div>
 <div class="form-group full"><label>Initial Payment Mode</label><select id="mMode"><option value="CASH">CASH</option><option value="UPI">UPI</option></select></div></div>`;
    if (type === "out") body = `<div class="form-grid">
 <div class="form-group full"><label>Stock Out Type</label><select id="mReason"><option value="Damaged">Damaged / Kharab</option><option value="Personal Use">Personal Use</option></select></div>
 <div class="form-group full"><label>Quantity (Eggs / Pieces)</label><input id="mQuantity" type="number" min="1" step="1" required></div>
 </div>`;
    $("modalRoot").innerHTML = `<div class="modal-backdrop" id="modalBackdrop"><div class="modal"><div class="modal-head"><h2>${titles[type]}</h2><button class="close" id="closeModal">&times;</button></div><form id="entryForm">${body}<button class="submit" type="submit">SAVE RECORD</button></form></div></div>`;
    $("closeModal").onclick = closeModal; $("modalBackdrop").onclick = e => { if (e.target.id === "modalBackdrop") closeModal() };
    const update = () => {
        const t = Number($("mTrays")?.value || 0), p = Number($("mPieces")?.value || 0), q = eggs(t, p);
        const calc = $("mCalc"); if (!calc) return;
        if (type === "stock") calc.textContent = `Total quantity: ${q} eggs`;
        else { const amount = t * Number($("mTrayRate")?.value || 0) + p * Number($("mPieceRate")?.value || 0); calc.textContent = `Total: ${money(amount)} | Quantity: ${q} eggs`; }
    };
    ["mTrays", "mPieces", "mTrayRate", "mPieceRate"].forEach(id => $(id)?.addEventListener("input", update)); update();
    $("entryForm").onsubmit = e => {
        e.preventDefault(); const dt = stamp();
        if (type === "stock") {
            const t = Number($("mTrays").value);
            const p = Number($("mPieces").value);
            const rate = Number($("mTrayRate").value);
            const pieceRate = rate / 30;
            const a = (t * rate) + (p * pieceRate);

            if (!Number.isInteger(t) || !Number.isInteger(p) || t < 0 || p < 0 || p >= 30 || eggs(t, p) <= 0 || !Number.isFinite(rate) || rate <= 0) {
                return alert("Enter valid stock quantity and purchase rate.");
            }

            db.stocks.push({
                id: uid(),
                ...dt,
                trays: t,
                pieces: p,
                trayRate: rate,
                pieceRate: pieceRate,
                amount: a,
                supplier: $("mSupplier").value.trim() || "—"
            });
        } else if (type === "sale" || type === "udhar") {
            const t = Number($("mTrays").value), p = Number($("mPieces").value), tr = Number($("mTrayRate").value), pr = Number($("mPieceRate").value), a = t * tr + p * pr, q = eggs(t, p);
            if (!Number.isInteger(t) || !Number.isInteger(p) || t < 0 || p < 0 || p >= 30 || q <= 0 || !Number.isFinite(tr) || !Number.isFinite(pr) || tr < 0 || pr < 0 || a <= 0) return alert("Enter quantity and valid selling rates.");
            if (q > inventory().qty) return alert("Not enough stock available.");
            if (type === "sale") db.sales.push({ id: uid(), ...dt, trays: t, pieces: p, trayRate: tr, pieceRate: pr, amount: a, mode: $("mMode").value });
            else {
                const customer = $("mCustomer").value.trim(), initial = Number($("mInitial").value || 0), mode = $("mMode").value;
                if (!customer) return alert("Enter customer name.");
                if (initial > a) return alert("Initial payment cannot exceed total udhar.");
                const u = { id: uid(), ...dt, customer, trays: t, pieces: p, trayRate: tr, pieceRate: pr, amount: a };
                db.udhar.push(u);
                if (initial > 0) db.payments.push({ id: uid(), ...dt, udharId: u.id, customer, amount: initial, mode });
            }
        }
        else if (type === "out") {
            const q = Number($("mQuantity").value);
            if (!Number.isInteger(q) || q <= 0 || q > inventory().qty) {
                return alert("Enter a valid whole quantity within available stock.");
            }
            db.outs.push({ id: uid(), ...dt, reason: $("mReason").value, quantity: q });
        }
        save(); closeModal(); renderHome();
    };
}

function uid() {
    return `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
}

function closeModal() {
    $("modalRoot").innerHTML = "";
}

window.deleteRecord = function (type, id) {
    const deleteConfirmed = confirm("Kya aap is record ko delete karna chahte hain?");
    if (!deleteConfirmed) return;

    if (!db[type]) return;
    const record = db[type].find(x => String(x.id) === String(id));
    if (!record) return alert("Record nahi mila!");

    db[type] = db[type].filter(x => String(x.id) !== String(id));

    // Udhar delete hone par uski linked payments bhi delete hongi
    if (type === "udhar") {
        db.payments = db.payments.filter(p => String(p.udharId) !== String(id));
    }

    save();
    renderHome();
    initRecordsRefresh();
    alert("Record successfully deleted!");
};
function initRecords() {
    if (!$("recordBody")) return;
    let active = "all";
    const getFiltered = arr => arr.filter(x => (!$("fromDate").value || x.date >= $("fromDate").value) && (!$("toDate").value || x.date <= $("toDate").value));
    function render() {
        const from = $("fromDate").value, to = $("toDate").value;
        if (from && to && from > to) { alert("From date cannot be later than To date."); return }
        const st = getFiltered(db.stocks), sa = getFiltered(db.sales), ud = getFiltered(db.udhar), pa = getFiltered(db.payments), ou = getFiltered(db.outs);
        $("fPurchaseQty").textContent = st.reduce((s, x) => s + eggs(x.trays, x.pieces), 0) + " eggs";
        $("fSaleQty").textContent = [...sa, ...ud].reduce((s, x) => s + eggs(x.trays, x.pieces), 0) + " eggs";
        $("fSalesAmount").textContent = money([...sa, ...ud].reduce((s, x) => s + Number(x.amount), 0));
        $("fPayments").textContent = money(paidInRange(pa));
        let rows = [];
        const add =
         (kind, arr, mapper) => arr.forEach(x => rows.push({ date: x.date, time: x.time, kind, ...mapper(x), id: x.id }));
        add("Stock", st, x => ({ details: `${x.trays} tray, ${x.pieces} pieces · ${x.supplier}`, amount: money(x.amount), status: "Purchased" }));
        add("Sale", sa, x => ({ details: `${x.trays} tray, ${x.pieces} pieces`, amount: money(x.amount), status: x.mode }));
        add("Udhar", ud, x => ({ details: `${x.customer} · ${x.trays} tray, ${x.pieces} pieces`, amount: money(x.amount), status: "Pending " + money(pending(x)) }));
        add("Payment", pa, x => ({ details: `${x.customer}`, amount: money(x.amount), status: x.mode }));
        add("Stock Out", ou, x => ({ details: `${x.reason} · ${x.quantity} eggs`, amount: "—", status: "Stock reduced" }));
        rows = rows.filter(x => active === "all" || ({ stock: "Stock", sales: "Sale", udhar: "Udhar", payments: "Payment", out: "Stock Out" }[active] === x.kind)).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
        $("recordHead").innerHTML = "<tr><th>Date</th><th>Time</th><th>Type</th><th>Details</th><th>Amount</th><th>Mode / Status</th><th>Action</th></tr>";
        $("recordBody").innerHTML = rows.map(r => `
    <tr>
        <td>${esc(r.date)}</td>
        <td>${esc(r.time)}</td>
        <td><span class="badge">${esc(r.kind)}</span></td>
        <td>${esc(r.details)}</td>
        <td>${r.amount}</td>
        <td>${esc(r.status)}</td>
        <td>
            ${r.kind === "Udhar" ? `<button class="btn" onclick="receivePayment('${r.id}')">Receive</button>` : ""}
            <button class="btn danger" data-delete-type="${({ Stock: "stocks", Sale: "sales", Udhar: "udhar", Payment: "payments", "Stock Out": "outs" })[r.kind]}" data-delete-id="${esc(r.id)}">Delete</button>
        </td>
    </tr>
`).join("");
        $("recordEmpty").classList.toggle("hidden", rows.length > 0);
    }
    $("recordBody").addEventListener("click", e => {
        const button = e.target.closest("button[data-delete-type]");
        if (button) window.deleteRecord(button.dataset.deleteType, button.dataset.deleteId);
    });
    $("applyFilter").onclick = render; $("resetFilter").onclick = () => { $("fromDate").value = ""; $("toDate").value = ""; render() };
    document.querySelectorAll(".tab").forEach(b => b.onclick = () => { document.querySelectorAll(".tab").forEach(t => t.classList.remove("active")); b.classList.add("active"); active = b.dataset.tab; render() });
    $("exportBtn").onclick = () => { const blob = new Blob([JSON.stringify(db, null, 2)], { type: "application/json" }), a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "egg-business-backup-" + today() + ".json"; a.click(); URL.revokeObjectURL(a.href) };
    $("importFile").onchange = async e => { const f = e.target.files[0]; if (!f) return; try { const data = JSON.parse(await f.text()); if (!data.stocks || !data.sales || !data.udhar || !data.payments || !data.outs) throw Error(); if (!confirm("Import backup and replace current records?")) return; db = { ...blank(), ...data }; save(); render(); alert("Backup imported successfully."); } catch (err) { alert("Invalid backup file."); } e.target.value = "" };
    render();
}
window.receivePayment = function (id) {
    const u = db.udhar.find(x => String(x.id) === String(id)); if (!u) return;
    const due = pending(u); if (due <= 0) return alert("This udhar is already fully paid.");
    const amount = Number(prompt(`Customer: ${u.customer}\nRemaining: ${money(due)}\nEnter amount received:`));
    if (!Number.isFinite(amount) || amount <= 0) return;
    if (amount > due) return alert("Payment cannot be greater than remaining udhar.");
    const mode = prompt("Enter payment mode: CASH or UPI", "CASH"); if (!mode) return;
    const m = mode.trim().toUpperCase(); if (!["CASH", "UPI"].includes(m)) return alert("Mode must be CASH or UPI.");
    db.payments.push({ id: uid(), ...stamp(), udharId: u.id, customer: u.customer, amount, mode: m }); save(); renderHome(); initRecordsRefresh();
};
function initRecordsRefresh() { if ($("recordBody")) { const active = document.querySelector(".tab.active"); active?.click(); } }
document.addEventListener("DOMContentLoaded", () => { initHome(); initRecords() });
