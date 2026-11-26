/* ============================================================================
 * ALEXIOS Mobile — Forgot Password, Help Center, Report App Issue
 * ----------------------------------------------------------------------------
 * Add-on layered over the built bundle. No build step, no bundle edits.
 * Reuses the scanner sheet styles (patrol.css) plus support.css.
 *
 * The bundle draws these as mock-ups whose buttons do nothing. Clicks are
 * caught in the capture phase, before React, and handled here:
 *
 *   Login "Forgot Password?"            → POST /auth/forgot-password { email }
 *   Settings → Help Center
 *     · Open Knowledge Base             → the Home "Knowledge Center" screen (knowledge.js)
 *     · Contact Supervisor              → GET /mobile/help (call / email sheet)
 *   Settings → Report App Issue
 *     · Submit Report                   → POST /mobile/issues (raises a Help Desk ticket)
 *     · my earlier reports              → GET /mobile/issues
 * ========================================================================== */
(function () {
  "use strict";

  var API_BASE = "/api/v1";   // same origin; dev-server.mjs proxies /api
  var APP_VERSION = "guard-web";

  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === "class") n.className = attrs[k];
        else if (k === "html") n.innerHTML = attrs[k];
        else if (k === "text") n.textContent = attrs[k];
        else if (k.slice(0, 2) === "on") n.addEventListener(k.slice(2), attrs[k]);
        else if (attrs[k] != null && attrs[k] !== false) n.setAttribute(k, attrs[k]);
      });
    }
    (kids || []).forEach(function (c) { if (c) n.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return n;
  }

  function signedIn() { return window.AlexiosMobile && window.AlexiosAuth && window.AlexiosAuth.token(); }
  function telHref(n) { return "tel:" + String(n).replace(/[^\d+]/g, ""); }

  /** The bundle button (or text) whose label is exactly `label`, starting from a click target. */
  function hit(node, label, tags) {
    for (var n = node, depth = 0; n && n !== document.body && depth < 5; n = n.parentElement, depth++) {
      if ((!tags || tags.indexOf(n.tagName) !== -1) && n.textContent.trim() === label) return n;
    }
    return null;
  }

  /* ── Bottom sheet (shared) ─────────────────────────────────────────────── */

  var sheet = null;

  function openSheet(title, sub) {
    if (!sheet) {
      sheet = el("div", { class: "apt-sheet", "data-open": "false", "data-flow": "support", onclick: function (e) { if (e.target === sheet) closeSheet(); } });
      document.body.appendChild(sheet);
    }
    var card = el("div", { class: "apt-sheet-card" }, [
      el("div", { class: "apt-sheet-title", text: title }),
      sub ? el("div", { class: "apt-sheet-sub", text: sub }) : null
    ]);
    sheet.textContent = "";
    sheet.appendChild(card);
    sheet.dataset.open = "true";
    return card;
  }

  function closeSheet() { if (sheet) sheet.dataset.open = "false"; }

  function note(text, kind) { return el("div", { class: "asup-note", "data-kind": kind || "", text: text }); }

  /* ── Forgot password (login screen, not signed in) ─────────────────────── */

  function openForgot() {
    var typed = document.querySelector("input[placeholder='Officer ID']");
    var card = openSheet("Reset your password", "Enter your work email. We'll send you a link to choose a new password.");
    var input = el("input", { class: "apt-input", type: "email", placeholder: "Work email", autocomplete: "email", spellcheck: "false" });
    if (typed && typed.value.indexOf("@") !== -1) input.value = typed.value.trim();
    var status = el("div");
    var send = el("button", { class: "acg-next", type: "button", text: "Send reset link" });

    function submit() {
      var email = input.value.trim();
      status.textContent = "";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { status.appendChild(note("Enter a valid work email.", "error")); return; }
      send.disabled = true;
      send.textContent = "Sending…";
      fetch(API_BASE + "/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Client": "mobile" },
        body: JSON.stringify({ email: email })
      }).then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (json) {
          var message = json.message || (json.data && json.data.message);
          if (!res.ok) throw new Error(message || "Could not send the link (" + res.status + ")");
          return message;
        });
      }, function () { throw new Error("No connection to the server. Try again."); }).then(function (message) {
        status.appendChild(note((message || "A password reset link has been sent to your email.") + " The link expires in 30 minutes.", "ok"));
        send.textContent = "Sent";
      }).catch(function (err) {
        status.appendChild(note(err.message, "error"));
        send.disabled = false;
        send.textContent = "Send reset link";
      });
    }

    send.addEventListener("click", submit);
    input.addEventListener("keydown", function (e) { if (e.key === "Enter") submit(); });
    card.appendChild(input);
    card.appendChild(status);
    card.appendChild(el("div", { class: "apt-row-btns" }, [el("button", { class: "apt-secondary", type: "button", text: "Cancel", onclick: closeSheet }), send]));
    setTimeout(function () { input.focus(); }, 50);
  }

  /* ── Help Center ───────────────────────────────────────────────────────── */

  function openContacts() {
    var card = openSheet("Contact Supervisor", "Loading…");
    window.AlexiosMobile.api("/mobile/help").then(function (help) {
      card.querySelector(".apt-sheet-sub").textContent = help.site ? "Supervisors for " + help.site.name : "Your supervisors";
      if (!help.contacts.length) card.appendChild(note("No supervisor is on record for you yet. Ask your site manager to add one."));
      help.contacts.forEach(function (c) {
        card.appendChild(el("div", { class: "asup-contact" }, [
          el("div", { class: "asup-contact-main" }, [
            el("div", { class: "asup-role", text: c.role }),
            el("div", { class: "asup-name", text: c.name })
          ]),
          el("div", { class: "asup-actions" }, [
            c.phone ? el("a", { class: "asup-btn", href: telHref(c.phone), text: "Call" }) : null,
            c.email ? el("a", { class: "asup-btn", href: "mailto:" + c.email, text: "Email" }) : null,
            !c.phone && !c.email ? el("span", { class: "asup-none", text: "No phone or email" }) : null
          ])
        ]));
      });
      card.appendChild(el("button", { class: "apt-secondary", type: "button", text: "Close", onclick: closeSheet }));
    }).catch(function (err) {
      card.querySelector(".apt-sheet-sub").textContent = "";
      card.appendChild(note(err.message, "error"));
      card.appendChild(el("button", { class: "apt-secondary", type: "button", text: "Close", onclick: closeSheet }));
    });
  }

  /** Leaves Settings and opens the Home "Knowledge Center" tile, which knowledge.js fills with real documents. */
  function openKnowledgeBase(fromNode) {
    var panel = fromNode.closest("div[style*='z-index: 300']");
    var back = panel && panel.querySelector("button");
    if (back) back.click();
    setTimeout(function () {
      var home = Array.prototype.find.call(document.querySelectorAll("#root *"), function (n) {
        return n.childElementCount <= 2 && n.textContent.trim() === "Home";
      });
      if (home) home.click();
      setTimeout(function () {
        var label = Array.prototype.find.call(document.querySelectorAll("#root div"), function (n) {
          return n.childElementCount === 0 && n.textContent.trim() === "Knowledge Center";
        });
        var tile = label && (label.closest("button") || label.parentElement);
        if (tile) tile.click();
      }, 250);
    }, 150);
  }

  /* ── Report App Issue ──────────────────────────────────────────────────── */

  function deviceInfo() {
    return {
      appVersion: APP_VERSION,
      platform: (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || "",
      userAgent: navigator.userAgent.slice(0, 500),
      screen: window.screen ? window.screen.width + "x" + window.screen.height : "",
      language: navigator.language || ""
    };
  }

  /** Status line + "My reports" list, placed after the bundle's Submit button. */
  function reportBox(button) {
    var parent = button.parentElement;
    var box = parent.querySelector(".asup-report");
    if (!box) {
      box = el("div", { class: "asup-report" }, [el("div", { class: "asup-status" }), el("div", { class: "asup-mine" })]);
      parent.insertBefore(box, button.nextSibling);
    }
    return { status: box.querySelector(".asup-status"), mine: box.querySelector(".asup-mine") };
  }

  function shortDate(iso) {
    return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  }

  function loadMine(target) {
    window.AlexiosMobile.api("/mobile/issues").then(function (issues) {
      target.textContent = "";
      if (!issues.length) return;
      target.appendChild(el("div", { class: "asup-mine-label", text: "MY REPORTS" }));
      issues.slice(0, 10).forEach(function (i) {
        target.appendChild(el("div", { class: "asup-issue" }, [
          el("div", { class: "asup-issue-main" }, [
            el("div", { class: "asup-issue-title", text: i.title }),
            el("div", { class: "asup-issue-sub", text: i.id + " · " + shortDate(i.createdAt) + (i.resolutionNotes ? " · " + i.resolutionNotes : "") })
          ]),
          el("span", { class: "asup-issue-status", "data-s": i.status, text: i.statusLabel })
        ]));
      });
    }).catch(function () { /* the list is a nicety; the form still works */ });
  }

  var submitting = false;

  function submitReport(button) {
    if (submitting) return;
    var scope = button.parentElement;
    var titleInput = scope.querySelector("input[placeholder='Issue Title']");
    var stepsInput = scope.querySelector("textarea");
    var ui = reportBox(button);
    ui.status.textContent = "";
    var title = titleInput ? titleInput.value.trim() : "";
    if (!title) { ui.status.appendChild(note("Add a title for the issue.", "error")); if (titleInput) titleInput.focus(); return; }

    submitting = true;
    button.style.opacity = "0.6";
    window.AlexiosMobile.api("/mobile/issues", {
      title: title,
      description: stepsInput ? stepsInput.value.trim() : "",
      device: deviceInfo()
    }).then(function (issue) {
      ui.status.appendChild(note("Thanks. Ticket " + issue.id + " was raised and your admin team will follow up.", "ok"));
      if (titleInput) titleInput.value = "";
      if (stepsInput) stepsInput.value = "";
      loadMine(ui.mine);
    }).catch(function (err) {
      ui.status.appendChild(note(err.message, "error"));
    }).then(function () {
      submitting = false;
      button.style.opacity = "";
    });
  }

  /* When the Report Issue panel appears, show the guard's earlier reports under the form. */
  var queued = false;
  new MutationObserver(function () {
    if (queued || !signedIn()) return;
    queued = true;
    requestAnimationFrame(function () {
      queued = false;
      var input = document.querySelector("input[placeholder='Issue Title']");
      if (!input || input.dataset.asupSeen) return;
      input.dataset.asupSeen = "1";
      var button = Array.prototype.find.call(input.parentElement.parentElement.querySelectorAll("button, div"), function (n) {
        return n.textContent.trim() === "Submit Report" && n.childElementCount <= 1;
      });
      if (button) loadMine(reportBox(button).mine);
    });
  }).observe(document.documentElement, { childList: true, subtree: true });

  /* ── Click routing ─────────────────────────────────────────────────────── */

  document.addEventListener("click", function (e) {
    if (sheet && sheet.contains(e.target)) return;
    var target;
    if ((target = hit(e.target, "Forgot Password?"))) {
      e.preventDefault(); e.stopImmediatePropagation();
      openForgot();
      return;
    }
    if (!signedIn()) return;
    if ((target = hit(e.target, "Submit Report", ["BUTTON", "DIV"]))) {
      e.preventDefault(); e.stopImmediatePropagation();
      submitReport(target);
    } else if ((target = hit(e.target, "Contact Supervisor", ["BUTTON", "DIV"]))) {
      e.preventDefault(); e.stopImmediatePropagation();
      openContacts();
    } else if ((target = hit(e.target, "Open Knowledge Base", ["BUTTON", "DIV"]))) {
      e.preventDefault(); e.stopImmediatePropagation();
      openKnowledgeBase(target);
    }
  }, true);

  window.AlexiosSupport = { openForgot: openForgot, openContacts: openContacts };
})();
