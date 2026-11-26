/* ============================================================================
 * ALEXIOS Mobile — Site tab (real data)
 * ----------------------------------------------------------------------------
 * Add-on layered over the built bundle. No build step, no bundle edits.
 * Requires clockin-gate.js (window.AlexiosMobile) + site.css.
 *
 * The bundle's Site tab is a mock-up (Westfield / Sandra Kim / LAPD). When it
 * mounts, its content block is hidden (display:none — React still owns it, so
 * it is never removed) and a real one is placed right after it.
 *
 * Backend:
 *   GET /mobile/site                    site, client contact, site contacts, post orders
 *   GET /mobile/site/post-orders/:id    one post order's text
 * ========================================================================== */
(function () {
  "use strict";

  var ICON = {
    phone: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/></svg>',
    file: '<svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/></svg>',
    chev: '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>',
    back: '<svg width="10" height="17" viewBox="0 0 10 17" fill="none"><path d="M8.5 15.5L1.5 8.5L8.5 1.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };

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
  function telHref(n) { return n ? "tel:" + n.replace(/[^\d+]/g, "") : null; }
  function shortDate(iso) { return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "2-digit", year: "numeric" }); }

  var SOURCE_LABEL = {
    current_shift: "ON DUTY HERE",
    next_shift: "NEXT SHIFT",
    primary_site: "PRIMARY SITE",
    assignment: "ASSIGNED"
  };

  /* ── Data (one request shared by every mount for a minute) ─────────────── */

  var cache = null;   // { at, promise }

  function loadSite(force) {
    if (!force && cache && Date.now() - cache.at < 60 * 1000) return cache.promise;
    var promise = window.AlexiosMobile.api("/mobile/site");
    cache = { at: Date.now(), promise: promise };
    promise.catch(function () { cache = null; });
    return promise;
  }

  /* ── Rendering ─────────────────────────────────────────────────────────── */

  function section(title, kids) {
    return el("div", { class: "asite-section" }, [el("div", { class: "asite-label", text: title })].concat(kids));
  }

  function contactRow(role, name, phone, kind) {
    return el("div", { class: "asite-contact", "data-kind": kind || "" }, [
      el("div", { class: "asite-contact-main" }, [
        el("div", { class: "asite-role", text: role }),
        el("div", { class: "asite-name", text: name })
      ]),
      phone
        ? el("a", { class: "asite-call", href: telHref(phone), html: ICON.phone + "<span>Call</span>" })
        : el("span", { class: "asite-nophone", text: "No phone" })
    ]);
  }

  function render(box, data) {
    box.textContent = "";
    if (!data.site) {
      box.appendChild(el("div", { class: "asite-empty", text: "You are not assigned to a site yet. Your supervisor can add you to one." }));
      return;
    }
    var s = data.site;

    box.appendChild(el("div", { class: "asite-label", text: "SITE DETAILS" }));
    box.appendChild(el("div", { class: "asite-card" }, [
      el("div", { class: "asite-head" }, [
        el("div", {}, [
          el("div", { class: "asite-title", text: s.name }),
          s.clientName ? el("div", { class: "asite-sub", text: s.clientName }) : null
        ]),
        el("span", { class: "asite-status", "data-s": s.status, text: (s.status || "").toUpperCase() })
      ]),
      s.address ? el("div", { class: "asite-address", text: s.address }) : null,
      data.source ? el("div", { class: "asite-source", text: SOURCE_LABEL[data.source] || "" }) : null,
      data.primaryContact
        ? el("div", { class: "asite-primary" }, [
            el("div", { class: "asite-role", text: "PRIMARY CONTACT" }),
            el("div", { class: "asite-name", text: data.primaryContact.name }),
            data.primaryContact.email ? el("a", { class: "asite-link", href: "mailto:" + data.primaryContact.email, text: data.primaryContact.email }) : null,
            data.primaryContact.phone ? el("a", { class: "asite-link", href: telHref(data.primaryContact.phone), text: data.primaryContact.phone }) : null
          ])
        : null
    ]));

    box.appendChild(section("EMERGENCY CONTACTS", data.contacts.length
      ? data.contacts.map(function (c) { return contactRow(c.role, c.name, c.phone, "emergency"); })
      : [el("div", { class: "asite-none", text: "No site contacts on record." })]));

    box.appendChild(section("POST ORDERS", data.postOrders.length
      ? data.postOrders.map(function (p) {
          return el("button", { class: "asite-doc", type: "button", onclick: function () { openPostOrder(p); } }, [
            el("span", { class: "asite-doc-icon", html: ICON.file }),
            el("span", { class: "asite-doc-main" }, [
              el("span", { class: "asite-doc-title", text: p.title }),
              el("span", { class: "asite-doc-sub", text: "Updated: " + shortDate(p.updatedAt) + (p.version > 1 ? " · v" + p.version : "") })
            ]),
            el("span", { class: "asite-doc-chev", html: ICON.chev })
          ]);
        })
      : [el("div", { class: "asite-none", text: "No post orders published for this site." })]));
  }

  function fill(box, force) {
    box.textContent = "";
    box.appendChild(el("div", { class: "asite-empty", text: "Loading site…" }));
    loadSite(force).then(function (data) { render(box, data); }).catch(function (err) {
      box.textContent = "";
      box.appendChild(el("div", { class: "asite-empty", text: err.message || "Could not load your site." }));
      box.appendChild(el("button", { class: "asite-retry", type: "button", text: "RETRY", onclick: function () { fill(box, true); } }));
    });
  }

  /* ── Post order reader ─────────────────────────────────────────────────── */

  var reader = null;

  function openPostOrder(p) {
    if (!reader) {
      reader = {
        title: el("div", { class: "acg-title" }),
        sub: el("div", { class: "acg-sub" }),
        body: el("div", { class: "acg-body" })
      };
      reader.overlay = el("div", { class: "acg-overlay", "data-open": "false", "data-flow": "site" }, [
        el("div", { class: "acg-head" }, [el("div", { class: "acg-head-row" }, [
          el("button", { class: "acg-back", type: "button", "aria-label": "Back", html: ICON.back, onclick: function () { reader.overlay.dataset.open = "false"; } }),
          el("div", { class: "acg-head-txt" }, [reader.title, reader.sub])
        ])]),
        reader.body
      ]);
      document.body.appendChild(reader.overlay);
    }
    reader.title.textContent = p.title.toUpperCase();
    reader.sub.textContent = "POST ORDER · UPDATED " + shortDate(p.updatedAt).toUpperCase();
    reader.body.textContent = "";
    reader.body.appendChild(el("div", { class: "acg-lead", text: "Loading…" }));
    reader.overlay.dataset.open = "true";
    window.AlexiosMobile.api("/mobile/site/post-orders/" + encodeURIComponent(p.id)).then(function (doc) {
      reader.body.textContent = "";
      reader.body.appendChild(el("div", { class: "asite-doc-body", text: doc.body || "This post order has no text." }));
      if (doc.fileName) reader.body.appendChild(el("div", { class: "acg-lead", text: "Attached file: " + doc.fileName + ". Ask your supervisor for a copy." }));
    }).catch(function (err) {
      reader.body.textContent = "";
      reader.body.appendChild(el("div", { class: "acg-lead", text: err.message }));
    });
  }

  /* ── Mount over the bundle's Site tab ──────────────────────────────────── */

  /** The Site screen's scroll container: it holds the details block and the contacts / post orders block. */
  function bundleScroller() {
    var label = Array.prototype.find.call(document.querySelectorAll("#root div"), function (n) {
      return n.childElementCount === 0 && n.textContent.trim() === "SITE DETAILS" && !n.closest(".asite");
    });
    for (var n = label; n && n.id !== "root"; n = n.parentElement) {
      if ((n.getAttribute("style") || "").indexOf("overflow") > -1) return n;
    }
    return null;
  }

  function mount() {
    if (!signedIn()) return;
    var scroller = bundleScroller();
    if (!scroller || scroller.querySelector(".asite")) return;
    Array.prototype.forEach.call(scroller.children, function (child) {
      child.dataset.asiteHidden = "1";
      child.style.display = "none";
    });
    var box = el("div", { class: "asite" });
    scroller.appendChild(box);
    fill(box, false);
  }

  var queued = false;
  new MutationObserver(function () {
    if (queued) return;
    queued = true;
    requestAnimationFrame(function () { queued = false; mount(); });
  }).observe(document.documentElement, { childList: true, subtree: true });

  window.AlexiosSite = { reload: function () { cache = null; } };
})();
