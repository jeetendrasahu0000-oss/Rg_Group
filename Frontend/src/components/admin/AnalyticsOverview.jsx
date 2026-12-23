import React from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import {
  ShoppingBag,
  CalendarClock,
  IndianRupee,
  TrendingUp,
  Receipt,
  CheckCircle2,
  Clock,
  XCircle,
  RotateCcw,
  Users,
  Repeat,
  UtensilsCrossed,
  Truck,
  CreditCard,
  PackageCheck,
  Activity,
  Store,
} from "lucide-react";

const STATUS_COLORS = {
  DELIVERED: "#15803d",
  ORDER_PLACED: "#2563eb",
  PAYMENT_CONFIRMED: "#c68b2c",
  ORDER_ACCEPTED: "#0369a1",
  PREPARING_FOOD: "#ea580c",
  FOOD_READY: "#7c3aed",
  ON_THE_WAY: "#1d4ed8",
  CANCELLED: "#b91c1c",
  REJECTED: "#7f1d1d",
};

const formatInr = (n) => `₹${Math.round(Number(n || 0)).toLocaleString("en-IN")}`;
const shortDate = (d) => (d ? String(d).slice(5) : "");

/** Smooth Recharts gradient mini area sparkline inside each KPI card */
const MiniAreaSpark = ({ data = [], color = "#2563eb", id = "sp", prefix = "" }) => {
  const pts = Array.isArray(data)
    ? data.map((d) => (typeof d === "number" ? { date: "", value: d } : d))
    : [];

  if (pts.length === 0) {
    return (
      <div className="flex h-[52px] items-center justify-center rounded-xl border border-dashed border-[#790d16]/12 bg-[#faf7f3] text-[10px] text-[#6b5a54]/70">
        Insufficient historical data
      </div>
    );
  }

  if (pts.length === 1) {
    const only = pts[0];
    return (
      <div className="flex h-[52px] items-center justify-between rounded-xl border border-dashed border-[#790d16]/12 bg-[#faf7f3] px-3 text-[10px] text-[#6b5a54]">
        <span>{shortDate(only.date) || "Latest"}</span>
        <span className="font-bold" style={{ color }}>
          {prefix}
          {only.value} (1 day)
        </span>
      </div>
    );
  }

  const gradId = `re-sp-${id.replace(/[^a-zA-Z0-9]/g, "")}`;

  return (
    <div className="h-[52px] w-full" onClick={(e) => e.stopPropagation()}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={pts} margin={{ top: 4, right: 2, left: 2, bottom: 0 }}>
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="5%" stopColor={color} stopOpacity={0.32} />
              <stop offset="95%" stopColor={color} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <Tooltip
            cursor={{ stroke: color, strokeWidth: 1, strokeDasharray: "3 3" }}
            contentStyle={{
              background: "#241916",
              border: "none",
              borderRadius: "8px",
              padding: "4px 8px",
              fontSize: "10px",
              color: "#fff",
            }}
            itemStyle={{ color: "#f8c28b", padding: 0 }}
            labelFormatter={(label) => shortDate(label)}
            formatter={(val) => [`${prefix}${val}`, "Value"]}
          />
          <Area
            type="monotone"
            dataKey="value"
            stroke={color}
            strokeWidth={2.2}
            fill={`url(#${gradId})`}
            dot={{ r: 2.5, fill: "#fff", stroke: color, strokeWidth: 1.5 }}
            activeDot={{ r: 4.5, fill: color, stroke: "#fff", strokeWidth: 1.5 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};

const AnalyticsOverview = ({ analytics, onNavigateTab, onSelectOutlet }) => {
  if (!analytics) return null;

  const k = analytics.kpis || {};
  const cmp = analytics.comparisons || {};
  const sp = analytics.sparklines || {};
  const ch = analytics.charts || {};
  const pay = ch.paymentAnalytics || {};
  const sfx = ch.shadowfaxAnalytics || {};
  const inv = ch.inventoryAnalytics || {};
  const activity = analytics.recentActivity || [];

  const renderDelta = (pct) => {
    if (pct === null || pct === undefined) {
      return <span className="text-[10px] text-[#6b5a54]/75">Insufficient historical data</span>;
    }
    const pos = pct >= 0;
    return (
      <span className={`text-[10px] font-bold ${pos ? "text-[#15803d]" : "text-red-700"}`}>
        {pos ? "+" : ""}
        {pct}% vs prev
      </span>
    );
  };

  const kpiCards = [
    { label: "Total Orders", val: k.totalOrders || 0, delta: cmp.totalOrdersPct, spark: sp.orders, color: "#2563eb", icon: ShoppingBag, tab: "orders", hint: "All orders in selected range" },
    { label: "Today's Orders", val: k.todayOrders || 0, delta: null, spark: sp.orders, color: "#c68b2c", icon: CalendarClock, tab: "orders", hint: "Orders placed today (IST)" },
    { label: "Gross Order Value", val: formatInr(k.grossOrderValue), delta: cmp.grossOrderValuePct, spark: sp.revenue, prefix: "₹", color: "#790d16", icon: IndianRupee, tab: "billing", hint: "Non-cancelled order value" },
    { label: "Net Business Revenue", val: formatInr(k.netBusinessRevenue), delta: null, spark: sp.revenue, prefix: "₹", color: "#15803d", icon: TrendingUp, tab: "billing", hint: "Gross minus refunds & tax" },
    { label: "Avg Order Value", val: formatInr(k.avgOrderValue), delta: null, spark: sp.avgOrderValue, prefix: "₹", color: "#c68b2c", icon: Receipt, tab: "billing", hint: "Average valid order value" },
    { label: "Completed Orders", val: k.deliveredOrders || 0, delta: cmp.deliveredPct, spark: sp.completed, color: "#15803d", icon: CheckCircle2, tab: "orders", hint: "Successfully delivered" },
    { label: "Pending Orders", val: k.pendingOrders || 0, delta: null, spark: sp.pending, color: "#2563eb", icon: Clock, tab: "orders", hint: "Awaiting confirmation" },
    { label: "Cancelled Orders", val: k.cancelledOrders || 0, delta: cmp.cancelledPct, spark: sp.cancelled, color: "#b91c1c", icon: XCircle, tab: "orders", hint: "Cancelled or rejected" },
    { label: "Refund Amount", val: formatInr(k.refundAmount), delta: null, spark: [], prefix: "₹", color: "#790d16", icon: RotateCcw, tab: "billing", hint: "Issued invoice refunds" },
    { label: "Active Customers", val: k.activeCustomers || 0, delta: cmp.newCustomersPct, spark: sp.activeCustomers, color: "#2563eb", icon: Users, tab: "customers", hint: "Distinct buyers in range" },
    { label: "Repeat Customers", val: k.repeatCustomers || 0, delta: null, spark: [], color: "#790d16", icon: Repeat, tab: "customers", hint: "2+ orders in range" },
    { label: "Total Products", val: k.totalProducts || 0, delta: null, spark: [], color: "#c68b2c", icon: UtensilsCrossed, tab: "menu", hint: "Active menu items" },
  ];

  const trendData = (ch.trend || []).map((t) => ({
    date: t._id,
    revenue: Math.round(Number(t.revenue || 0) * 100) / 100,
    orders: Number(t.orders || 0),
  }));

  const statusData = (ch.statusDistribution || []).map((s) => ({
    name: String(s._id).replace(/_/g, " "),
    rawKey: s._id,
    value: Number(s.count || 0),
    color: STATUS_COLORS[s._id] || "#9ca3af",
  }));
  const totalStatusOrders = statusData.reduce((sum, s) => sum + s.value, 0);

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* 12 Redesigned KPI Cards with Smooth Recharts Area Sparklines */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {kpiCards.map((c) => {
          const Icon = c.icon;
          return (
            <button
              key={c.label}
              type="button"
              onClick={() => onNavigateTab?.(c.tab)}
              title={c.hint}
              className="group min-w-0 rounded-2xl border border-[#790d16]/10 bg-white p-4 text-left shadow-[0_4px_16px_rgba(51,34,28,0.04)] transition hover:-translate-y-0.5 hover:border-[#790d16]/30 hover:shadow-md"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-[11px] font-semibold text-[#6b5a54]">{c.label}</p>
                  <p className="mt-1 truncate text-2xl font-bold text-[#241916]">{c.val}</p>
                </div>
                <span
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                  style={{ backgroundColor: `${c.color}14`, color: c.color }}
                >
                  <Icon className="h-4 w-4" />
                </span>
              </div>

              <div className="mt-2.5">
                <MiniAreaSpark data={c.spark} color={c.color} id={c.label} prefix={c.prefix || ""} />
              </div>

              <div className="mt-2 flex items-center justify-between gap-2 border-t border-[#790d16]/6 pt-2">
                {renderDelta(c.delta)}
                <span className="truncate text-[9.5px] text-[#6b5a54]/80">{c.hint}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Large Interactive Revenue Area Chart + Order Status Donut Chart */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-3xl border border-[#790d16]/10 bg-white p-4 shadow-xs sm:p-5 lg:col-span-2">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#790d16] sm:text-base">Revenue Trend (Interactive)</h2>
              <p className="text-[11px] text-[#6b5a54]">Smooth daily revenue area chart — Asia/Kolkata</p>
            </div>
            <span className="rounded-full bg-[#fff4ee] px-3 py-1 text-[10.5px] font-bold text-[#790d16]">
              Gross: {formatInr(k.grossOrderValue)}
            </span>
          </div>

          {trendData.length === 0 ? (
            <div className="flex h-60 items-center justify-center rounded-2xl border border-dashed border-[#790d16]/15 text-xs text-[#6b5a54]">
              No revenue data available in the selected date range.
            </div>
          ) : (
            <div className="h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendData} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
                  <defs>
                    <linearGradient id="revGradMain" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#790d16" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#790d16" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#efe3dc" vertical={false} />
                  <XAxis dataKey="date" tickFormatter={shortDate} tick={{ fontSize: 10, fill: "#6b5a54" }} axisLine={false} tickLine={false} />
                  <YAxis tickFormatter={(v) => `₹${v}`} tick={{ fontSize: 10, fill: "#6b5a54" }} axisLine={false} tickLine={false} width={48} />
                  <Tooltip
                    cursor={{ stroke: "#790d16", strokeWidth: 1, strokeDasharray: "4 4" }}
                    contentStyle={{
                      background: "#fffdf9",
                      border: "1px solid #e6d5c8",
                      borderRadius: "12px",
                      fontSize: "12px",
                      boxShadow: "0 8px 24px rgba(36,25,22,0.12)",
                    }}
                    formatter={(val, name) => [name === "revenue" ? `₹${val}` : val, name === "revenue" ? "Revenue" : "Orders"]}
                  />
                  <Area
                    type="monotone"
                    dataKey="revenue"
                    stroke="#790d16"
                    strokeWidth={2.5}
                    fill="url(#revGradMain)"
                    dot={{ r: 3.5, fill: "#fff", stroke: "#790d16", strokeWidth: 2 }}
                    activeDot={{ r: 6, fill: "#c68b2c", stroke: "#fff", strokeWidth: 2 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-3xl border border-[#790d16]/10 bg-white p-4 shadow-xs sm:p-5">
          <h2 className="text-sm font-bold text-[#790d16] sm:text-base">Order Status Distribution</h2>
          <p className="mb-2 text-[11px] text-[#6b5a54]">Real MongoDB order counts</p>
          {totalStatusOrders === 0 ? (
            <div className="flex h-52 items-center justify-center rounded-2xl border border-dashed border-[#790d16]/15 text-xs text-[#6b5a54]">
              No orders in selected range.
            </div>
          ) : (
            <div className="space-y-2">
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={statusData} dataKey="value" nameKey="name" innerRadius={44} outerRadius={68} paddingAngle={3}>
                      {statusData.map((entry) => (
                        <Cell key={entry.rawKey} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        background: "#241916",
                        border: "none",
                        borderRadius: "8px",
                        fontSize: "11px",
                        color: "#fff",
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-1 text-xs">
                {statusData.map((s) => (
                  <div key={s.rawKey} className="flex items-center justify-between gap-2">
                    <span className="inline-flex min-w-0 items-center gap-1.5">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: s.color }} />
                      <span className="truncate text-[#33221c]">{s.name}</span>
                    </span>
                    <span className="shrink-0 font-bold text-[#790d16]">
                      {s.value} ({Math.round((s.value / totalStatusOrders) * 100)}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Order Volume Trend + 5-Outlet Performance Bar Chart */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-3xl border border-[#790d16]/10 bg-white p-4 shadow-xs sm:p-5">
          <h2 className="mb-1 text-sm font-bold text-[#790d16] sm:text-base">Order Volume Trend</h2>
          <p className="mb-3 text-[11px] text-[#6b5a54]">Orders placed per day (IST)</p>
          {trendData.length === 0 ? (
            <div className="flex h-52 items-center justify-center rounded-2xl border border-dashed border-[#790d16]/15 text-xs text-[#6b5a54]">
              No orders in selected range.
            </div>
          ) : (
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendData} margin={{ top: 8, right: 12, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="ordGradBlue" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2563eb" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#2563eb" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#efe3dc" vertical={false} />
                  <XAxis dataKey="date" tickFormatter={shortDate} tick={{ fontSize: 10, fill: "#6b5a54" }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10, fill: "#6b5a54" }} axisLine={false} tickLine={false} />
                  <Tooltip
                    cursor={{ stroke: "#2563eb", strokeWidth: 1, strokeDasharray: "4 4" }}
                    contentStyle={{ background: "#fffdf9", border: "1px solid #e6d5c8", borderRadius: "10px", fontSize: "12px" }}
                  />
                  <Area
                    type="monotone"
                    dataKey="orders"
                    stroke="#2563eb"
                    strokeWidth={2.3}
                    fill="url(#ordGradBlue)"
                    dot={{ r: 3.5, fill: "#fff", stroke: "#2563eb", strokeWidth: 2 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        <div className="rounded-3xl border border-[#790d16]/10 bg-white p-4 shadow-xs sm:p-5">
          <h2 className="mb-1 flex items-center gap-1.5 text-sm font-bold text-[#790d16] sm:text-base">
            <Store className="h-4 w-4" /> Five Outlet Revenue Comparison
          </h2>
          <p className="mb-3 text-[11px] text-[#6b5a54]">Actual outlet revenue in selected range</p>
          <div className="h-52 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ch.outletComparison || []} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#efe3dc" vertical={false} />
                <XAxis dataKey="code" tick={{ fontSize: 10, fill: "#6b5a54" }} axisLine={false} tickLine={false} />
                <YAxis tickFormatter={(v) => `₹${v}`} tick={{ fontSize: 10, fill: "#6b5a54" }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ background: "#fffdf9", border: "1px solid #e6d5c8", borderRadius: "10px", fontSize: "12px" }}
                  formatter={(val) => [`₹${val}`, "Revenue"]}
                />
                <Bar dataKey="revenue" fill="#15803d" radius={[8, 8, 0, 0]} maxBarSize={44} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Clickable Five Outlet Cards */}
      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
        {(ch.outletComparison || []).map((o) => (
          <button
            key={o.outletId}
            type="button"
            onClick={() => onSelectOutlet?.(o.outletId)}
            className="min-w-0 rounded-2xl border border-[#790d16]/12 bg-white p-3.5 text-left transition hover:border-[#790d16]/40 hover:bg-[#fff6f1]"
          >
            <div className="flex items-center justify-between gap-1">
              <span className="truncate text-xs font-bold text-[#790d16]">{o.code}</span>
              <span className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold ${o.isOpen ? "bg-[#15803d]/12 text-[#15803d]" : "bg-red-100 text-red-700"}`}>
                {o.isOpen ? "Open" : "Closed"}
              </span>
            </div>
            <p className="truncate text-[11px] font-medium text-[#241916]">{o.area}</p>
            <p className="mt-1.5 text-sm font-bold text-[#790d16]">{formatInr(o.revenue)}</p>
            <p className="text-[10px] text-[#6b5a54]">
              {o.orders} orders • AOV {formatInr(o.avgOrderValue)}
            </p>
          </button>
        ))}
      </div>

      {/* Top Products + Payment / Shadowfax / Inventory + Live Activity Feed */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-3xl border border-[#790d16]/10 bg-white p-4 shadow-xs sm:p-5">
          <h2 className="mb-3 text-sm font-bold text-[#790d16] sm:text-base">Top-Selling Products</h2>
          {(ch.topProducts || []).length === 0 ? (
            <p className="text-xs text-[#6b5a54]">No product sales in selected range.</p>
          ) : (
            <div className="space-y-2.5">
              {ch.topProducts.map((p) => {
                const maxP = Math.max(...ch.topProducts.map((x) => x.revenue || 0), 1);
                return (
                  <div key={p._id} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-medium text-[#241916]">{p._id}</span>
                      <span className="shrink-0 font-bold text-[#790d16]">
                        {formatInr(p.revenue)} ({p.qtySold})
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#fff1e9]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#790d16] to-[#c68b2c]"
                        style={{ width: `${Math.max(4, Math.round(((p.revenue || 0) / maxP) * 100))}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2.5">
            <div className="rounded-2xl border border-[#790d16]/10 bg-white p-3.5 text-xs">
              <p className="flex items-center gap-1 font-bold text-[#790d16]"><CreditCard className="h-3.5 w-3.5" /> Payments</p>
              <p className="mt-1.5 text-[11px] text-[#6b5a54]">Online: <strong>{pay.razorpay || 0}</strong></p>
              <p className="text-[11px] text-[#6b5a54]">COD: <strong>{pay.cod || 0}</strong></p>
              <p className="text-[11px] text-[#15803d]">Paid: <strong>{pay.paid || 0}</strong></p>
            </div>
            <div className="rounded-2xl border border-[#790d16]/10 bg-white p-3.5 text-xs">
              <p className="flex items-center gap-1 font-bold text-[#790d16]"><Truck className="h-3.5 w-3.5" /> Shadowfax</p>
              <p className="mt-1.5 text-[11px] text-[#6b5a54]">Total: <strong>{sfx.total || 0}</strong></p>
              <p className="text-[11px] text-[#15803d]">Booked: <strong>{sfx.booked || 0}</strong></p>
              <p className="text-[11px] text-red-700">Failed: <strong>{sfx.failed || 0}</strong></p>
            </div>
            <div className="rounded-2xl border border-[#790d16]/10 bg-white p-3.5 text-xs">
              <p className="flex items-center gap-1 font-bold text-[#790d16]"><PackageCheck className="h-3.5 w-3.5" /> Inventory</p>
              <p className="mt-1.5 text-[11px] text-[#6b5a54]">Active: <strong>{inv.totalActiveProducts || 0}</strong></p>
              <p className="text-[11px] text-amber-700">Low: <strong>{inv.lowStockCount || 0}</strong></p>
              <p className="text-[11px] text-red-700">Out: <strong>{inv.outOfStockCount || 0}</strong></p>
            </div>
          </div>

          <div className="rounded-3xl border border-[#790d16]/10 bg-white p-4 shadow-xs">
            <h2 className="mb-2.5 flex items-center gap-1.5 text-sm font-bold text-[#790d16]">
              <Activity className="h-4 w-4" /> Live Activity Feed
            </h2>
            {activity.length === 0 ? (
              <p className="text-xs text-[#6b5a54]">No recent activity recorded.</p>
            ) : (
              <div className="max-h-52 space-y-2 overflow-y-auto pr-1">
                {activity.map((ev) => (
                  <div key={ev.id} className="flex items-start justify-between gap-2 border-b border-[#790d16]/8 pb-2 last:border-b-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#241916]">{ev.title}</p>
                      <p className="truncate text-[10px] text-[#6b5a54]">{ev.subtitle}</p>
                    </div>
                    <span className="shrink-0 text-[9.5px] text-[#6b5a54]">
                      {new Date(ev.timestamp).toLocaleString("en-IN", {
                        timeZone: "Asia/Kolkata",
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default AnalyticsOverview;
