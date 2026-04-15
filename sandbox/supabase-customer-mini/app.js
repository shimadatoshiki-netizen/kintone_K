// 1) ここに自分の Supabase 情報を入れます
const SUPABASE_URL = "YOUR_SUPABASE_URL";
const SUPABASE_ANON_KEY = "YOUR_SUPABASE_ANON_KEY";

// 2) Supabase クライアントを作成します
const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// 3) 使う HTML 要素を先に取得しておきます
const customerForm = document.getElementById("customerForm");
const customerList = document.getElementById("customerList");
const message = document.getElementById("message");

// 4) ページを開いたら最初に一覧を読み込みます
loadCustomers();

// フォーム送信時の処理
customerForm.addEventListener("submit", async (event) => {
  event.preventDefault(); // ページ再読み込みを止める

  // 入力値を取得
  const name = document.getElementById("name").value.trim();
  const status = document.getElementById("status").value;
  const memo = document.getElementById("memo").value.trim();

  if (!name) {
    showMessage("顧客名は必須です。");
    return;
  }

  // customers テーブルへ 1 件追加
  const { error } = await supabaseClient.from("customers").insert([
    {
      name: name,
      status: status,
      memo: memo || null,
    },
  ]);

  if (error) {
    showMessage("追加に失敗: " + error.message);
    return;
  }

  showMessage("追加しました。");
  customerForm.reset();
  document.getElementById("status").value = "new";

  // 追加後に一覧を再読込して画面を更新
  await loadCustomers();
});

// customers を読み込んで表示する
async function loadCustomers() {
  const { data, error } = await supabaseClient
    .from("customers")
    .select("id, name, status, memo, created_at")
    .order("id", { ascending: true });

  if (error) {
    showMessage("一覧取得に失敗: " + error.message);
    return;
  }

  renderCustomers(data || []);
}

// 配列のデータをテーブルに描画する
function renderCustomers(customers) {
  customerList.innerHTML = "";

  if (customers.length === 0) {
    customerList.innerHTML = '<tr><td colspan="6">データがありません。</td></tr>';
    return;
  }

  customers.forEach((customer) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${customer.id}</td>
      <td>${escapeHtml(customer.name)}</td>
      <td>${escapeHtml(customer.status)}</td>
      <td>${escapeHtml(customer.memo ?? "")}</td>
      <td>${formatDate(customer.created_at)}</td>
      <td>
        <button type="button" class="danger" data-id="${customer.id}">削除</button>
      </td>
    `;
    customerList.appendChild(tr);
  });

  // 削除ボタンにクリックイベントを付与
  const deleteButtons = document.querySelectorAll(".danger");
  deleteButtons.forEach((button) => {
    button.addEventListener("click", async () => {
      const id = Number(button.dataset.id);
      await deleteCustomer(id);
    });
  });
}

// 1件削除する
async function deleteCustomer(id) {
  if (!Number.isInteger(id)) {
    showMessage("削除対象の ID が不正です。");
    return;
  }

  if (!window.confirm("この顧客を削除しますか？")) {
    return;
  }

  const { error } = await supabaseClient.from("customers").delete().eq("id", id);
  if (error) {
    showMessage("削除に失敗: " + error.message);
    return;
  }

  showMessage("削除しました。");
  await loadCustomers();
}

function showMessage(text) {
  message.textContent = text;
}

function formatDate(isoString) {
  if (!isoString) return "";
  return new Date(isoString).toLocaleString("ja-JP");
}

// ユーザー入力をそのまま HTML に入れないための最小エスケープ
function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
