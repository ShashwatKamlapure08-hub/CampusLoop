// ==========================================================================
// CampusLoop — notifications.js
//
// CONFIRMED CONTRACT (src/routes/notifications.js):
//   GET /api/notifications   (protected)
//     -> 200 [ { notification_id, user_id, message, type, is_read, created_at }, ... ]
//     type values seen elsewhere in the backend: BORROW_REQUEST, REQUEST_STATUS,
//     ITEM_RETURNED (free-text column, not an enum — treat unknown types generically)
//
//   PUT /api/notifications/:notification_id/read   (protected, no body)
//     -> 200 { message }
//     -> 404 { error: "Notification not found" }
// ==========================================================================

let allNotifications = [];

const TYPE_ICON = {
  BORROW_REQUEST: "📦",
  REQUEST_STATUS: "✅",
  ITEM_RETURNED: "↩️",
};

const TYPE_CLASS = {
  BORROW_REQUEST: "",
  REQUEST_STATUS: "type-status",
  ITEM_RETURNED: "type-returned",
};

async function loadNotifications() {
  const loadingEl = document.getElementById("notif-loading");
  const emptyEl = document.getElementById("notif-empty");
  const bannerEl = document.getElementById("notif-banner");

  loadingEl.style.display = "block";
  emptyEl.style.display = "none";
  hideBanner(bannerEl);

  try {
    const notifications = await apiFetch("/notifications");
    allNotifications = Array.isArray(notifications) ? notifications : [];
    renderNotifications();
  } catch (err) {
    showBanner(bannerEl, err.message || "Couldn't load notifications.", "error");
  } finally {
    loadingEl.style.display = "none";
  }
}

function renderNotifications() {
  const listEl = document.getElementById("notif-list");
  const emptyEl = document.getElementById("notif-empty");

  if (allNotifications.length === 0) {
    listEl.innerHTML = "";
    emptyEl.style.display = "block";
    return;
  }
  emptyEl.style.display = "none";

  listEl.innerHTML = allNotifications.map(notificationCardHtml).join("");

  listEl.querySelectorAll("[data-notif-id]").forEach((card) => {
    card.addEventListener("click", () => {
      const id = card.getAttribute("data-notif-id");
      const notif = allNotifications.find((n) => String(n.notification_id) === String(id));
      if (notif && !isRead(notif)) {
        markAsRead(id);
      }
    });
  });
}

function isRead(notif) {
  return Number(notif.is_read) === 1;
}

function notificationCardHtml(notif) {
  const read = isRead(notif);
  const icon = TYPE_ICON[notif.type] || "🔔";
  const iconClass = TYPE_CLASS[notif.type] || "";
  const typeLabel = (notif.type || "UPDATE").replace(/_/g, " ");

  return `
    <div class="notif-card${read ? " is-read" : ""}" data-notif-id="${notif.notification_id}">
      <div class="notif-icon ${iconClass}">${icon}</div>
      <div class="notif-body">
        <div class="notif-message">${escapeHtml(notif.message)}</div>
        <div class="notif-meta">
          <span class="notif-type-badge">${escapeHtml(typeLabel)}</span>
          <span class="notif-date">${formatDate(notif.created_at)}</span>
        </div>
      </div>
      ${read ? "" : '<div class="notif-unread-dot"></div>'}
    </div>
  `;
}

function formatDate(dateStr) {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

async function markAsRead(notificationId) {
  // Optimistic UI update — the read state is low-stakes, no need to block on the request.
  const notif = allNotifications.find((n) => String(n.notification_id) === String(notificationId));
  if (notif) notif.is_read = 1;
  renderNotifications();

  try {
    await apiFetch(`/notifications/${notificationId}/read`, { method: "PUT" });
  } catch (err) {
    // Revert on failure and let the user know.
    if (notif) notif.is_read = 0;
    renderNotifications();
    showBanner(document.getElementById("notif-banner"), err.message || "Couldn't mark as read.", "error");
  }
}

async function markAllAsRead() {
  const unread = allNotifications.filter((n) => !isRead(n));
  if (unread.length === 0) return;

  const btn = document.getElementById("mark-all-read-btn");
  btn.disabled = true;

  // No bulk endpoint exists — mark each unread notification individually.
  const results = await Promise.allSettled(
    unread.map((n) => apiFetch(`/notifications/${n.notification_id}/read`, { method: "PUT" }))
  );

  results.forEach((result, i) => {
    if (result.status === "fulfilled") {
      unread[i].is_read = 1;
    }
  });

  renderNotifications();
  btn.disabled = false;

  const failed = results.filter((r) => r.status === "rejected").length;
  if (failed > 0) {
    showBanner(
      document.getElementById("notif-banner"),
      `Marked ${unread.length - failed} as read; ${failed} failed.`,
      "error"
    );
  }
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str == null ? "" : String(str);
  return div.innerHTML;
}

document.addEventListener("DOMContentLoaded", () => {
  if (!requireAuth()) return;

  loadNotifications();

  document.getElementById("mark-all-read-btn").addEventListener("click", markAllAsRead);
});
