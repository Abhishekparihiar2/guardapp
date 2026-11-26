/* ============================================================================
 * ALEXIOS Mobile — Home cards with real data
 * ----------------------------------------------------------------------------
 * Add-on layered over the built bundle. No build step, no bundle edits.
 * Requires clockin-gate.js (window.AlexiosMobile).
 *
 * The bundle hard-codes the shift card (09:00 AM – 06:00 PM) and the Scheduled
 * Tour card (Tower B, 0 of 12, Main Entrance Gate). This swaps that copy for
 * the guard's real shift and tour. Only text nodes' values change — React keeps
 * every node it owns — and a MutationObserver re-applies after each re-render.
 *
 * Backend:
 *   GET /mobile/duty          state + shift (clocked in) or nextShift (off duty)
 *   GET /mobile/tours         tours on my shifts
 *   GET /mobile/tours/:id     the featured tour's next checkpoint
 * ========================================================================== */
(function () {
  "use strict";

  var TIME_RANGE = /^\d{2}:\d{2} [AP]M – \d{2}:\d{2} [AP]M$/;
  var MARK = "data-ahl";

  function signedIn() { return window.AlexiosMobile && window.AlexiosAuth && window.AlexiosAuth.token(); }

  function isoDay(d) {
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  /** Wall-clock "YYYY-MM-DDTHH:mm" → "09:00 AM". */
  function clock(wall) {
    var h = +wall.slice(11, 13), m = wall.slice(14, 16);
    return String(h % 12 || 12).padStart(2, "0") + ":" + m + " " + (h < 12 ? "AM" : "PM");
  }

  /** "09:00 AM – 06:00 PM", prefixed with the day when it is not today. */
  function range(win) {
    var text = clock(win.start) + " – " + clock(win.end);
    var day = win.start.slice(0, 10);
    if (day === isoDay(new Date())) return text;
    var p = day.split("-");
    return new Date(+p[0], p[1] - 1, +p[2]).toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }) + " · " + text;
  }

  /* ── Data ──────────────────────────────────────────────────────────────── */

  var view = null;          // { shiftLabel, shiftTime, tourShift, tourName, tourSite, scanned, total, cpLabel, cpName }
  var loadedAt = 0;
  var loading = false;

  function featuredTour(tours) {
    return tours.find(function (t) { return t.isCurrentShift && t.state !== "completed"; }) ||
      tours.find(function (t) { return t.state !== "completed"; }) ||
      tours[0] || null;
  }

  function refresh(force) {
    if (!signedIn() || loading || (!force && Date.now() - loadedAt < 30 * 1000)) return;
    loading = true;
    var api = window.AlexiosMobile.api;
    Promise.all([api("/mobile/duty"), api("/mobile/tours")]).then(function (r) {
      var duty = r[0], tour = featuredTour(r[1] || []);
      return (tour ? api("/mobile/tours/" + encodeURIComponent(tour.id)).catch(function () { return null; }) : Promise.resolve(null))
        .then(function (detail) { return { duty: duty, tour: tour, detail: detail }; });
    }).then(function (d) {
      var shift = d.duty.shift || d.duty.nextShift;
      var t = d.tour, next = d.detail && d.detail.next;
      view = {
        shiftLabel: shift ? null : "No shift scheduled",
        shiftTime: shift ? range(shift) : "Check your schedule",
        tourShift: t ? "SHIFT " + range(t.window) : shift ? "SHIFT " + range(shift) : "NO SHIFT",
        tourName: t ? t.name : "No tour scheduled",
        tourSite: t ? "(" + t.site.name + ")" : "",
        scanned: t ? String(t.progress.scanned) : "0",
        total: "of " + (t ? t.progress.total : 0),
        cpLabel: t && t.progress.scanned > 0 ? "NEXT CHECKPOINT" : "FIRST CHECKPOINT",
        cpName: !t ? "—" : t.state === "completed" ? "All checkpoints scanned" : next ? next.name : "—"
      };
      loadedAt = Date.now();
      paint();
    }).catch(function () { /* keep whatever is on screen; try again on the next home render */ }).then(function () {
      loading = false;
    });
  }

  /* ── Painting ──────────────────────────────────────────────────────────── */

  function leaves() {
    return Array.prototype.filter.call(document.querySelectorAll("#root span, #root div"), function (n) {
      return n.childElementCount === 0 && n.firstChild && n.firstChild.nodeType === 3;
    });
  }

  /** Tags the bundle's mock-up copy once, so later passes find it after the text has changed. */
  function tag() {
    leaves().forEach(function (n) {
      if (n.hasAttribute(MARK)) return;
      var text = n.textContent.trim();
      if (text === "Start your shift") n.setAttribute(MARK, "shiftLabel");
      else if (TIME_RANGE.test(text)) n.setAttribute(MARK, "shiftTime");
      else if (/^SHIFT \d{2}:\d{2} [AP]M – /.test(text)) n.setAttribute(MARK, "tourShift");
      else if (text === "of 12") {
        n.setAttribute(MARK, "total");
        if (n.previousElementSibling) n.previousElementSibling.setAttribute(MARK, "scanned");
      } else if (text === "FIRST CHECKPOINT") n.setAttribute(MARK, "cpLabel");
      else if (text === "Main Entrance Gate") n.setAttribute(MARK, "cpName");
    });
    // "Tower B<br>(Floor 4-22)" is one element with two text nodes.
    Array.prototype.forEach.call(document.querySelectorAll("#root div:not([" + MARK + "])"), function (n) {
      var first = n.firstChild;
      if (first && first.nodeType === 3 && first.nodeValue.trim() === "Tower B" && n.querySelector("br")) n.setAttribute(MARK, "tourName");
    });
  }

  function setText(node, value) {
    if (node && node.nodeValue !== value) node.nodeValue = value;
  }

  /** React can split one label over several text nodes ("SHIFT " + time): first gets the value, the rest go blank. */
  function setLabel(n, value) {
    var texts = Array.prototype.filter.call(n.childNodes, function (c) { return c.nodeType === 3; });
    texts.forEach(function (t, i) { setText(t, i === 0 ? value : ""); });
  }

  function paint() {
    if (!view) return;
    Array.prototype.forEach.call(document.querySelectorAll("[" + MARK + "]"), function (n) {
      var role = n.getAttribute(MARK);
      if (role === "tourName") {
        setText(n.firstChild, view.tourName);
        setText(n.lastChild && n.lastChild.nodeType === 3 ? n.lastChild : null, view.tourSite);
      } else if (role === "shiftLabel") {
        if (view.shiftLabel) setLabel(n, view.shiftLabel);
      } else if (view[role] != null) {
        setLabel(n, view[role]);
      }
    });
  }

  var queued = false;
  var homeShown = false;
  new MutationObserver(function () {
    if (queued) return;
    queued = true;
    requestAnimationFrame(function () {
      queued = false;
      tag();
      var onHome = !!document.querySelector("[" + MARK + "='tourName'], [" + MARK + "='shiftTime']");
      if (onHome && !homeShown) refresh(false);   // home just appeared
      homeShown = onHome;
      paint();
    });
  }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });

  setInterval(function () { if (homeShown) refresh(true); }, 2 * 60 * 1000);

  window.AlexiosHomeLive = { refresh: function () { refresh(true); } };
})();
