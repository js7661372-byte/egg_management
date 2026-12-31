/* ==========================================
   EGGS DETAILS - SUPABASE HOME.JS
   PART 1: DATABASE + STOCK SYSTEM
========================================== */

const $ = id => document.getElementById(id);

const money = n =>
    "₹" + Number(n || 0).toFixed(2);

const today = () => {
    const d = new Date();

    return [
        d.getFullYear(),
        String(d.getMonth() + 1).padStart(2, "0"),
        String(d.getDate()).padStart(2, "0")
    ].join("-");
};

const eggs = (trays, pieces) =>
    Number(trays || 0) * 30 + Number(pieces || 0);

function esc(value) {
    return String(value ?? "").replace(/[&<>"']/g, c => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    }[c]));
}

/* ==========================================
   SUPABASE DATABASE
========================================== */

let db = {
    stocks: [],
    transfers: [],
    sales: [],
    customers: [],
    payments: [],
    outs: [],
    saleDetails: []
};

let stockBatches = [];

let currentUser = null;

/* ==========================================
   LOAD ALL CLOUD DATA
========================================== */

async function loadCloudData() {

    if (!window.supabaseClient) {
        throw new Error("Supabase is not loaded.");
    }

    const { data: userData, error: userError } =
        await supabaseClient.auth.getUser();

    if (userError || !userData.user) {
        throw new Error("Please login first.");
    }

    currentUser = userData.user;

    const requests = await Promise.all([

        supabaseClient
            .from("stock_batches")
            .select("*")
            .eq("business_id", BUSINESS_ID)
            .order("purchase_date", { ascending: true }),

        supabaseClient
            .from("stock_transfers")
            .select("*")
            .eq("business_id", BUSINESS_ID)
            .order("created_at", { ascending: true }),

        supabaseClient
            .from("sales")
            .select("*")
            .eq("business_id", BUSINESS_ID)
            .order("created_at", { ascending: true }),

        supabaseClient
            .from("customers")
            .select("*")
            .eq("business_id", BUSINESS_ID)
            .order("name"),

        supabaseClient
            .from("customer_payments")
            .select("*")
            .eq("business_id", BUSINESS_ID)
            .order("created_at", { ascending: true }),

        supabaseClient
            .from("stock_outs")
            .select("*")
            .eq("business_id", BUSINESS_ID)
            .order("created_at", { ascending: true }),

        supabaseClient
            .from("sale_batch_details")
            .select("*")
            .eq("business_id", BUSINESS_ID)

    ]);

    const names = [
        "Purchases",
        "Transfers",
        "Sales",
        "Customers",
        "Payments",
        "Stock Out",
        "Sale Details"
    ];

    requests.forEach((result, index) => {
        if (result.error) {
            throw new Error(
                names[index] + ": " + result.error.message
            );
        }
    });

    db.stocks = requests[0].data || [];
    db.transfers = requests[1].data || [];
    db.sales = requests[2].data || [];
    db.customers = requests[3].data || [];
    db.payments = requests[4].data || [];
    db.outs = requests[5].data || [];
    db.saleDetails = requests[6].data || [];

    stockBatches = db.stocks;

    return db;
}

/* ==========================================
   DATE AND TIME
========================================== */

function recordDate(value) {
    if (!value) return "";

    return String(value).slice(0, 10);
}

function recordTime(value) {
    if (!value) return "";

    return new Date(value).toLocaleTimeString(
        "en-IN",
        {
            hour: "2-digit",
            minute: "2-digit",
            hour12: true
        }
    );
}

/* ==========================================
   STOCK TOTALS
========================================== */

function getStockTotals() {

    const godown = stockBatches.reduce(
        (sum, batch) =>
            sum + Number(batch.godown_pieces || 0),
        0
    );

    const shop = stockBatches.reduce(
        (sum, batch) =>
            sum + Number(batch.shop_pieces || 0),
        0
    );

    return {
        godown,
        shop,
        total: godown + shop
    };
}

/* ==========================================
   LOAD CUSTOMER DROPDOWN
========================================== */

async function loadCustomers() {

    const select = $("saleCustomer");

    if (!select) return;

    await loadCloudData();

    select.innerHTML =
        '<option value="">Select Customer</option>';

    db.customers.forEach(customer => {

        const option = document.createElement("option");

        option.value = customer.id;

        option.textContent = customer.mobile
            ? `${customer.name} (${customer.mobile})`
            : customer.name;

        select.appendChild(option);
    });
}

/* ==========================================
   GODOWN AND SHOP STOCK
========================================== */

async function loadLocationStock() {

    await loadCloudData();

    const totals = getStockTotals();

    /* GODOWN SUMMARY */

    if ($("godownTrays")) {
        $("godownTrays").textContent =
            Math.floor(totals.godown / 30);

        $("godownPieces").textContent =
            totals.godown % 30;

        $("godownTotal").textContent =
            totals.godown;
    }

    /* SHOP SUMMARY */

    if ($("shopTrays")) {
        $("shopTrays").textContent =
            Math.floor(totals.shop / 30);

        $("shopPieces").textContent =
            totals.shop % 30;

        $("shopTotal").textContent =
            totals.shop;
    }

    /* GODOWN TABLE */

    const godownBody = $("godownStockBody");

    if (godownBody) {

        const rows = stockBatches.filter(
            x => Number(x.godown_pieces || 0) > 0
        );

        godownBody.innerHTML = rows.map(x => {

            const quantity = Number(x.godown_pieces || 0);

            return `
                <tr>
                    <td>${esc(x.purchase_date)}</td>
                    <td>${esc(x.supplier_name || "—")}</td>
                    <td>${Math.floor(quantity / 30)}</td>
                    <td>${quantity % 30}</td>
                    <td>${quantity}</td>
                    <td>
                        <button
                            class="btn danger"
                            onclick="deletePurchase('${x.id}')">
                            Delete
                        </button>
                    </td>
                </tr>
            `;

        }).join("");

        $("godownStockEmpty")?.classList.toggle(
            "hidden",
            rows.length > 0
        );
    }

    /* SHOP TABLE */

    const shopBody = $("shopStockBody");

    if (shopBody) {

        const rows = stockBatches.filter(
            x => Number(x.shop_pieces || 0) > 0
        );

        shopBody.innerHTML = rows.map(x => {

            const quantity = Number(x.shop_pieces || 0);

            return `
                <tr>
                    <td>${esc(x.purchase_date)}</td>
                    <td>${Math.floor(quantity / 30)}</td>
                    <td>${quantity % 30}</td>
                    <td>${quantity}</td>
                    <td>
                        <button
                            class="btn danger"
                            onclick="returnShopStock('${x.id}')">
                            Return to Godown
                        </button>
                    </td>
                </tr>
            `;

        }).join("");

        $("shopStockEmpty")?.classList.toggle(
            "hidden",
            rows.length > 0
        );
    }
}

/* ==========================================
   PURCHASE STOCK
========================================== */

async function savePurchase(
    trays,
    pieces,
    rate,
    supplier
) {

    const { error } = await supabaseClient.rpc(
        "add_purchase",
        {
            p_supplier_name: supplier || "—",
            p_trays: trays,
            p_loose_pieces: pieces,
            p_rate_per_tray: rate,
            p_purchase_date: today()
        }
    );

    if (error) throw error;

    await loadLocationStock();
}

/* ==========================================
   TRANSFER GODOWN TO SHOP
========================================== */

async function transferGodownToShop() {

    const quantity = Number(
        $("transferQuantity")?.value || 0
    );

    const note =
        $("transferNote")?.value.trim() || null;

    if (!Number.isInteger(quantity) || quantity <= 0) {
        return alert("Enter a valid tray quantity.");
    }

    const requiredPieces = quantity * 30;

    const totals = getStockTotals();

    if (requiredPieces > totals.godown) {
        return alert("Not enough stock in Godown.");
    }

    if (!confirm(
        `Transfer ${quantity} trays (${requiredPieces} eggs) to Shop?`
    )) return;

    try {

        let remaining = requiredPieces;

        const batches = [...stockBatches].sort(
            (a, b) =>
                new Date(a.purchase_date) -
                new Date(b.purchase_date)
        );

        for (const batch of batches) {

            if (remaining <= 0) break;

            const available = Number(
                batch.godown_pieces || 0
            );

            if (available <= 0) continue;

            const take = Math.min(available, remaining);

            const { error } = await supabaseClient.rpc(
                "transfer_stock",
                {
                    p_batch_id: batch.id,
                    p_quantity_pieces: take,
                    p_note: note
                }
            );

            if (error) throw error;

            remaining -= take;
        }

        if (remaining > 0) {
            throw new Error("Transfer incomplete. Please check stock.");
        }

        if ($("transferQuantity")) {
            $("transferQuantity").value = "";
        }

        if ($("transferNote")) {
            $("transferNote").value = "";
        }

        await loadLocationStock();

        alert("Stock transferred successfully!");

    } catch (error) {

        console.error("Transfer error:", error);

        alert("Transfer failed: " + error.message);

        await loadLocationStock();
    }
}

/* ==========================================
   DELETE PURCHASE
========================================== */

async function deletePurchase(batchId) {

    if (!confirm(
        "Kya aap sach mein ye purchase delete karna chahte hain?"
    )) return;

    try {

        const { error } = await supabaseClient.rpc(
            "delete_purchase",
            {
                p_batch_id: batchId
            }
        );

        if (error) throw error;

        await loadLocationStock();

        alert("Purchase deleted successfully!");

    } catch (error) {

        console.error(error);

        alert("Delete failed: " + error.message);
    }
}

/* ==========================================
   RETURN SHOP STOCK TO GODOWN
========================================== */

async function returnShopStock(batchId) {

    if (!confirm(
        "Kya aap is Shop stock ko Godown mein wapas bhejna chahte hain?"
    )) return;

    try {

        const { error } = await supabaseClient.rpc(
            "return_shop_stock",
            {
                p_batch_id: batchId
            }
        );

        if (error) throw error;

        await loadLocationStock();

        alert("Stock returned to Godown!");

    } catch (error) {

        console.error(error);

        alert("Stock return failed: " + error.message);
    }
}
/* ==========================================
   EGGS DETAILS - SUPABASE HOME.JS
   PART 2: SALES + CUSTOMERS + PAYMENTS
========================================== */

/* ==========================================
   SAVE CUSTOMER
========================================== */

async function saveCustomer(name, mobile, address) {

    name = String(name || "").trim();
    mobile = String(mobile || "").trim();
    address = String(address || "").trim();

    if (!name) {
        throw new Error("Customer name is required.");
    }

    const { data, error } = await supabaseClient
        .from("customers")
        .insert({
            business_id: BUSINESS_ID,
            name,
            mobile: mobile || null,
            address: address || null,
            created_by: currentUser.id
        })
        .select("*")
        .single();

    if (error) throw error;

    await loadCloudData();

    return data;
}

/* ==========================================
   SAVE SALE / UDHAAR
========================================== */

async function saveSale(
    trays,
    pieces,
    rate,
    mode,
    customerId = null
) {

    const quantity = eggs(trays, pieces);

    if (!Number.isInteger(trays) ||
        !Number.isInteger(pieces) ||
        trays < 0 ||
        pieces < 0 ||
        pieces >= 30 ||
        quantity <= 0) {

        throw new Error("Enter valid sale quantity.");
    }

    if (!Number.isFinite(rate) || rate <= 0) {
        throw new Error("Enter a valid selling rate.");
    }

    if (!["CASH", "UPI", "UDHAR"].includes(mode)) {
        throw new Error("Invalid payment mode.");
    }

    if (mode === "UDHAR" && !customerId) {
        throw new Error("Please select a customer for Udhar.");
    }

    const totals = getStockTotals();

    if (quantity > totals.shop) {
        throw new Error("Not enough stock in Shop.");
    }

    const { error } = await supabaseClient.rpc(
        "create_fifo_sale",
        {
            p_business_id: BUSINESS_ID,
            p_quantity_pieces: quantity,
            p_sale_rate_per_tray: rate,
            p_payment_method: String(mode).toLowerCase(),
            p_customer_id: customerId
        }
    );

    if (error) throw error;

    await loadCloudData();
    await loadLocationStock();
}

/* ==========================================
   RECEIVE CUSTOMER PAYMENT
========================================== */

async function receiveCustomerPayment(
    customerId,
    amount,
    mode,
    note = null
) {

    amount = Number(amount);

    if (!customerId) {
        throw new Error("Customer not selected.");
    }

    if (!Number.isFinite(amount) || amount <= 0) {
        throw new Error("Enter a valid payment amount.");
    }

    if (!["CASH", "UPI"].includes(mode)) {
        throw new Error("Invalid payment mode.");
    }

    const { error } = await supabaseClient.rpc(
        "receive_customer_payment",
        {
            p_business_id: BUSINESS_ID,
            p_customer_id: customerId,
            p_amount: amount,
            p_payment_method: String(mode).toLowerCase(),
            p_note: note
        }
    );

    if (error) throw error;

    await loadCloudData();
}

/* ==========================================
   CUSTOMER BALANCE
========================================== */

function customerBalance(customerId) {

    const customer = db.customers.find(
        x => String(x.id) === String(customerId)
    );

    if (!customer) return 0;

    const udharSales = db.sales
        .filter(x =>
            String(x.customer_id) === String(customerId) &&
            String(x.payment_method || "").toUpperCase() === "UDHAR"
        )
        .reduce(
            (sum, x) => sum + Number(x.total_amount || 0),
            0
        );

    const received = db.payments
        .filter(x =>
            String(x.customer_id) === String(customerId)
        )
        .reduce(
            (sum, x) => sum + Number(x.amount || 0),
            0
        );

    return Math.max(
        0,
        Number(customer.opening_balance || 0) +
        udharSales -
        received
    );
}

async function saveStockOut(
    batchId,
    location,
    type,
    quantity,
    note = null
) {

    quantity = Number(quantity);

    if (!batchId) {
        throw new Error("Please select a stock batch.");
    }

    if (!["godown", "shop"].includes(location)) {
        throw new Error("Select a valid stock location.");
    }

    if (!["Damaged", "Personal Use"].includes(type)) {
        throw new Error("Select a valid stock out type.");
    }

    if (!Number.isInteger(quantity) || quantity <= 0) {
        throw new Error("Enter a valid quantity.");
    }

    const batch = stockBatches.find(
        x => x.id === batchId
    );

    if (!batch) {
        throw new Error("Selected stock batch not found.");
    }

    const available = location === "godown"
        ? Number(batch.godown_pieces || 0)
        : Number(batch.shop_pieces || 0);

    if (quantity > available) {
        throw new Error(
            `Only ${available} eggs available in ${location}.`
        );
    }

    const { error } = await supabaseClient.rpc(
        "create_stock_out",
        {
            p_business_id: BUSINESS_ID,
            p_batch_id: batchId,
            p_stock_location: location,
            p_out_type: String(type).trim().toLowerCase().replace(/\s+/g, "_"),
            p_quantity_pieces: quantity,
            p_note: note
        }
    );

    if (error) throw error;

    await loadCloudData();
    await loadLocationStock();
}

/* ==========================================
   CUSTOMER PAYMENT SUMMARY
========================================== */

function getCustomerPaymentTotal(customerId) {

    return db.payments
        .filter(x => x.customer_id === customerId)
        .reduce(
            (sum, x) => sum + Number(x.amount || 0),
            0
        );
}

/* ==========================================
   SALES TOTAL
========================================== */

function getSalesTotal() {

    return db.sales.reduce(
        (sum, x) => sum + Number(x.total_amount || 0),
        0
    );
}

/* ==========================================
   PURCHASE TOTAL
========================================== */

function getPurchaseTotal() {

    return db.stocks.reduce(
        (sum, x) => {

            const quantity =
                Number(x.purchased_pieces || 0);

            const rate =
                Number(x.purchase_rate_per_tray || 0);

            return sum + (quantity / 30) * rate;

        },
        0
    );
}
/* ==========================================
   EGGS DETAILS - SUPABASE HOME.JS
   PART 3: MODALS + DASHBOARD + RECORDS
========================================== */

/* ==========================================
   OPEN MODAL
========================================== */

function openModal(type) {

    const titles = {
        stock: "Add Purchase Stock",
        sale: "Add Sale / Udhar",
        udhar: "Add Udhar",
        out: "Stock Out"
    };

    // Udhar uses the same sale form.
    if (type === "udhar") type = "sale";

    let body = "";

    /* PURCHASE FORM */

    if (type === "stock") {

        body = `
            <div class="form-grid">

                <div class="form-group">
                    <label>Tray Quantity</label>
                    <input id="mTrays" type="number"
                        min="0" step="1" value="0">
                </div>

                <div class="form-group">
                    <label>Purchase Rate per Tray (₹)</label>
                    <input id="mTrayRate" type="number"
                        min="0.01" step="0.01" value="0">
                </div>

                <div class="form-group">
                    <label>Loose Eggs</label>
                    <input id="mPieces" type="number"
                        min="0" max="29" step="1" value="0">
                </div>

                <div class="form-group">
                    <label>Supplier Name (Optional)</label>
                    <input id="mSupplier" type="text">
                </div>

                <div class="form-group full">
                    <div class="calculated" id="mCalc">
                        Total: ₹0.00 | Quantity: 0 eggs
                    </div>
                    <p class="hint">1 tray = 30 eggs.</p>
                </div>

            </div>
        `;
    }

    /* SALE / UDHAR FORM */

    if (type === "sale") {

        body = `
            <div class="form-grid">

                <div class="form-group">
                    <label>Tray Quantity</label>
                    <input id="mTrays" type="number"
                        min="0" step="1" value="0">
                </div>

                <div class="form-group">
                    <label>Piece Quantity</label>
                    <input id="mPieces" type="number"
                        min="0" max="29" step="1" value="0">
                </div>

                <div class="form-group full">
                    <label>Selling Rate per Tray (₹)</label>
                    <input id="mTrayRate" type="number"
                        min="0.01" step="0.01" value="0">
                </div>

                <div class="form-group full">
                    <div class="calculated" id="mCalc">
                        Total: ₹0.00 | Quantity: 0 eggs
                    </div>
                </div>

                <div class="form-group full">
                    <label>Payment Mode</label>
                    <select id="mMode">
                        <option value="CASH">CASH</option>
                        <option value="UPI">UPI</option>
                        <option value="UDHAR">UDHAR</option>
                    </select>
                </div>

                <div class="form-group full hidden"
                    id="saleCustomerGroup">

                    <label>Select Customer</label>

                    <select id="saleCustomer">
                        <option value="">Select Customer</option>
                    </select>

                    <button type="button" class="btn"
                        id="addCustomerBtn">
                        + Add New Customer
                    </button>

                    <div id="newCustomerFields" class="hidden">

                        <div class="form-group">
                            <label>Customer Name *</label>
                            <input id="newCustomerName">
                        </div>

                        <div class="form-group">
                            <label>Mobile Number</label>
                            <input id="newCustomerMobile">
                        </div>

                        <div class="form-group">
                            <label>Address</label>
                            <input id="newCustomerAddress">
                        </div>

                        <button type="button" class="btn"
                            id="saveCustomerBtn">
                            Save Customer
                        </button>

                    </div>
                </div>
            </div>
        `;
    }

    /* STOCK OUT FORM */

    if (type === "out") {

        body = `
            <div class="form-grid">

                <div class="form-group full">
                    <label>Stock Location</label>
                    <select id="mLocation">
                        <option value="godown">Godown</option>
                        <option value="shop">Shop</option>
                    </select>
                </div>

                <div class="form-group full">
                    <label>Select Stock Batch</label>
                    <select id="mBatch"></select>
                </div>

                <div class="form-group full">
                    <label>Stock Out Type</label>
                    <select id="mReason">
                        <option value="Damaged">Damaged / Kharab</option>
                        <option value="Personal Use">Personal Use</option>
                    </select>
                </div>

                <div class="form-group full">
                    <label>Quantity (Eggs)</label>
                    <input id="mQuantity" type="number"
                        min="1" step="1">
                </div>

                <div class="form-group full">
                    <label>Note (Optional)</label>
                    <input id="mNote" type="text">
                </div>

            </div>
        `;
    }

    $("modalRoot").innerHTML = `
        <div class="modal-backdrop" id="modalBackdrop">

            <div class="modal">

                <div class="modal-head">
                    <h2>${titles[type]}</h2>
                    <button class="close" id="closeModal">
                        &times;
                    </button>
                </div>

                <form id="entryForm">

                    ${body}

                    <button class="submit" type="submit">
                        SAVE RECORD
                    </button>

                </form>

            </div>

        </div>
    `;

    $("closeModal").onclick = closeModal;

    $("modalBackdrop").onclick = e => {
        if (e.target.id === "modalBackdrop") {
            closeModal();
        }
    };

    /* CALCULATION */

    const update = () => {

        const t = Number($("mTrays")?.value || 0);
        const p = Number($("mPieces")?.value || 0);
        const rate = Number($("mTrayRate")?.value || 0);

        const quantity = eggs(t, p);

        if ($("mCalc")) {
            $("mCalc").textContent =
                `Total: ${money((quantity / 30) * rate)} | Quantity: ${quantity} eggs`;
        }
    };

    ["mTrays", "mPieces", "mTrayRate"].forEach(id => {
        $(id)?.addEventListener("input", update);
    });

    /* SALE CUSTOMER EVENTS */

    if (type === "sale") {

        loadCustomers();

        $("mMode").onchange = e => {

            const isUdhar = e.target.value === "UDHAR";

            $("saleCustomerGroup").classList.toggle(
                "hidden",
                !isUdhar
            );
        };

        $("addCustomerBtn").onclick = () => {
            $("newCustomerFields").classList.toggle("hidden");
        };

        $("saveCustomerBtn").onclick = async () => {

            try {

                const customer = await saveCustomer(
                    $("newCustomerName").value,
                    $("newCustomerMobile").value,
                    $("newCustomerAddress").value
                );

                await loadCustomers();

                $("saleCustomer").value = customer.id;

                $("newCustomerName").value = "";
                $("newCustomerMobile").value = "";
                $("newCustomerAddress").value = "";

                $("newCustomerFields").classList.add("hidden");

                alert("Customer saved successfully!");

            } catch (error) {
                alert("Customer save failed: " + error.message);
            }
        };
    }

    /* STOCK OUT BATCH OPTIONS */

    if (type === "out") {

        const fillBatches = () => {

            const location = $("mLocation").value;

            const select = $("mBatch");

            const rows = stockBatches.filter(x =>
                Number(
                    location === "godown"
                        ? x.godown_pieces
                        : x.shop_pieces
                ) > 0
            );

            select.innerHTML =
                '<option value="">Select Batch</option>';

            rows.forEach(batch => {

                const available = Number(
                    location === "godown"
                        ? batch.godown_pieces
                        : batch.shop_pieces
                );

                const option = document.createElement("option");

                option.value = batch.id;

                option.textContent =
                    `${batch.purchase_date} | ${batch.supplier_name || "—"} | ${available} eggs`;

                select.appendChild(option);
            });
        };

        $("mLocation").onchange = fillBatches;

        fillBatches();
    }

    update();

    /* FORM SUBMISSION */

    $("entryForm").onsubmit = async e => {

        e.preventDefault();

        const submitButton =
            $("entryForm").querySelector(".submit");

        submitButton.disabled = true;
        submitButton.textContent = "SAVING...";

        try {

            /* PURCHASE */

            if (type === "stock") {

                const t = Number($("mTrays").value);
                const p = Number($("mPieces").value);
                const rate = Number($("mTrayRate").value);

                if (
                    !Number.isInteger(t) ||
                    !Number.isInteger(p) ||
                    t < 0 ||
                    p < 0 ||
                    p >= 30 ||
                    eggs(t, p) <= 0 ||
                    !Number.isFinite(rate) ||
                    rate <= 0
                ) {
                    throw new Error("Enter valid purchase details.");
                }

                await savePurchase(
                    t,
                    p,
                    rate,
                    $("mSupplier").value.trim() || "—"
                );

                closeModal();

                await refreshApplication();

                alert("Purchase saved successfully!");

                return;
            }

            /* SALE / UDHAR */

            if (type === "sale") {

                const t = Number($("mTrays").value);
                const p = Number($("mPieces").value);
                const rate = Number($("mTrayRate").value);
                const mode = $("mMode").value;

                const customerId =
                    mode === "UDHAR"
                        ? $("saleCustomer").value
                        : null;

                await saveSale(
                    t,
                    p,
                    rate,
                    mode,
                    customerId
                );

                closeModal();

                await refreshApplication();

                alert(
                    mode === "UDHAR"
                        ? "Udhar saved successfully!"
                        : "Sale saved successfully!"
                );

                return;
            }

            /* STOCK OUT */

            if (type === "out") {

                await saveStockOut(
                    $("mBatch").value,
                    $("mLocation").value,
                    $("mReason").value,
                    Number($("mQuantity").value),
                    $("mNote").value.trim() || null
                );

                closeModal();

                await refreshApplication();

                alert("Stock out saved successfully!");

                return;
            }

        } catch (error) {

            console.error("Save error:", error);

            alert("Save failed: " + error.message);

        } finally {

            if ($("entryForm")) {
                const button =
                    $("entryForm").querySelector(".submit");

                if (button) {
                    button.disabled = false;
                    button.textContent = "SAVE RECORD";
                }
            }
        }
    };
}

/* ==========================================
   CLOSE MODAL
========================================== */

function closeModal() {
    if ($("modalRoot")) {
        $("modalRoot").innerHTML = "";
    }
}

/* ==========================================
   DASHBOARD
========================================== */

function renderHome() {

    if (!$("todayActivity")) return;

    const day = today();

    const purchasesToday = db.stocks.filter(
        x => recordDate(x.purchase_date) === day
    );

    const salesToday = db.sales.filter(
        x => recordDate(x.sale_date) === day
    );

    const paymentsToday = db.payments.filter(
        x => recordDate(x.payment_date) === day
    );

    const purchaseAmount = purchasesToday.reduce(
        (sum, x) =>
            sum +
            (Number(x.purchased_pieces || 0) / 30) *
            Number(x.purchase_rate_per_tray || 0),
        0
    );

    const saleAmount = salesToday.reduce(
        (sum, x) =>
            sum + Number(x.total_amount || 0),
        0
    );

    const cash = salesToday
        .filter(x =>
            String(x.payment_method || "").toUpperCase() === "CASH"
        )
        .reduce(
            (sum, x) => sum + Number(x.total_amount || 0),
            0
        );

    const upi = salesToday
        .filter(x =>
            String(x.payment_method || "").toUpperCase() === "UPI"
        )
        .reduce(
            (sum, x) => sum + Number(x.total_amount || 0),
            0
        );

    const cashPayments = paymentsToday
        .filter(x =>
            String(x.payment_method || "").toUpperCase() === "CASH"
        )
        .reduce(
            (sum, x) => sum + Number(x.amount || 0),
            0
        );

    const upiPayments = paymentsToday
        .filter(x =>
            String(x.payment_method || "").toUpperCase() === "UPI"
        )
        .reduce(
            (sum, x) => sum + Number(x.amount || 0),
            0
        );

    const totals = getStockTotals();

    const remainingValue = stockBatches.reduce(
        (sum, x) => {

            const remaining =
                Number(x.godown_pieces || 0) +
                Number(x.shop_pieces || 0);

            return sum +
                (remaining / 30) *
                Number(x.purchase_rate_per_tray || 0);
        },
        0
    );

    const outstanding = db.customers.reduce(
        (sum, customer) =>
            sum + customerBalance(customer.id),
        0
    );

    /* DASHBOARD CARDS */

    if ($("todayPurchase")) {
        $("todayPurchase").textContent = money(purchaseAmount);
    }

    if ($("todaySaleAmount")) {
        $("todaySaleAmount").textContent = money(saleAmount);
    }

    if ($("cashToday")) {
        $("cashToday").textContent =
            money(cash + cashPayments);
    }

    if ($("upiToday")) {
        $("upiToday").textContent =
            money(upi + upiPayments);
    }

    if ($("pendingUdhar")) {
        $("pendingUdhar").textContent = money(outstanding);
    }

    if ($("remainingValue")) {
        $("remainingValue").textContent =
            money(remainingValue);
    }

    if ($("trayStock")) {
        $("trayStock").textContent =
            Math.floor(totals.total / 30);
    }

    if ($("looseStock")) {
        $("looseStock").textContent =
            totals.total % 30;
    }

    /* TODAY ACTIVITY */

    const rows = [];

    // PURCHASES
    purchasesToday.forEach(x => rows.push({

        id: x.id,
        entryType: "purchase",

        date: x.purchase_date,
        time: recordTime(x.created_at),

        type: "Purchase",

        details:
            `${x.supplier_name || "—"} · ${x.purchased_pieces} eggs`,

        amount: money(
            (Number(x.purchased_pieces || 0) / 30) *
            Number(x.purchase_rate_per_tray || 0)
        ),

        mode: "Purchase"

    }));

    // SALES AND UDHAAR
    salesToday.forEach(x => {

        const customer = db.customers.find(
            c => c.id === x.customer_id
        );

        const paymentMethod =
            String(x.payment_method || "").toUpperCase();

        rows.push({

            id: x.id,
            entryType: "sale",

            date: x.sale_date,
            time: recordTime(x.created_at),

            type: paymentMethod === "UDHAR"
                ? "Udhar"
                : "Sale",

            details:
                customer?.name || `${x.quantity_pieces} eggs`,

            amount: money(x.total_amount),

            mode: paymentMethod

        });

    });

    // PAYMENTS RECEIVED
    paymentsToday.forEach(x => {

        const customer = db.customers.find(
            c => c.id === x.customer_id
        );

        rows.push({

            id: x.id,
            entryType: "payment",

            date: x.payment_date,
            time: recordTime(x.created_at),

            type: "Payment Received",

            details: customer?.name || "Customer",

            amount: money(x.amount),

            mode: String(x.payment_method || "").toUpperCase()

        });

    });

    // STOCK OUT
    db.outs
        .filter(x => recordDate(x.out_date) === day)
        .forEach(x => rows.push({

            id: x.id,
            entryType: "stock_out",

            date: x.out_date,
            time: recordTime(x.created_at),

            type: x.out_type,

            details:
                `${x.quantity_pieces} eggs · ${x.stock_location}`,

            amount: "—",

            mode: "Stock Out"

        }));

    // SORT BY DATE AND TIME
    rows.sort((a, b) =>
        (b.date + b.time).localeCompare(a.date + a.time)
    );

    // DISPLAY TABLE
    $("todayActivity").innerHTML = rows.map(x => `

        <tr>

            <td>${esc(x.time)}</td>

            <td>${esc(x.type)}</td>

            <td>${esc(x.details)}</td>

            <td>${x.amount}</td>

            <td>${esc(x.mode)}</td>

            <td>
                <button
                    class="btn danger"
                    onclick="deleteEntry('${x.entryType}', '${x.id}')">
                    Delete
                </button>
            </td>

        </tr>

    `).join("");

    // EMPTY MESSAGE
    $("todayEmpty")?.classList.toggle(
        "hidden",
        rows.length > 0
    );

}
/* ==========================================
   RECEIVE PAYMENT
========================================== */

window.receivePayment = async function(customerId) {

    const customer = db.customers.find(
        x => x.id === customerId
    );

    if (!customer) {
        return alert("Customer not found.");
    }

    const due = customerBalance(customerId);

    if (due <= 0) {
        return alert("No pending balance.");
    }

    const amount = Number(prompt(
        `Customer: ${customer.name}\nRemaining: ${money(due)}\nEnter amount received:`
    ));

    if (!Number.isFinite(amount) || amount <= 0) return;

    if (amount > due) {
        return alert("Payment cannot exceed pending balance.");
    }

    const mode = prompt(
        "Payment mode: CASH or UPI",
        "CASH"
    );

    if (!mode) return;

    const paymentMode = mode.trim().toUpperCase();

    if (!["CASH", "UPI"].includes(paymentMode)) {
        return alert("Enter CASH or UPI.");
    }

    try {

        await receiveCustomerPayment(
            customerId,
            amount,
            paymentMode
        );

        await refreshApplication();

        alert("Payment received successfully!");

    } catch (error) {

        alert("Payment failed: " + error.message);
    }
};

/* ==========================================
   RECORDS PAGE
========================================== */

function initRecords() {

    if (!$("recordBody")) return;

    let active = "all";

    function render() {

        const from = $("fromDate").value;
        const to = $("toDate").value;

        if (from && to && from > to) {
            alert("From date cannot be later than To date.");
            return;
        }

        const inRange = date =>
            (!from || date >= from) &&
            (!to || date <= to);

        const purchases = db.stocks.filter(
            x => inRange(recordDate(x.purchase_date))
        );

        const sales = db.sales.filter(
            x => inRange(recordDate(x.sale_date))
        );

        const payments = db.payments.filter(
            x => inRange(recordDate(x.payment_date))
        );

        const outs = db.outs.filter(
            x => inRange(recordDate(x.out_date))
        );

        /* SUMMARY */

        $("fPurchaseQty").textContent =
            purchases.reduce(
                (sum, x) =>
                    sum + Number(x.purchased_pieces || 0),
                0
            ) + " eggs";

        $("fSaleQty").textContent =
            sales.reduce(
                (sum, x) =>
                    sum + Number(x.quantity_pieces || 0),
                0
            ) + " eggs";

        $("fSalesAmount").textContent = money(
            sales.reduce(
                (sum, x) =>
                    sum + Number(x.total_amount || 0),
                0
            )
        );

        $("fPayments").textContent = money(
            payments.reduce(
                (sum, x) => sum + Number(x.amount || 0),
                0
            )
        );

        let rows = [];

        /* PURCHASE RECORDS */

        purchases.forEach(x => rows.push({

            id: x.id,
            entryType: "purchase",

            kind: "Stock",

            date: recordDate(x.purchase_date),
            time: recordTime(x.created_at),

            details:
                `${x.supplier_name || "—"} · ${x.purchased_pieces} eggs`,

            amount: money(
                (Number(x.purchased_pieces || 0) / 30) *
                Number(x.purchase_rate_per_tray || 0)
            ),

            status: "Purchased"

        }));

        /* SALE AND UDHAAR RECORDS */

        sales.forEach(x => {

            const paymentMethod = String(
                x.payment_method || ""
            ).trim().toUpperCase();

            const isUdhar = paymentMethod === "UDHAR";

            const customer = db.customers.find(
                c => c.id === x.customer_id
            );

            rows.push({

                id: x.id,
                customerId: x.customer_id,

                entryType: "sale",

                kind: isUdhar ? "Udhar" : "Sale",

                date: recordDate(x.sale_date),
                time: recordTime(x.created_at),

                details:
                    `${customer?.name || "—"} · ${x.quantity_pieces} eggs`,

                amount: money(x.total_amount),

                status: isUdhar ? "Pending" : paymentMethod

            });

        });

        /* PAYMENT RECORDS */

        payments.forEach(x => {

            const customer = db.customers.find(
                c => c.id === x.customer_id
            );

            rows.push({

                id: x.id,

                entryType: "payment",

                kind: "Payment",

                date: recordDate(x.payment_date),
                time: recordTime(x.created_at),

                details: customer?.name || "Customer",

                amount: money(x.amount),

                status: String(
                    x.payment_method || ""
                ).toUpperCase()

            });

        });

        /* STOCK OUT RECORDS */

        outs.forEach(x => rows.push({

            id: x.id,

            entryType: "stock_out",

            kind: "Stock Out",

            date: recordDate(x.out_date),
            time: recordTime(x.created_at),

            details:
                `${x.out_type} · ${x.quantity_pieces} eggs · ${x.stock_location}`,

            amount: "—",

            status: "Stock reduced"

        }));

        /* FILTER AND SORT */

        rows = rows
            .filter(x =>
                active === "all" ||
                ({
                    stock: "Stock",
                    sales: "Sale",
                    udhar: "Udhar",
                    payments: "Payment",
                    out: "Stock Out"
                }[active] === x.kind)
            )
            .sort((a, b) =>
                (b.date + b.time).localeCompare(a.date + a.time)
            );

        /* TABLE HEADING */

        $("recordHead").innerHTML = `
            <tr>
                <th>Date</th>
                <th>Time</th>
                <th>Type</th>
                <th>Details</th>
                <th>Amount</th>
                <th>Mode / Status</th>
                <th>Action</th>
            </tr>
        `;

        /* TABLE DATA */

        $("recordBody").innerHTML = rows.map(x => `

            <tr>

                <td>${esc(x.date)}</td>

                <td>${esc(x.time)}</td>

                <td>
                    <span class="badge">
                        ${esc(x.kind)}
                    </span>
                </td>

                <td>${esc(x.details)}</td>

                <td>${x.amount}</td>

                <td>${esc(x.status)}</td>

                <td>

                    ${
                        x.kind === "Udhar"
                            ? `
                                <button
                                    class="btn"
                                    onclick="receivePayment('${x.customerId}')">
                                    Receive
                                </button>
                            `
                            : ""
                    }

                    <button
                        class="btn danger"
                        onclick="deleteEntry('${x.entryType}', '${x.id}')">
                        Delete
                    </button>

                </td>

            </tr>

        `).join("");

        /* EMPTY MESSAGE */

        $("recordEmpty")?.classList.toggle(
            "hidden",
            rows.length > 0
        );

    }

    /* APPLY FILTER */

    $("applyFilter").onclick = render;

    /* RESET FILTER */

    $("resetFilter").onclick = () => {

        $("fromDate").value = "";
        $("toDate").value = "";

        render();

    };

    /* TABS */

    document.querySelectorAll(".tab").forEach(button => {

        button.onclick = () => {

            document.querySelectorAll(".tab").forEach(t =>
                t.classList.remove("active")
            );

            button.classList.add("active");

            active = button.dataset.tab;

            render();

        };

    });

    /* EXPORT CLOUD BACKUP */

    if ($("exportBtn")) {

        $("exportBtn").onclick = async () => {

            try {

                await loadCloudData();

                const backup = {

                    exported_at: new Date().toISOString(),

                    business_id: BUSINESS_ID,

                    stocks: db.stocks,

                    transfers: db.transfers,

                    sales: db.sales,

                    customers: db.customers,

                    payments: db.payments,

                    outs: db.outs,

                    saleDetails: db.saleDetails

                };

                const blob = new Blob(
                    [JSON.stringify(backup, null, 2)],
                    { type: "application/json" }
                );

                const url = URL.createObjectURL(blob);

                const a = document.createElement("a");

                a.href = url;

                a.download =
                    "egg-business-backup-" + today() + ".json";

                a.click();

                setTimeout(() =>
                    URL.revokeObjectURL(url), 1000
                );

            } catch (error) {

                alert("Backup failed: " + error.message);

            }

        };

    }

    /* IMPORT DISABLED */

    const importInput = $("importFile");

    if (importInput) {

        importInput.disabled = true;

        importInput.title =
            "Cloud restore will be added separately.";

    }

    render();

}

/* ==========================================
   REFRESH APPLICATION
========================================== */
async function refreshApplication() {

    await loadCloudData();

    await loadLocationStock();

    renderHome();

    if ($("recordBody")) {
        initRecordsRefresh();
    }
}

function initRecordsRefresh() {

    const active = document.querySelector(".tab.active");

    active?.click();
}

/* ==========================================
   INITIALIZE HOME
========================================== */

async function initHome() {

    if (!$("todayActivity")) return;

    try {

        if ($("todayLabel")) {
            $("todayLabel").textContent =
                new Date().toLocaleDateString(
                    "en-IN",
                    {
                        weekday: "short",
                        day: "2-digit",
                        month: "short",
                        year: "numeric"
                    }
                );
        }

        await loadCloudData();

        await loadLocationStock();

        await loadCustomers();

        renderHome();

        if ($("transferBtn")) {
            $("transferBtn").onclick =
                transferGodownToShop;
        }

    } catch (error) {

        console.error("Dashboard loading error:", error);

        alert("Dashboard loading failed: " + error.message);
    }
}

/* ==========================================
   INITIALIZE RECORDS
========================================== */

async function initRecordsPage() {

    if (!$("recordBody")) return;

    try {

        await loadCloudData();

        initRecords();

    } catch (error) {

        console.error("Records loading error:", error);

        alert("Records loading failed: " + error.message);
    }
}

/* ==========================================
   PAGE LOAD
========================================== */

document.addEventListener("DOMContentLoaded", async () => {

    if (!window.supabaseClient) {
        console.error("Supabase client not found.");
        alert("Supabase is not loaded.");
        return;
    }

    const { data, error } =
        await supabaseClient.auth.getSession();

    if (error || !data.session) {
        window.location.href = "login.html";
        return;
    }

    await initHome();

    await initRecordsPage();

});
async function deleteEntry(type, id) {

    const labels = {
        purchase: "Purchase",
        sale: "Sale / Udhar",
        payment: "Payment",
        stock_out: "Stock Out",
        transfer: "Transfer"
    };

    const label = labels[type] || "Entry";

    if (!confirm(
        `Are you sure you want to delete this ${label}?\n\nStock and balance will be adjusted automatically where possible.`
    )) {
        return;
    }

    try {

        const { error } = await supabaseClient.rpc(
            "delete_business_entry",
            {
                p_business_id: BUSINESS_ID,
                p_entry_type: type,
                p_entry_id: id
            }
        );

        if (error) throw error;

        await refreshApplication();

        alert("Entry deleted successfully!");

    } catch (err) {

        console.error("Delete error:", err);

        alert("Delete failed: " + err.message);

    }
}

window.deleteEntry = deleteEntry;