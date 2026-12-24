import React, { useCallback, useEffect, useState } from "react";
import {
  RefreshCw,
  Download,
  Upload,
  Landmark,
  CreditCard,
  Truck,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Eye,
  Plus,
  X,
  FileSpreadsheet,
  ShieldCheck,
} from "lucide-react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import api from "../../services/api";
import ActionMenu from "./ActionMenu";

const inr = (n) =>
  `₹${Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const fmtDate = (d) =>
  d
    ? new Date(d).toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

const STATUS_STYLE = {
  MATCHED: "bg-[#15803d]/12 text-[#15803d]",
  BANK_CONFIRMED: "bg-[#15803d]/15 text-[#15803d]",
  captured: "bg-[#15803d]/12 text-[#15803d]",
  processed: "bg-[#15803d]/12 text-[#15803d]",
  SUCCESS: "bg-[#15803d]/12 text-[#15803d]",
  PROVIDER_REPORTED: "bg-amber-100 text-amber-800",
  PARTIALLY_MATCHED: "bg-amber-100 text-amber-800",
  PENDING: "bg-amber-100 text-amber-800",
  created: "bg-amber-100 text-amber-800",
  authorized: "bg-blue-100 text-blue-700",
  UNMATCHED: "bg-red-100 text-red-700",
  FAILED: "bg-red-100 text-red-700",
  failed: "bg-red-100 text-red-700",
  DISPUTED: "bg-red-100 text-red-700",
  MANUAL_REVIEW_REQUIRED: "bg-purple-100 text-purple-700",
};

const Badge = ({ value }) => (
  <span
    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
      STATUS_STYLE[value] || "bg-stone-100 text-stone-600"
    }`}
  >
    {String(value || "—").replace(/_/g, " ")}
  </span>
);

const KpiCard = ({ label, value, sub, tone = "maroon", icon: Icon }) => {
  const toneCls = {
    maroon: "border-[#790d16]/15 text-[#790d16]",
    green: "border-[#15803d]/20 text-[#15803d]",
    gold: "border-amber-500/25 text-amber-700",
    red: "border-red-200 text-red-700",
    slate: "border-stone-200 text-[#33221c]",
  }[tone];
  return (
    <div className={`rounded-2xl border bg-white p-4 shadow-sm ${toneCls}`}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6b5a54]">{label}</p>
        {Icon && <Icon className="h-4 w-4 shrink-0 opacity-75" />}
      </div>
      <p className="mt-1.5 text-xl font-bold tracking-tight sm:text-2xl">{value}</p>
      {sub && <p className="mt-1 text-[11px] text-[#6b5a54]">{sub}</p>}
    </div>
  );
};

const RANGES = [
  { id: "today", label: "Today" },
  { id: "7d", label: "7 Days" },
  { id: "30d", label: "30 Days" },
  { id: "90d", label: "90 Days" },
  { id: "all", label: "All Time" },
  { id: "custom", label: "Custom" },
];

