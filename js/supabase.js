(function (global) {
  "use strict";

  // ── Configuration ──────────────────────────────────────
  // Find these values at:
  //   Supabase Dashboard → Settings → API
  //     "Project URL"                       → SUPABASE_URL
  //     "Project API keys" → anon / public  → SUPABASE_ANON_KEY
  //
  // ⚠ NEVER put the service_role or secret key here.
  // ─────────────────────────────────────────────────────────
  const SUPABASE_URL = "https://lhsgoutllrtbpbyevjxw.supabase.co";
  const SUPABASE_ANON_KEY = "sb_publishable_l4MSYzsSXTTsuoDH7TBjbg_GgBJLo4P";

  let client = null;
  if (typeof window !== "undefined" && window.supabase) {
    try {
      client = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    } catch (e) {
      console.warn("Could not initialize Supabase client:", e);
    }
  }

  // ── Auth ───────────────────────────────────────────────

  async function signUp(email, password) {
    if (!client || SUPABASE_ANON_KEY === "YOUR_ANON_KEY_HERE") {
      throw new Error("Please add your Supabase Anon Key in js/supabase.js before signing up.");
    }
    const { data, error } = await client.auth.signUp({ email, password });
    if (error) throw error;
    return data;
  }

  async function signIn(email, password) {
    if (!client || SUPABASE_ANON_KEY === "YOUR_ANON_KEY_HERE") {
      throw new Error("Please add your Supabase Anon Key in js/supabase.js before signing in.");
    }
    const { data, error } = await client.auth.signInWithPassword({
      email,
      password,
    });
    if (error) throw error;
    return data;
  }

  async function signOut() {
    if (!client || SUPABASE_ANON_KEY === "YOUR_ANON_KEY_HERE") return;
    const { error } = await client.auth.signOut();
    if (error) throw error;
  }

  async function getSession() {
    if (!client || SUPABASE_ANON_KEY === "YOUR_ANON_KEY_HERE") return null;
    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    return data.session;
  }

  function onAuthStateChange(callback) {
    if (!client || SUPABASE_ANON_KEY === "YOUR_ANON_KEY_HERE") {
      setTimeout(() => callback("INITIAL_SESSION", null), 0);
      return { data: { subscription: { unsubscribe: () => {} } } };
    }
    return client.auth.onAuthStateChange(callback);
  }

  // ── Mapping helpers (snake_case DB ↔ camelCase JS) ────

  function subToRow(sub) {
    return {
      name: sub.name,
      plan: sub.plan,
      category: sub.category,
      amount: sub.amount,
      currency: sub.currency || "USD",
      cycle: sub.cycle,
      next_date: sub.nextDate,
      status: sub.status,
      payment_id: sub.paymentId || null,
      auto_renew: sub.autoRenew,
      seats_used: sub.seatsUsed || 1,
      seats_total: sub.seatsTotal || 1,
      color: sub.color || "#4f46e5",
      notes: sub.notes || "",
    };
  }

  function rowToSub(row) {
    return {
      id: row.id,
      name: row.name,
      plan: row.plan,
      category: row.category,
      amount: Number(row.amount),
      currency: row.currency || "USD",
      cycle: row.cycle,
      nextDate: row.next_date,
      status: row.status,
      paymentId: row.payment_id || "",
      autoRenew: row.auto_renew,
      seatsUsed: row.seats_used || 1,
      seatsTotal: row.seats_total || 1,
      color: row.color || "#4f46e5",
      notes: row.notes || "",
    };
  }

  function pmToRow(pm) {
    return {
      label: pm.label,
      brand: pm.brand,
      last4: pm.last4,
      expiry: pm.expiry,
    };
  }

  function rowToPm(row) {
    return {
      id: row.id,
      label: row.label,
      brand: row.brand,
      last4: row.last4,
      expiry: row.expiry,
    };
  }

  // ── Helper: current user ID from cached session ────────

  async function getUserId() {
    const { data } = await client.auth.getSession();
    return data.session && data.session.user ? data.session.user.id : null;
  }

  // ── Subscriptions CRUD ─────────────────────────────────

  async function loadSubscriptions() {
    const { data, error } = await client
      .from("subscriptions")
      .select("*")
      .order("created_at", { ascending: false });
    if (error) throw error;
    return (data || []).map(rowToSub);
  }

  async function insertSubscription(sub) {
    var userId = await getUserId();
    var row = subToRow(sub);
    row.user_id = userId;
    var res = await client
      .from("subscriptions")
      .insert(row)
      .select()
      .single();
    if (res.error) throw res.error;
    return rowToSub(res.data);
  }

  async function updateSubscription(id, sub) {
    var row = subToRow(sub);
    row.updated_at = new Date().toISOString();
    var res = await client
      .from("subscriptions")
      .update(row)
      .eq("id", id)
      .select()
      .single();
    if (res.error) throw res.error;
    return rowToSub(res.data);
  }

  async function deleteSubscription(id) {
    var res = await client.from("subscriptions").delete().eq("id", id);
    if (res.error) throw res.error;
  }

  // ── Payment Methods CRUD ───────────────────────────────

  async function loadPaymentMethods() {
    const { data, error } = await client
      .from("payment_methods")
      .select("*")
      .order("created_at", { ascending: true });
    if (error) throw error;
    return (data || []).map(rowToPm);
  }

  async function insertPaymentMethod(pm) {
    var userId = await getUserId();
    var row = pmToRow(pm);
    row.user_id = userId;
    var res = await client
      .from("payment_methods")
      .insert(row)
      .select()
      .single();
    if (res.error) throw res.error;
    return rowToPm(res.data);
  }

  async function deletePaymentMethod(id) {
    var res = await client.from("payment_methods").delete().eq("id", id);
    if (res.error) throw res.error;
  }

  // ── User Settings ──────────────────────────────────────

  async function loadSettings() {
    const { data, error } = await client
      .from("user_settings")
      .select("*")
      .maybeSingle();
    if (error) throw error;
    if (!data) return null;
    return {
      displayCurrency: data.display_currency || "USD",
      theme: data.theme || "light",
      monthlyBudgetTotal: Number(data.monthly_budget_total) || 1500,
      categoryBudgets: data.category_budgets || {},
    };
  }

  async function upsertSettings(settings) {
    var userId = await getUserId();
    var row = {
      user_id: userId,
      display_currency: settings.displayCurrency || "USD",
      theme: settings.theme || "light",
      monthly_budget_total: settings.monthlyBudgetTotal || 1500,
      category_budgets: settings.categoryBudgets || {},
      updated_at: new Date().toISOString(),
    };
    var res = await client
      .from("user_settings")
      .upsert(row, { onConflict: "user_id" });
    if (res.error) throw res.error;
  }

  // ── Bulk operations (reset-to-demo) ────────────────────

  async function deleteAllSubscriptions() {
    var res = await client
      .from("subscriptions")
      .delete()
      .not("id", "is", null);
    if (res.error) throw res.error;
  }

  async function deleteAllPaymentMethods() {
    var res = await client
      .from("payment_methods")
      .delete()
      .not("id", "is", null);
    if (res.error) throw res.error;
  }

  async function insertBulkPaymentMethods(pms) {
    var userId = await getUserId();
    var rows = pms.map(function (pm) {
      var r = pmToRow(pm);
      r.user_id = userId;
      return r;
    });
    var res = await client.from("payment_methods").insert(rows).select();
    if (res.error) throw res.error;
    return (res.data || []).map(rowToPm);
  }

  async function insertBulkSubscriptions(subs) {
    var userId = await getUserId();
    var rows = subs.map(function (sub) {
      var r = subToRow(sub);
      r.user_id = userId;
      return r;
    });
    var res = await client.from("subscriptions").insert(rows).select();
    if (res.error) throw res.error;
    return (res.data || []).map(rowToSub);
  }

  // ── Export ─────────────────────────────────────────────

  global.Cadence = global.Cadence || {};
  global.Cadence.Supabase = {
    signUp: signUp,
    signIn: signIn,
    signOut: signOut,
    getSession: getSession,
    onAuthStateChange: onAuthStateChange,
    loadSubscriptions: loadSubscriptions,
    insertSubscription: insertSubscription,
    updateSubscription: updateSubscription,
    deleteSubscription: deleteSubscription,
    loadPaymentMethods: loadPaymentMethods,
    insertPaymentMethod: insertPaymentMethod,
    deletePaymentMethod: deletePaymentMethod,
    loadSettings: loadSettings,
    upsertSettings: upsertSettings,
    deleteAllSubscriptions: deleteAllSubscriptions,
    deleteAllPaymentMethods: deleteAllPaymentMethods,
    insertBulkPaymentMethods: insertBulkPaymentMethods,
    insertBulkSubscriptions: insertBulkSubscriptions,
  };
})(window);