const FinancialSettlementDashboard = () => {
  const [subTab, setSubTab] = useState("overview");
  const [range, setRange] = useState("30d");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const [overview, setOverview] = useState(null);
  const [razorpay, setRazorpay] = useState(null);
  const [shadowfax, setShadowfax] = useState(null);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [toast, setToast] = useState({ type: "", text: "" });
  const [detailModal, setDetailModal] = useState(null);
  const [showWalletForm, setShowWalletForm] = useState(false);
  const [walletForm, setWalletForm] = useState({
    txnRef: "",
    txnDate: new Date().toISOString().slice(0, 10),
    txnType: "RECHARGE",
    amountInr: "",
    gstInr: "0",
    closingBalanceInr: "",
    awbNumber: "",
    orderNumber: "",
    notes: "",
  });

  const buildQuery = useCallback(() => {
    const p = new URLSearchParams({ range });
    if (range === "custom") {
      if (fromDate) p.set("from", fromDate);
      if (toDate) p.set("to", toDate);
    }
    return p.toString();
  }, [range, fromDate, toDate]);

  const showNotice = (type, text) => {
    setToast({ type, text });
    setTimeout(() => setToast({ type: "", text: "" }), 5500);
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    const q = buildQuery();
    try {
      const [ovRes, rzRes, sxRes] = await Promise.all([
        api.get(`/api/finance/overview?${q}`),
        api.get(`/api/finance/razorpay/summary?${q}`),
        api.get(`/api/finance/shadowfax/summary?${q}`),
      ]);
      setOverview(ovRes.data);
      setRazorpay(rzRes.data);
      setShadowfax(sxRes.data);
    } catch (err) {
      showNotice("err", err?.userMessage || "Failed to load financial settlement data.");
    } finally {
      setLoading(false);
    }
  }, [buildQuery]);

  useEffect(() => {
    if (range === "custom" && !fromDate) return;
    loadAll();
  }, [loadAll, range, fromDate]);

  const handleRazorpaySync = async () => {
    setSyncing(true);
    try {
      const { data } = await api.post("/api/finance/razorpay/sync", {});
      showNotice("ok", data?.message || "Razorpay data synced successfully.");
      await loadAll();
    } catch (err) {
      showNotice("err", err?.userMessage || "Razorpay sync failed.");
    } finally {
      setSyncing(false);
    }
  };

  const handleReconcile = async () => {
    setSyncing(true);
    try {
      const { data } = await api.post("/api/finance/reconcile", {});
      showNotice("ok", data?.message || "Reconciliation completed.");
      await loadAll();
    } catch (err) {
      showNotice("err", err?.userMessage || "Reconciliation failed.");
    } finally {
      setSyncing(false);
    }
  };

  const downloadCsv = async (path, filename) => {
    try {
      const res = await api.get(`${path}?${buildQuery()}`, { responseType: "blob" });
      const url = URL.createObjectURL(new Blob([res.data], { type: "text/csv" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    } catch (err) {
      showNotice("err", err?.userMessage || "CSV export failed.");
    }
  };

  const handleCsvUpload = async (file, endpoint, label) => {
    if (!file) return;
    try {
      const csvText = await file.text();
      const { data } = await api.post(endpoint, { csvText });
      showNotice("ok", data?.message || `${label} imported.`);
      await loadAll();
    } catch (err) {
      showNotice("err", err?.userMessage || `Could not import ${label}.`);
    }
  };

  const handleAddWalletTxn = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.post("/api/finance/shadowfax/wallet-txns", walletForm);
      showNotice("ok", data?.message || "Wallet entry saved.");
      setShowWalletForm(false);
      setWalletForm({
        txnRef: "",
        txnDate: new Date().toISOString().slice(0, 10),
        txnType: "RECHARGE",
        amountInr: "",
        gstInr: "0",
        closingBalanceInr: "",
        awbNumber: "",
        orderNumber: "",
        notes: "",
      });
      await loadAll();
    } catch (err) {
      showNotice("err", err?.userMessage || "Failed to record wallet entry.");
    }
  };

  const s = overview?.summary || {};
  const rzM = razorpay?.metrics || {};
  const sxM = shadowfax?.metrics || {};

  return (
    <div className="space-y-5">
      {/* Header Controls */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#790d16]/12 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-bold text-[#790d16]">Financial Settlement & Reconciliation</h2>
          <p className="text-xs text-[#6b5a54]">
            100% real provider records — Razorpay settlements, Shadowfax wallet & bank UTR verification.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={syncing}
            onClick={handleRazorpaySync}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#790d16] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5a0a11] disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`} />
            Sync Razorpay
          </button>
          <button
            type="button"
            disabled={syncing}
            onClick={handleReconcile}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#15803d] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-60"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Reconcile
          </button>
        </div>
      </div>

      {toast.text && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-medium ${
            toast.type === "ok"
              ? "border-[#15803d]/25 bg-[#15803d]/10 text-[#15803d]"
              : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {toast.type === "ok" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {/* Tabs & Date Filters */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="inline-flex rounded-full border border-[#790d16]/15 bg-[#fffaf5] p-1">
          {[
            { id: "overview", label: "Financial Overview", icon: Landmark },
            { id: "razorpay", label: "Razorpay", icon: CreditCard },
            { id: "shadowfax", label: "Shadowfax", icon: Truck },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                subTab === id
                  ? "bg-[#790d16] text-white shadow-sm"
                  : "text-[#6b5a54] hover:text-[#790d16]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {RANGES.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setRange(r.id)}
              className={`rounded-full px-3 py-1.5 text-[11px] font-semibold transition ${
                range === r.id
                  ? "bg-[#790d16] text-white"
                  : "border border-[#790d16]/15 bg-white text-[#6b5a54] hover:bg-[#fff5f3]"
              }`}
            >
              {r.label}
            </button>
          ))}
          {range === "custom" && (
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="rounded-lg border border-[#790d16]/20 bg-white px-2 py-1 text-xs"
              />
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="rounded-lg border border-[#790d16]/20 bg-white px-2 py-1 text-xs"
              />
            </div>
          )}
        </div>
      </div>

      {loading && (
        <div className="rounded-2xl border border-[#790d16]/10 bg-white p-8 text-center text-xs text-[#6b5a54]">
          Loading real financial ledger data...
        </div>
      )}

      {/* ---------------- TAB 1: COMBINED FINANCIAL OVERVIEW ---------------- */}
      {!loading && subTab === "overview" && (
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              label="Customers Paid (Orders)"
              value={inr(s.customerPaidTotalInr)}
              sub={`COD Delivered: ${inr(s.codCollectedInr)}`}
              icon={Landmark}
              tone="slate"
            />
            <KpiCard
              label="Razorpay Collected"
              value={inr(s.razorpayCollectedInr)}
              sub={`Env: ${overview?.providerStatus?.razorpayEnv || "—"}`}
              icon={CreditCard}
              tone="green"
            />
            <KpiCard
              label="Razorpay Deductions"
              value={inr(s.razorpayDeductionsInr)}
              sub={`Fees ${inr(s.razorpayFeesInr)} • GST ${inr(s.razorpayGstInr)} • Refunds ${inr(s.razorpayRefundsInr)}`}
              icon={AlertTriangle}
              tone="red"
            />
            <KpiCard
              label="Net Financial Position"
              value={inr(s.netFinancialPositionInr)}
              sub="Collected − Deductions + COD − SFX Expenses + Credits"
              icon={ShieldCheck}
              tone="maroon"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              label="Razorpay Settled (Provider)"
              value={inr(s.razorpaySettledProviderReportedInr)}
              sub="Reported by Razorpay API"
              tone="gold"
              icon={Clock}
            />
            <KpiCard
              label="Bank Confirmed Credits"
              value={inr(s.razorpayBankConfirmedInr)}
              sub={`${s.bankEntriesCount || 0} bank CSV rows matched`}
              tone="green"
              icon={CheckCircle2}
            />
            <KpiCard
              label="Pending with Razorpay"
              value={inr(s.razorpayPendingSettlementInr)}
              sub="Collected but unsettled"
              tone="gold"
              icon={Clock}
            />
            <KpiCard
              label="Shadowfax Net Expenses"
              value={inr(s.shadowfaxExpensesInr)}
              sub={`Recharged ${inr(s.shadowfaxRechargesInr)} • Credits ${inr(s.shadowfaxCreditsRefundsInr)}`}
              tone="maroon"
              icon={Truck}
            />
          </div>

          {/* Bank Statement Upload & Reconciliation Summary */}
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="rounded-2xl border border-[#790d16]/12 bg-white p-5 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-[#790d16]">Bank Statement UTR Verification</h3>
                  <p className="mt-1 text-xs text-[#6b5a54]">
                    Upload your bank CSV to upgrade settlements from{" "}
                    <strong className="text-amber-700">PROVIDER_REPORTED</strong> to{" "}
                    <strong className="text-[#15803d]">BANK_CONFIRMED</strong>.
                  </p>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#790d16] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#5a0a11]">
                  <Upload className="h-3.5 w-3.5" />
                  Upload Bank CSV
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    className="hidden"
                    onChange={(e) => {
                      handleCsvUpload(e.target.files?.[0], "/api/finance/bank/import-csv", "Bank CSV");
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
                {Object.entries(overview?.reconciliationBreakdown?.razorpayPayments || {}).map(([k, v]) => (
                  <div key={k} className="rounded-xl bg-[#fffaf5] p-2.5">
                    <p className="text-[10px] font-semibold text-[#6b5a54]">{k.replace(/_/g, " ")}</p>
                    <p className="mt-0.5 text-base font-bold text-[#33221c]">{v}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-[#790d16]/12 bg-white p-5 shadow-sm">
              <h3 className="text-sm font-bold text-[#790d16]">Sync & Audit History</h3>
              <div className="mt-3 max-h-56 space-y-2 overflow-y-auto pr-1">
                {(overview?.syncLogs || []).length === 0 ? (
                  <p className="text-xs text-[#6b5a54]">No sync runs recorded yet. Click “Sync Razorpay”.</p>
                ) : (
                  overview.syncLogs.map((log) => (
                    <div key={log._id} className="flex items-start justify-between gap-2 rounded-xl bg-[#fffaf5] px-3 py-2 text-xs">
                      <div>
                        <p className="font-semibold text-[#33221c]">
                          {log.provider} • {log.syncType}
                        </p>
                        <p className="text-[11px] text-[#6b5a54]">{log.message}</p>
                        <p className="text-[10px] text-[#6b5a54]/80">{fmtDate(log.createdAt)}</p>
                      </div>
                      <Badge value={log.status} />
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- TAB 2: RAZORPAY FINANCIAL DASHBOARD ---------------- */}
      {!loading && subTab === "razorpay" && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#790d16]/12 bg-[#fffaf5] px-4 py-3 text-xs">
            <span>
              Mode:{" "}
              <strong className="uppercase text-[#790d16]">{razorpay?.environment || "unconfigured"}</strong>
              {razorpay?.lastSync?.createdAt && (
                <span className="ml-3 text-[#6b5a54]">
                  Last synced: {fmtDate(razorpay.lastSync.createdAt)}
                </span>
              )}
            </span>
            <button
              type="button"
              onClick={() => downloadCsv("/api/finance/razorpay/export", "rg-razorpay-transactions.csv")}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#790d16]/25 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#790d16] hover:bg-[#fff5f3]"
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              label="Money Collected"
              value={inr(rzM.totalCollectedInr)}
              sub={`${rzM.successfulCount || 0} success • ${rzM.failedCount || 0} failed • ${rzM.pendingCount || 0} pending`}
              tone="green"
            />
            <KpiCard
              label="Exact Provider Fees + GST"
              value={inr((rzM.totalFeesInr || 0) + (rzM.totalGstOnFeesInr || 0))}
              sub={`Fees ${inr(rzM.totalFeesInr)} + GST ${inr(rzM.totalGstOnFeesInr)}`}
              tone="red"
            />
            <KpiCard
              label="Settled (Provider Reported)"
              value={inr(rzM.totalSettledProviderReportedInr)}
              sub={`Bank Confirmed: ${inr(rzM.totalBankConfirmedInr)}`}
              tone="gold"
            />
            <KpiCard
              label="Unsettled / Pending"
              value={inr(rzM.pendingUnsettledInr)}
              sub={`Refunds: ${inr(rzM.totalRefundsInr)}`}
              tone="maroon"
            />
          </div>

          {/* Real Daily Trend Chart */}
          {(razorpay?.dailySeries || []).length > 0 && (
            <div className="rounded-2xl border border-[#790d16]/12 bg-white p-5 shadow-sm">
              <h3 className="mb-3 text-sm font-bold text-[#790d16]">Razorpay Collections vs Deductions</h3>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={razorpay.dailySeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f0e6e1" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(val) => inr(val)} />
                    <Area type="monotone" dataKey="collected" stroke="#15803d" fill="#15803d" fillOpacity={0.14} name="Collected" />
                    <Area type="monotone" dataKey="deductions" stroke="#b91c1c" fill="#b91c1c" fillOpacity={0.12} name="Deductions" />
                    <Area type="monotone" dataKey="net" stroke="#790d16" fill="#790d16" fillOpacity={0.1} name="Net" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Settlements Table */}
          <div className="rounded-2xl border border-[#790d16]/12 bg-white p-4 shadow-sm">
            <h3 className="mb-3 text-sm font-bold text-[#790d16]">
              Razorpay Settlements — Bank Transfers ({(razorpay?.settlements || []).length})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead className="border-b border-[#790d16]/12 text-[11px] uppercase text-[#6b5a54]">
                  <tr>
                    <th className="py-2 pr-3">Settlement ID</th>
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 pr-3">Gross</th>
                    <th className="py-2 pr-3">Fees / GST</th>
                    <th className="py-2 pr-3">Net Transferred</th>
                    <th className="py-2 pr-3">UTR</th>
                    <th className="py-2 pr-3">Bank Verification</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#790d16]/8">
                  {(razorpay?.settlements || []).length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-6 text-center text-[#6b5a54]">
                        No Razorpay settlements synced yet for this period. Click “Sync Razorpay”.
                      </td>
                    </tr>
                  ) : (
                    razorpay.settlements.map((st) => (
                      <tr key={st._id} className="hover:bg-[#fffaf5]">
                        <td className="py-2.5 pr-3 font-mono font-semibold text-[#790d16]">{st.settlementId}</td>
                        <td className="py-2.5 pr-3">{fmtDate(st.settledAt)}</td>
                        <td className="py-2.5 pr-3">{inr(st.grossAmountInr)}</td>
                        <td className="py-2.5 pr-3 text-red-700">
                          {inr(st.feeInr)} / {inr(st.taxInr)}
                        </td>
                        <td className="py-2.5 pr-3 font-bold text-[#15803d]">{inr(st.netTransferredInr)}</td>
                        <td className="py-2.5 pr-3 font-mono">{st.utr || "—"}</td>
                        <td className="py-2.5 pr-3">
                          <Badge value={st.bankVerificationStatus} />
                        </td>
                        <td className="py-2.5 text-right">
                          <ActionMenu
                            items={[
                              {
                                label: "View Details",
                                icon: Eye,
                                onClick: () => setDetailModal({ title: `Settlement ${st.settlementId}`, data: st }),
                              },
                            ]}
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Transaction History Table */}
          <div className="rounded-2xl border border-[#790d16]/12 bg-white p-4 shadow-sm">
            <h3 className="mb-3 text-sm font-bold text-[#790d16]">
              Razorpay Transaction History ({(razorpay?.payments || []).length})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-xs">
                <thead className="border-b border-[#790d16]/12 text-[11px] uppercase text-[#6b5a54]">
                  <tr>
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 pr-3">Payment ID</th>
                    <th className="py-2 pr-3">Order ID</th>
                    <th className="py-2 pr-3">Gross</th>
                    <th className="py-2 pr-3">Deductions</th>
                    <th className="py-2 pr-3">Net</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3">Recon</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#790d16]/8">
                  {(razorpay?.payments || []).length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-6 text-center text-[#6b5a54]">
                        No Razorpay payments found for this date range.
                      </td>
                    </tr>
                  ) : (
                    razorpay.payments.map((p) => (
                      <tr key={p._id} className="hover:bg-[#fffaf5]">
                        <td className="py-2.5 pr-3">{fmtDate(p.paymentCreatedAt)}</td>
                        <td className="py-2.5 pr-3 font-mono font-semibold">{p.razorpayPaymentId}</td>
                        <td className="py-2.5 pr-3 font-mono text-[#790d16]">{p.rgOrderNumber || p.razorpayOrderId || "—"}</td>
                        <td className="py-2.5 pr-3 font-medium">{inr(p.amountInr)}</td>
                        <td className="py-2.5 pr-3 text-red-700">{inr((p.feeInr || 0) + (p.taxOnFeeInr || 0) + (p.amountRefundedInr || 0))}</td>
                        <td className="py-2.5 pr-3 font-bold text-[#15803d]">{inr(p.netAmountInr)}</td>
                        <td className="py-2.5 pr-3"><Badge value={p.status} /></td>
                        <td className="py-2.5 pr-3"><Badge value={p.reconciliationStatus} /></td>
                        <td className="py-2.5 text-right">
                          <ActionMenu
                            items={[
                              {
                                label: "View Details",
                                icon: Eye,
                                onClick: () => setDetailModal({ title: `Payment ${p.razorpayPaymentId}`, data: p }),
                              },
                            ]}
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- TAB 3: SHADOWFAX FINANCIAL DASHBOARD ---------------- */}
      {!loading && subTab === "shadowfax" && (
        <div className="space-y-5">
          <div className="flex flex-col gap-3 rounded-2xl border border-amber-300 bg-amber-50/90 p-4 text-xs text-amber-900 sm:flex-row sm:items-center sm:justify-between">
            <p className="max-w-3xl leading-relaxed">
              <strong>Honest API Notice:</strong> {shadowfax?.honestNote}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setShowWalletForm(true)}
                className="inline-flex items-center gap-1 rounded-full bg-[#790d16] px-3.5 py-1.5 font-semibold text-white"
              >
                <Plus className="h-3.5 w-3.5" /> Add Entry
              </button>
              <label className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[#15803d] px-3.5 py-1.5 font-semibold text-white">
                <FileSpreadsheet className="h-3.5 w-3.5" /> Import CSV
                <input
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={(e) => {
                    handleCsvUpload(e.target.files?.[0], "/api/finance/shadowfax/import-csv", "Shadowfax Wallet CSV");
                    e.target.value = "";
                  }}
                />
              </label>
              <button
                type="button"
                onClick={() => downloadCsv("/api/finance/shadowfax/export", "rg-shadowfax-wallet.csv")}
                className="inline-flex items-center gap-1 rounded-full border border-[#790d16]/25 bg-white px-3.5 py-1.5 font-semibold text-[#790d16]"
              >
                <Download className="h-3.5 w-3.5" /> Export CSV
              </button>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              label="Total Shipments"
              value={sxM.totalShipments || 0}
              sub={`Booked: ${sxM.bookedShipments || 0} • Failed: ${sxM.failedShipments || 0}`}
              tone="slate"
              icon={Truck}
            />
            <KpiCard
              label="Wallet Recharges"
              value={inr(sxM.totalRechargesInr)}
              sub={`Credits/Refunds: ${inr(sxM.totalCreditsRefundsInr)}`}
              tone="green"
            />
            <KpiCard
              label="Total Deductions"
              value={inr(sxM.totalDeductionsInr)}
              sub={`Ship ${inr(sxM.totalShippingChargesInr)} • GST ${inr(sxM.totalGstInr)} • RTO ${inr(sxM.totalRtoChargesInr)}`}
              tone="red"
            />
            <KpiCard
              label="Wallet Balance (Reported)"
              value={sxM.currentWalletBalanceInr != null ? inr(sxM.currentWalletBalanceInr) : "Upload CSV"}
              sub={`Net Calc: ${inr(sxM.netCalculatedBalanceInr)}`}
              tone="maroon"
            />
          </div>

          {(shadowfax?.dailySeries || []).length > 0 && (
            <div className="rounded-2xl border border-[#790d16]/12 bg-white p-5 shadow-sm">
              <h3 className="mb-3 text-sm font-bold text-[#790d16]">Shadowfax Wallet Activity</h3>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={shadowfax.dailySeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f0e6e1" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(val) => inr(val)} />
                    <Bar dataKey="recharges" fill="#15803d" name="Recharges" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="deductions" fill="#790d16" name="Deductions" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="credits" fill="#d97706" name="Credits" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Wallet Transactions Table */}
          <div className="rounded-2xl border border-[#790d16]/12 bg-white p-4 shadow-sm">
            <h3 className="mb-3 text-sm font-bold text-[#790d16]">
              Shadowfax Wallet Transactions ({(shadowfax?.walletTxns || []).length})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead className="border-b border-[#790d16]/12 text-[11px] uppercase text-[#6b5a54]">
                  <tr>
                    <th className="py-2 pr-3">Date</th>
                    <th className="py-2 pr-3">Txn Ref</th>
                    <th className="py-2 pr-3">Type</th>
                    <th className="py-2 pr-3">Amount</th>
                    <th className="py-2 pr-3">GST</th>
                    <th className="py-2 pr-3">AWB / Order</th>
                    <th className="py-2 pr-3">Source</th>
                    <th className="py-2 pr-3">Recon</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#790d16]/8">
                  {(shadowfax?.walletTxns || []).length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-6 text-center text-[#6b5a54]">
                        No wallet transactions recorded yet. Upload your official Shadowfax CSV statement or add an entry manually.
                      </td>
                    </tr>
                  ) : (
                    shadowfax.walletTxns.map((t) => (
                      <tr key={t._id} className="hover:bg-[#fffaf5]">
                        <td className="py-2.5 pr-3">{fmtDate(t.txnDate)}</td>
                        <td className="py-2.5 pr-3 font-mono font-semibold">{t.txnRef}</td>
                        <td className="py-2.5 pr-3">{t.txnType.replace(/_/g, " ")}</td>
                        <td className={`py-2.5 pr-3 font-bold ${t.direction === "CREDIT" ? "text-[#15803d]" : "text-red-700"}`}>
                          {t.direction === "CREDIT" ? "+" : "−"}
                          {inr(t.amountInr)}
                        </td>
                        <td className="py-2.5 pr-3">{inr(t.gstInr)}</td>
                        <td className="py-2.5 pr-3 font-mono">{t.awbNumber || t.orderNumber || "—"}</td>
                        <td className="py-2.5 pr-3">
                          <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-semibold text-stone-700">
                            {t.source}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3"><Badge value={t.reconciliationStatus} /></td>
                        <td className="py-2.5 text-right">
                          <ActionMenu
                            items={[
                              {
                                label: "View Details",
                                icon: Eye,
                                onClick: () => setDetailModal({ title: `Wallet Txn ${t.txnRef}`, data: t }),
                              },
                            ]}
                          />
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Detail Modal */}
      {detailModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[85vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#790d16]/12 pb-3">
              <h3 className="text-sm font-bold text-[#790d16]">{detailModal.title}</h3>
              <button type="button" onClick={() => setDetailModal(null)} className="rounded-full p-1 hover:bg-stone-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <pre className="mt-3 overflow-x-auto rounded-xl bg-[#fffaf5] p-3 text-[11px] text-[#33221c]">
              {JSON.stringify(detailModal.data, null, 2)}
            </pre>
          </div>
        </div>
      )}

      {/* Manual Shadowfax Wallet Entry Modal */}
      {showWalletForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={handleAddWalletTxn}
            className="w-full max-w-md space-y-3 rounded-2xl bg-white p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#790d16]/12 pb-2">
              <h3 className="text-sm font-bold text-[#790d16]">Record Shadowfax Wallet Transaction</h3>
              <button type="button" onClick={() => setShowWalletForm(false)} className="rounded-full p-1 hover:bg-stone-100">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <input
                placeholder="Txn Ref ID *"
                required
                value={walletForm.txnRef}
                onChange={(e) => setWalletForm({ ...walletForm, txnRef: e.target.value })}
                className="rounded-lg border px-3 py-2"
              />
              <input
                type="date"
                value={walletForm.txnDate}
                onChange={(e) => setWalletForm({ ...walletForm, txnDate: e.target.value })}
                className="rounded-lg border px-3 py-2"
              />
              <select
                value={walletForm.txnType}
                onChange={(e) => setWalletForm({ ...walletForm, txnType: e.target.value })}
                className="rounded-lg border px-3 py-2"
              >
                <option value="RECHARGE">Recharge (Credit)</option>
                <option value="SHIPMENT_CHARGE">Shipment Charge (Debit)</option>
                <option value="GST">GST (Debit)</option>
                <option value="CANCELLATION_CHARGE">Cancellation Charge</option>
                <option value="RTO_CHARGE">RTO Charge</option>
                <option value="REFUND">Refund (Credit)</option>
                <option value="CREDIT">Credit</option>
                <option value="OTHER_DEDUCTION">Other Deduction</option>
              </select>
              <input
                type="number"
                step="0.01"
                required
                placeholder="Amount (₹) *"
                value={walletForm.amountInr}
                onChange={(e) => setWalletForm({ ...walletForm, amountInr: e.target.value })}
                className="rounded-lg border px-3 py-2"
              />
              <input
                type="number"
                step="0.01"
                placeholder="GST (₹)"
                value={walletForm.gstInr}
                onChange={(e) => setWalletForm({ ...walletForm, gstInr: e.target.value })}
                className="rounded-lg border px-3 py-2"
              />
              <input
                type="number"
                step="0.01"
                placeholder="Closing Balance (₹)"
                value={walletForm.closingBalanceInr}
                onChange={(e) => setWalletForm({ ...walletForm, closingBalanceInr: e.target.value })}
                className="rounded-lg border px-3 py-2"
              />
              <input
                placeholder="AWB Number"
                value={walletForm.awbNumber}
                onChange={(e) => setWalletForm({ ...walletForm, awbNumber: e.target.value })}
                className="rounded-lg border px-3 py-2"
              />
              <input
                placeholder="Order #"
                value={walletForm.orderNumber}
                onChange={(e) => setWalletForm({ ...walletForm, orderNumber: e.target.value })}
                className="rounded-lg border px-3 py-2"
              />
            </div>
            <textarea
              rows={2}
              placeholder="Notes / Reference"
              value={walletForm.notes}
              onChange={(e) => setWalletForm({ ...walletForm, notes: e.target.value })}
              className="w-full rounded-lg border px-3 py-2 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowWalletForm(false)}
                className="rounded-full border px-4 py-1.5 text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-full bg-[#790d16] px-4 py-1.5 text-xs font-semibold text-white"
              >
                Save Entry
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default FinancialSettlementDashboard;
